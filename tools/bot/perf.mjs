/**
 * Frame cost of every scene on the phone profile, with the CPU slowed down to stand in for a mid-range phone.
 *   node tools/bot/perf.mjs [--cpu 4] [--seconds 3] [--profile iphone] [--only r3_kerala,home]
 * The GPU is this computer's: fps says little about a phone's GPU, so look at draw calls, triangles and pixels too.
 */
import { launch, PROFILES, sleep } from './cdp.mjs';
import { serveSnapshot } from './serve.mjs';

const opt = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const cpu = Number(opt('cpu', '4')), seconds = Number(opt('seconds', '3')), profile = opt('profile', 'iphone');
const only = opt('only', '').split(',').filter(Boolean);
const PLACES = ['home', 'r1_village', 'r2_city', 'r3_kerala', 'r4_pole'].filter((x) => !only.length || only.includes(x));

/** In the page: `ms` of frames → fps, slowest frames, main-thread ms per frame, draw calls, triangles, canvas pixels. */
const MEASURE = `(ms) => new Promise((done) => {
  const g = window.__game, s = g.scenes, own = Object.hasOwn(s, 'frame'), real = s.frame, js = [], gaps = [], calls = [], tris = [];
  const info = g.ctx.view.renderer.info.render;
  s.frame = function (...a) { const t = performance.now(); real.apply(this, a); js.push(performance.now() - t); calls.push(info.calls); tris.push(info.triangles); };
  const t0 = performance.now(); let last = t0;
  requestAnimationFrame(function f() {
    const t = performance.now(); gaps.push(t - last); last = t;
    if (t - t0 < ms) return requestAnimationFrame(f);
    if (own) s.frame = real; else delete s.frame;
    const q = (a, p) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) * p)] ?? 0, c = g.ctx.view.canvas;
    done({ scene: s.current.id, fps: gaps.length * 1000 / (t - t0), p95: q(gaps, .95), js: q(js, .5), js95: q(js, .95), calls: q(calls, .5), tris: q(tris, .5), px: c.width + 'x' + c.height });
  });
})`;

const server = await serveSnapshot();
const browser = await launch();
const row = (name, r, load) => console.log(`${name.padEnd(20)} ${r.fps.toFixed(0).padStart(3)} fps  95% ${r.p95.toFixed(0).padStart(3)} ms  js ${r.js.toFixed(1).padStart(5)} / ${r.js95.toFixed(1).padStart(5)} ms  ${String(r.calls).padStart(4)} calls  ${(r.tris / 1000).toFixed(0).padStart(4)}k tris  ${r.px}${load ? `  loaded in ${load} s` : ''}`);
try {
  console.log(`${profile}, CPU ÷${cpu}`);
  for (const place of PLACES) {
    const level = place === 'home' ? null : place;
    const page = await browser.page(PROFILES[profile]);
    await page.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    const t0 = Date.now();
    await page.goto(`${server.url}?bot=1${level ? `&level=${level}` : ''}`);
    await page.until('!!window.__bot', 90000);
    await page.eval('window.__bot.ready()');
    const load = ((Date.now() - t0) / 1000).toFixed(1);
    // Nobody may catch the idle Santa: a duel would be measured instead.
    if (level) await page.eval('void (window.__game.scenes.current.stealth.undetectable = true)');
    await sleep(level === 'r4_pole' ? 9000 : 2500); // past the reveal (and the camera visit to Krampus)
    const measure = () => page.eval(`(${MEASURE})(${seconds * 1000})`);
    row(level ?? 'home', await measure(), load);
    if (level) {
      const S = 'window.__game.scenes.current';
      await page.eval(`(() => { const s = ${S}; s.duels.health.god = true; for (let i = 0; i < 8; i++) s.stealth.spawn('tax_agent', s.player.x, s.player.z); for (const e of s.stealth.enemies) e.stunLeft = 1e6; })()`);
      await sleep(800);
      row(`${level} +8 agents`, await measure());
    }
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
