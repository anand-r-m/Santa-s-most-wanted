/**
 * Chaos-mode runner: several headless pages play at random in parallel (desktop and iPhone), each with its own seed.
 *   node tools/bot/chaos.mjs --minutes 5 --pages 4 [--seed n] [--profile desktop|iphone|both] [--warmup 2]
 * --minutes is wall-clock; the summary counts page-minutes. Failures land in docs/bot-reports/chaos-<seed>-<n>.json + .jpg and the page
 * restarts with a new seed. Env: CHROME, BOT_SWIFTSHADER=1.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, PROFILES, sleep } from './cdp.mjs';
import { ROOT, serveSnapshot } from './serve.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const minutes = Number(opt('minutes', '5'));
const pages = Number(opt('pages', '3'));
const profile = opt('profile', 'both');
const warmup = Number(opt('warmup', '2'));
let seedNext = Number(opt('seed', String(Date.now() % 100000)));
const REPORTS = join(ROOT, 'docs/bot-reports');
const FIELDS = ['listeners', 'geometries', 'textures', 'dom', 'heap'];
const SIZES = { desktop: [[1280, 720], [1600, 900], [1024, 768], [800, 600], [1920, 1080]], iphone: [[844, 390], [932, 430], [667, 375], [390, 844]] };

const loads = []; // one per page load: { profile, seed, samples }
const bugs = new Map();
const coverage = {};
const botErrors = new Map();
const perPage = [];
let failureNo = 0;

const withTimeout = (p, ms, what) => {
  let t;
  return Promise.race([p, new Promise((_, reject) => { t = setTimeout(() => reject(new Error(`${what}: no answer after ${ms} ms (page hung?)`)), ms); })]).finally(() => clearTimeout(t));
};
const addCounts = (into, from) => { for (const [k, v] of Object.entries(from)) into[k] = (into[k] ?? 0) + v; };

async function report(page, run, why, last) {
  failureNo++;
  const base = join(REPORTS, `chaos-${run.seed}-${failureNo}`);
  mkdirSync(REPORTS, { recursive: true });
  const crashLog = await withTimeout(page.eval('window.__crash?.log() ?? ""'), 5000, 'crash log').catch(() => '');
  let failures = [];
  try { failures = JSON.parse(crashLog || '[]'); } catch { /* not JSON */ }
  const errors = page.logs.filter((l) => l.level === 'exception' || l.level === 'error');
  const sig = failures[0] ? `${failures[0].code}: ${failures[0].message}` : why;
  const b = bugs.get(sig) ?? { count: 0, seeds: [], file: `${base}.json` };
  b.count++;
  b.seeds.push(`${run.seed}/${run.profile}`);
  bugs.set(sig, b);
  writeFileSync(`${base}.json`, JSON.stringify({ seed: run.seed, profile: run.profile, why, failures, goal: last?.goal, state: last?.state, actions: last?.actions, console: errors, crashed: page.crashed }, null, 1));
  await withTimeout(page.shot(), 10000, 'screenshot').then((s) => writeFileSync(`${base}.jpg`, s)).catch(() => undefined);
  console.log(`FAIL  seed ${run.seed} ${run.profile}  ${sig.slice(0, 200)}  → ${base}.json`);
}

/** One page until the deadline; a failure reloads it with the next seed. */
async function drive(browser, url, slot, name, deadline) {
  const stat = { slot, profile: name, seconds: 0, fps: [], loads: 0 };
  perPage.push(stat);
  while (Date.now() < deadline - 5000) {
    const run = { seed: seedNext++, profile: name, samples: [] };
    loads.push(run);
    stat.loads++;
    let page, last, started = 0, cov = {};
    try {
      page = await browser.page(PROFILES[name]);
      await page.goto(`${url}?bot=1&chaos=${run.seed}`);
      await page.until('!!window.__chaos', 90000);
      console.log(`page ${slot} ${name} seed ${run.seed}`);
      started = Date.now();
      let frames = 0, moved = Date.now(), resizeAt = Date.now() + 15000 + Math.random() * 30000;
      while (Date.now() < deadline) {
        await sleep(1000);
        const s = await withTimeout(page.eval('window.__chaos.poll()'), 20000, 'poll');
        last = s;
        cov = s.coverage;
        run.samples.push(...s.samples);
        for (const e of s.botErrors) botErrors.set(e.replace(/ · \{.*$/, ''), (botErrors.get(e.replace(/ · \{.*$/, '')) ?? 0) + 1);
        stat.fps.push(s.fps);
        if (s.frames > frames) { frames = s.frames; moved = Date.now(); }
        const errors = page.logs.filter((l) => l.level === 'exception' || l.level === 'error');
        if (s.stopped || errors.length || page.crashed) {
          await sleep(1500); // let the crash screen come up and later errors arrive
          await report(page, run, errors[0]?.text.split('\n')[0] ?? (page.crashed ? 'tab crashed' : 'the bot stopped'), s);
          break;
        }
        if (Date.now() - moved > 45000) { await report(page, run, 'no frames for 45 s', s); break; }
        if (Date.now() > resizeAt) {
          resizeAt = Date.now() + 20000 + Math.random() * 40000;
          const p = PROFILES[name], [width, height] = SIZES[name][Math.floor(Math.random() * SIZES[name].length)];
          const metrics = (w, h) => page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: p.dpr, mobile: p.mobile, screenOrientation: w >= h ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } });
          await metrics(width, height);
          addCounts(coverage, { 'ui:window resize': 1 });
          setTimeout(() => metrics(p.width, p.height).catch(() => undefined), 1500 + Math.random() * 3000);
        }
      }
    } catch (e) {
      if (page) await report(page, run, String(e.message ?? e), last);
      else console.log(`page ${slot}: ${e.message}`);
    } finally {
      if (started) stat.seconds += (Date.now() - started) / 1000;
      addCounts(coverage, cov);
      await page?.close();
    }
  }
}

function trend() {
  console.log(`\nresource trend at the home screen (first third → last third of each page load, first ${warmup} samples dropped as cache warm-up)`);
  for (const name of new Set(loads.map((l) => l.profile))) {
    const parts = loads.filter((l) => l.profile === name).map((l) => l.samples.slice(warmup)).filter((s) => s.length >= 3);
    if (!parts.length) { console.log(`  ${name}: not enough samples (need ${warmup + 3} home cycles in one page load)`); continue; }
    const avg = (list) => list.reduce((a, b) => a + b, 0) / list.length;
    const row = FIELDS.map((f) => {
      const first = avg(parts.map((s) => avg(s.slice(0, Math.floor(s.length / 3)).map((x) => x[f]))));
      const last = avg(parts.map((s) => avg(s.slice(-Math.floor(s.length / 3)).map((x) => x[f]))));
      return `${f} ${first.toFixed(f === 'heap' ? 1 : 0)}→${last.toFixed(f === 'heap' ? 1 : 0)}`;
    });
    console.log(`  ${name} (${parts.length} loads, ${parts.map((s) => s.length).join('+')} samples): ${row.join('  ')}`);
  }
  for (const l of loads) if (l.samples.length) console.log(`  seed ${l.seed} ${l.profile}: ${l.samples.map((s) => FIELDS.map((f) => s[f]).join('/')).join('  ')}`);
}

let server, browser;
try {
  console.log('building the snapshot…');
  server = await serveSnapshot();
  browser = await launch({ gpu: !process.env.BOT_SWIFTSHADER });
  const deadline = Date.now() + minutes * 60_000;
  const names = Array.from({ length: pages }, (_, i) => (profile === 'both' ? ['desktop', 'iphone'][i % 2] : profile));
  await Promise.all(names.map((n, i) => drive(browser, server.url, i, n, deadline)));
} finally {
  await browser?.close();
  await server?.close();
}

console.log('\npage  profile  minutes  fps (median/low 10%)  loads');
const quant = (l, q) => ([...l].sort((a, b) => a - b)[Math.floor(q * l.length)] ?? 0).toFixed(0);
for (const p of perPage) console.log(`${p.slot}     ${p.profile.padEnd(8)} ${(p.seconds / 60).toFixed(1).padEnd(8)} ${`${quant(p.fps, 0.5)}/${quant(p.fps, 0.1)}`.padEnd(21)} ${p.loads}`);
console.log(`TOTAL page-minutes: ${(perPage.reduce((n, p) => n + p.seconds, 0) / 60).toFixed(1)}`);
console.log('\ncoverage');
for (const [k, v] of Object.entries(coverage).sort(([a], [b]) => a.localeCompare(b))) console.log(`  ${k}: ${v}`);
trend();
if (botErrors.size) {
  console.log('\nshortcuts that did not work out (bot side, or a hint of a soft-lock)');
  for (const [k, v] of [...botErrors].sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log(`  ${v}× ${k}`);
}
console.log(`\n${failureNo} failure(s)`);
for (const [sig, b] of bugs) console.log(`  ${b.count}× ${sig.slice(0, 250)}\n     seeds ${b.seeds.join(' ')}  e.g. ${b.file}`);
process.exitCode = failureNo ? 1 : 0;
