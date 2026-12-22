/**
 * Minimal Chrome DevTools Protocol driver (no dependencies: Node ≥ 22 has WebSocket). Starts one headless Chromium with its own
 * temporary profile and opens pages in isolated contexts. Used by tools/bot/run.mjs.
 * Browser: $CHROME, or the newest Playwright Chromium in ~/.cache/ms-playwright.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

export function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const root = join(homedir(), '.cache/ms-playwright');
  const dirs = existsSync(root) ? readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => Number(b.slice(9)) - Number(a.slice(9))) : [];
  for (const d of dirs) for (const p of ['chrome-linux64/chrome', 'chrome-linux/chrome']) if (existsSync(join(root, d, p))) return join(root, d, p);
  throw new Error('No Chromium found: set CHROME=/path/to/chrome');
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ gpu = true } = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'smw-bot-'));
  const gl = gpu ? ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const proc = spawn(findChrome(), [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--mute-audio', '--autoplay-policy=user-gesture-required', '--js-flags=--expose-gc', '--enable-precise-memory-info',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', ...gl, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    const t = setTimeout(() => reject(new Error(`Chromium did not start:\n${buf}`)), 20000);
    proc.stderr.on('data', (d) => {
      buf += d;
      const m = /DevTools listening on (ws:\S+)/.exec(buf);
      if (m) { clearTimeout(t); resolve(m[1]); }
    });
    proc.on('exit', (c) => reject(new Error(`Chromium exited (${c}):\n${buf}`)));
  });
  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const waiting = new Map();
  const listeners = new Set();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) {
      const w = waiting.get(d.id);
      waiting.delete(d.id);
      if (d.error) w?.reject(new Error(`${w.method}: ${d.error.message}`));
      else w?.resolve(d.result);
    } else for (const f of listeners) f(d);
  };
  ws.onclose = () => { for (const w of waiting.values()) w.reject(new Error('browser closed')); };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const n = ++id;
    waiting.set(n, { resolve, reject, method });
    ws.send(JSON.stringify({ id: n, method, params, sessionId }));
  });
  return {
    send,
    async page(profileDef) { return openPage({ send, listeners }, profileDef); },
    async close() {
      await send('Browser.close').catch(() => undefined);
      ws.close();
      await Promise.race([new Promise((r) => (proc.exitCode !== null ? r() : proc.on('exit', r))), sleep(3000)]);
      if (proc.exitCode === null) proc.kill('SIGKILL');
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
}

/** Opens an isolated page (own storage). `p` = { width, height, dpr, mobile, ua }. */
async function openPage({ send, listeners }, p) {
  const { browserContextId } = await send('Target.createBrowserContext');
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId, width: p.width, height: p.height });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, a) => send(m, a, sessionId);
  /** Browser-side errors: uncaught exceptions, console.error / warn, failed requests. */
  const logs = [];
  let crashed = false;
  const on = (d) => {
    if (d.sessionId !== sessionId) return;
    const q = d.params;
    if (d.method === 'Runtime.exceptionThrown') logs.push({ level: 'exception', text: q.exceptionDetails.exception?.description ?? q.exceptionDetails.text });
    else if (d.method === 'Runtime.consoleAPICalled' && (q.type === 'error' || q.type === 'warning')) logs.push({ level: q.type, text: q.args.map((a) => a.value ?? a.description ?? '').join(' ') });
    else if (d.method === 'Log.entryAdded' && (q.entry.level === 'error' || q.entry.level === 'warning')) logs.push({ level: q.entry.level, text: `${q.entry.text} ${q.entry.url ?? ''}`.trim() });
    else if (d.method === 'Inspector.targetCrashed') crashed = true;
  };
  listeners.add(on);
  await s('Page.enable');
  await s('Runtime.enable');
  await s('Log.enable');
  await s('Inspector.enable');
  await s('Emulation.setFocusEmulationEnabled', { enabled: true });
  await s('Emulation.setDeviceMetricsOverride', { width: p.width, height: p.height, deviceScaleFactor: p.dpr, mobile: !!p.mobile, screenOrientation: { type: 'landscapePrimary', angle: 90 } });
  if (p.mobile) await s('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  if (p.ua) await s('Emulation.setUserAgentOverride', { userAgent: p.ua, platform: 'iPhone' });
  return {
    send: s, logs,
    get crashed() { return crashed; },
    goto: (url) => s('Page.navigate', { url }),
    async eval(expression) {
      const r = await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    async until(expression, ms = 30000, step = 100) {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        const v = await this.eval(expression).catch(() => undefined); // navigations drop the context
        if (v) return v;
        await sleep(step);
      }
      throw new Error(`timeout (${ms} ms): ${expression}`);
    },
    async shot() { return Buffer.from((await s('Page.captureScreenshot', { format: 'jpeg', quality: 70 })).data, 'base64'); },
    async close() {
      listeners.delete(on);
      await send('Target.disposeBrowserContext', { browserContextId }).catch(() => undefined);
    },
  };
}

export const PROFILES = {
  desktop: { width: 1280, height: 720, dpr: 1, mobile: false },
  iphone: {
    width: 844, height: 390, dpr: 3, mobile: true,
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  },
};
