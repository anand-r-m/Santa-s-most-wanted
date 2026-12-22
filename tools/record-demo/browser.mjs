/** Chromium over the DevTools protocol (no dependencies): opens the demo page, records its own tab (picture + game sound) with MediaRecorder. */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, openSync, readdirSync, rmSync, writeSync, closeSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = 'video/x-matroska;codecs=avc1.640028,opus';

function findChromium() {
  if (process.env.CHROME) return process.env.CHROME;
  const dir = join(homedir(), '.cache/ms-playwright');
  const builds = existsSync(dir) ? readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => Number(b.slice(9)) - Number(a.slice(9))) : [];
  const hit = [...builds.map((b) => join(dir, b, 'chrome-linux64/chrome')), '/usr/bin/chromium', '/usr/bin/google-chrome-stable'].find(existsSync);
  if (!hit) throw new Error('No Chromium found: set CHROME=/path/to/chrome');
  return hit;
}

export async function openBrowser({ headed, width, height }) {
  const profile = mkdtempSync(join(tmpdir(), 'smw-rec-'));
  const proc = spawn(findChromium(), [
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
    ...(headed ? [] : ['--headless=new', '--screen-info={2200x1400}', '--use-angle=gl-egl']), '--ignore-gpu-blocklist', '--enable-gpu',
    '--autoplay-policy=no-user-gesture-required', '--auto-accept-this-tab-capture',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    `--window-size=${width},${height + (headed ? 0 : 143)}`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const stop = () => { proc.kill(); process.exit(1); };
  for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, stop);
  proc.once('exit', () => { for (const sig of ['SIGINT', 'SIGTERM']) process.off(sig, stop); });
  const url = await new Promise((resolve, reject) => {
    let buf = '';
    const t = setTimeout(() => reject(new Error(`Chromium did not start:\n${buf}`)), 20000);
    proc.stderr.on('data', (d) => {
      const m = /listening on (ws:\S+)/.exec((buf += d));
      if (m) { clearTimeout(t); resolve(m[1]); }
    });
  });
  const ws = new WebSocket(url);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const waiting = new Map(), log = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { const w = waiting.get(d.id); waiting.delete(d.id); if (d.error) w?.reject(new Error(d.error.message)); else w?.resolve(d.result); }
    else if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type)) log.push(d.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 400));
    else if (d.method === 'Runtime.exceptionThrown') log.push(`EXCEPTION ${d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text}`);
  };
  const raw = (method, params = {}, sessionId) => new Promise((resolve, reject) => { waiting.set(++id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params, sessionId })); });

  const { targetId } = await raw('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await raw('Target.attachToTarget', { targetId, flatten: true });
  const send = (m, p) => raw(m, p, sessionId);
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  await send('Runtime.enable');
  await send('Page.enable');
  // Grow the window until the page itself (not the window) has the wanted size.
  const { windowId } = await raw('Browser.getWindowForTarget', { targetId });
  let w = width, h = height;
  h += headed ? 0 : 143;
  const fit = async () => {
    for (let i = 0; i < 6; i++) {
      const [iw, ih] = await evaluate('[innerWidth, innerHeight]');
      if (iw === width && ih === height) return;
      await raw('Browser.setWindowBounds', { windowId, bounds: { width: (w += width - iw), height: (h += height - ih) } });
      await sleep(400);
    }
  };
  await fit();
  const size = await evaluate('[innerWidth, innerHeight, devicePixelRatio]');

  return {
    size, log, evaluate,
    goto: (u) => send('Page.navigate', { url: u }),
    async until(expr, ms, what) {
      for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) if (await evaluate(expr).catch(() => false)) return;
      throw new Error(`timeout: ${what}`);
    },
    async click(x, y) {
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    },
    async startRecording(fps, mbps) {
      await evaluate(`(async () => {
        window.__stream = await navigator.mediaDevices.getDisplayMedia({ preferCurrentTab: true, selfBrowserSurface: 'include',
          video: { frameRate: { ideal: ${fps}, max: ${fps} }, width: ${width}, height: ${height} },
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: true } });
        await new Promise((r) => setTimeout(r, 700));
      })()`);
      await fit(); // Chromium's "sharing this tab" bar has just taken 58 px
      return evaluate(`(async () => {
        const stream = window.__stream, track = stream.getVideoTracks()[0];
        for (let i = 0; i < 20 && track.getSettings().height !== ${height}; i++) await new Promise((r) => setTimeout(r, 100));
        const rec = new MediaRecorder(stream, { mimeType: '${MIME}', videoBitsPerSecond: ${mbps}e6, audioBitsPerSecond: 256000 });
        const R = window.__rec = { chunks: [], frames: 0, slow: 0, worst: 0, rec, stream };
        rec.ondataavailable = (e) => R.chunks.push(e.data);
        let last = performance.now(); R.t0 = last;
        R.on = true;
        await new Promise((r) => { rec.onstart = r; rec.start(1000); });
        requestAnimationFrame(function tick() { const n = performance.now(), d = n - last; last = n; R.frames++; if (d > 50) R.slow++; R.worst = Math.max(R.worst, d); if (R.on) requestAnimationFrame(tick); });
        const v = stream.getVideoTracks()[0].getSettings();
        return [v.width, v.height, stream.getAudioTracks().length];
      })()`);
    },
    /** Stop, then pull the file over in slices. Returns the page's frame statistics. */
    async stopRecording(file) {
      const s = await evaluate(`(async () => { const R = window.__rec; R.on = false; const sec = (performance.now() - R.t0) / 1000;
        await new Promise((r) => { R.rec.onstop = r; R.rec.stop(); }); R.stream.getTracks().forEach((t) => t.stop());
        R.blob = new Blob(R.chunks); return { bytes: R.blob.size, fps: R.frames / sec, slow: R.slow, worst: R.worst }; })()`);
      const fd = openSync(file, 'w'), step = 6e6;
      for (let at = 0; at < s.bytes; at += step) {
        const b64 = await evaluate(`new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result.slice(f.result.indexOf(',') + 1)); f.readAsDataURL(__rec.blob.slice(${at}, ${at + step})); })`);
        writeSync(fd, Buffer.from(b64, 'base64'));
      }
      closeSync(fd);
      return s;
    },
    async close() {
      await raw('Browser.close').catch(() => undefined);
      ws.close();
      await sleep(300);
      proc.kill();
      await sleep(200);
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}
