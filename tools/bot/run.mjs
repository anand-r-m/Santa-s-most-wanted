/**
 * Playtest bot runner.
 *   node tools/bot/run.mjs scenarios [--profile desktop|iphone|both] [--repeat 3] [--only id,id] [--parallel 2]
 * Env: CHROME=/path/to/chrome, BOT_SWIFTSHADER=1 (no GPU). Failures land in docs/bot-reports/.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, PROFILES } from './cdp.mjs';
import { ROOT, serveSnapshot } from './serve.mjs';

const [mode, ...rest] = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : fallback;
};
if (mode !== 'scenarios') {
  console.error('usage: node tools/bot/run.mjs scenarios [--profile desktop|iphone|both] [--repeat 3] [--only id,id]');
  process.exit(2);
}
const profile = opt('profile', 'both');
const profiles = profile === 'both' ? ['desktop', 'iphone'] : [profile];
const repeat = Number(opt('repeat', '3'));
const only = opt('only', '')?.split(',').filter(Boolean);
const parallel = Number(opt('parallel', '2'));
const REPORTS = join(ROOT, 'docs/bot-reports');
const RUN_LIMIT_MS = 15 * 60_000;

const withTimeout = (p, ms, what) => {
  let t;
  return Promise.race([p, new Promise((_, reject) => { t = setTimeout(() => reject(new Error(`${what}: no answer after ${ms} ms (page hung?)`)), ms); })]).finally(() => clearTimeout(t));
};

async function boot(page, url) {
  await page.eval('delete window.__bot').catch(() => undefined);
  await page.goto(`${url}?bot=1`);
  await page.until('!!window.__bot', 60000);
  await withTimeout(page.eval('window.__bot.ready()'), 100000, 'boot');
}

async function openGame(browser, url, name) {
  const page = await browser.page(PROFILES[name]);
  await boot(page, url);
  return page;
}

const results = [];
let server, browser;

/** One scenario on one profile: its repeats share a page, so growth across cycles shows up. */
async function runJob({ name, scenario }) {
  const { id, save } = scenario;
  let page = null;
  for (let n = 1; n <= repeat; n++) {
    let r, res = null;
    try {
      page ??= await openGame(browser, server.url, name);
      if (save) {
        // An old save has to be there before the game boots.
        await page.eval(`localStorage.setItem('smw.save', ${JSON.stringify(save)})`);
        await boot(page, server.url);
      } else await withTimeout(page.eval('window.__bot.rest()'), 40000, 'rest');
      page.logs.length = 0;
      r = await withTimeout(page.eval(`window.__bot.run(${JSON.stringify(id)})`), RUN_LIMIT_MS, id);
    } catch (e) {
      r = { id, ok: false, step: 'runner', error: String(e.stack ?? e), ms: 0, fps: 0, failures: [], errors: [], state: {}, crashLog: '' };
    }
    const consoleErrors = page ? page.logs.filter((l) => l.level === 'exception' || l.level === 'error') : [];
    if (r.ok && consoleErrors.length) { r.ok = false; r.error = `console: ${consoleErrors[0].text.slice(0, 300)}`; }
    if (r.ok) res = await withTimeout(page.eval('window.__bot.rest()'), 40000, 'rest').catch((e) => { r.ok = false; r.error = `rest: ${e.message}`; return null; });
    results.push({ name, id, n, r, res });
    console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${name.padEnd(7)} ${id} #${n}  ${(r.ms / 1000).toFixed(1)}s ${r.fps}fps${r.note ? `  ${r.note}` : ''}${r.ok ? '' : `  [${r.step}] ${String(r.error).split('\n')[0].slice(0, 400)}`}`);
    if (!r.ok) {
      mkdirSync(REPORTS, { recursive: true });
      const base = join(REPORTS, `${id}-${name}-${n}`);
      writeFileSync(`${base}.json`, JSON.stringify({ scenario: id, profile: name, run: n, ...r, console: page?.logs ?? [], crashed: page?.crashed ?? false }, null, 1));
      if (page) await withTimeout(page.shot(), 10000, 'screenshot').then((b) => writeFileSync(`${base}.jpg`, b)).catch(() => undefined);
      await page?.close(); // a broken run must not poison the next one
      page = null;
    }
  }
  await page?.close();
}

try {
  console.log('building the snapshot…');
  server = await serveSnapshot();
  browser = await launch({ gpu: !process.env.BOT_SWIFTSHADER });
  const probe = await openGame(browser, server.url, profiles[0]);
  const scenarios = await probe.eval('window.__bot.scenarios');
  await probe.close();
  const jobs = profiles.flatMap((name) => scenarios.filter((x) => (only.length ? only.includes(x.id) : !x.extra)).map((scenario) => ({ name, scenario })));
  await Promise.all(Array.from({ length: Math.min(parallel, jobs.length) }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) await runJob(job);
  }));
} finally {
  await browser?.close();
  await server?.close();
}

console.log('\nscenario            profile  passed  resources per passed cycle (listeners/geo/tex/dom/heapMB)');
const groups = new Map();
for (const x of results) groups.set(`${x.id}|${x.name}`, [...(groups.get(`${x.id}|${x.name}`) ?? []), x]);
for (const [key, list] of [...groups].sort()) {
  const [id, name] = key.split('|');
  const cycles = list.sort((a, b) => a.n - b.n).filter((x) => x.res).map(({ res: s }) => `${s.listeners}/${s.geometries}/${s.textures}/${s.dom}/${s.heap}`).join('  ');
  console.log(`${id.padEnd(19)} ${name.padEnd(8)} ${list.filter((x) => x.r.ok).length}/${list.length}     ${cycles}`);
}
const failed = results.filter((x) => !x.r.ok).length;
console.log(`\n${results.length - failed}/${results.length} runs passed${failed ? ` · reports in ${REPORTS}` : ''} · slowest page ${Math.min(...results.map((x) => x.r.fps || 99))} fps`);
process.exitCode = failed || !results.length ? 1 : 0;
