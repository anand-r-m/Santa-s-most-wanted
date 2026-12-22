/**
 * Records the demo video, one chapter per take, and edits it together.
 *   node tools/record-demo.mjs                      docs/demo/demo_full.mp4 (every chapter, from the live site)
 *   node tools/record-demo.mjs --cut short          docs/demo/demo_short.mp4
 *   --chapter sneak,duel   record only these again, then re-edit with the takes already on disk
 *   --edit                 no recording: only re-edit (e.g. after changing the music)
 *   --local                build and record the code on disk instead of the live site · --url <base>
 *   --headed               a visible window (default: hidden, same GPU, exact 1920x1080)
 *   --music 0.5            music level
 */
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { openBrowser, sleep } from './record-demo/browser.mjs';
import { assemble, cutTake, plan, probe, smoothness } from './record-demo/edit.mjs';

const ROOT = join(import.meta.dirname, '..');
const { values: o } = parseArgs({ options: {
  cut: { type: 'string', default: 'full' }, chapter: { type: 'string' }, edit: { type: 'boolean' }, local: { type: 'boolean' }, headed: { type: 'boolean' },
  url: { type: 'string', default: 'https://anand-r-m.github.io/Santa-s-most-wanted/' }, music: { type: 'string', default: '0.55' }, 'no-edit': { type: 'boolean' },
  max: { type: 'string', default: '120' }, verbose: { type: 'boolean' },
} });
if (!['full', 'short'].includes(o.cut)) throw new Error('--cut full | short');
const script = JSON.parse(readFileSync(join(ROOT, 'src/data/demoScript.json'), 'utf8'));
const ids = script.chapters.filter((c) => o.cut === 'full' || c.short).map((c) => c.id);
const takes = o.edit ? [] : (o.chapter?.split(',') ?? ids);
for (const id of takes) if (!ids.includes(id)) throw new Error(`no chapter "${id}" in the ${o.cut} cut (have: ${ids.join(', ')})`);
const OUT = join(ROOT, 'docs/demo'), RAW = join(OUT, 'raw', o.cut);
const fps = (r) => { const [a, b] = r.split('/').map(Number); return Math.round((a / b) * 100) / 100; };
mkdirSync(RAW, { recursive: true });

async function record(id, base) {
  const b = await openBrowser({ headed: o.headed, width: 1920, height: 1080 });
  try {
    await b.goto(`${base}?demo=autoplay&rec=1&chapter=${id}${o.cut === 'short' ? '&cut=short' : ''}`);
    await b.until(`window.__demo?.state === 'ready'`, 90000, `${id}: the game to load`);
    await b.click(960, 1000); // a real click unlocks the sound
    const [w, h, audio] = await b.startRecording(30, 24);
    await b.evaluate('__demo.begin()');
    const offset = await b.evaluate('performance.now() - __rec.t0');
    let seen = 0, late = false;
    for (const end = Date.now() + Number(o.max) * 1000; ; await sleep(500)) {
      const { state, marks } = await b.evaluate('({ state: __demo.state, marks: __demo.marks })');
      for (; seen < marks.length; seen++) if (o.verbose && marks[seen].kind !== 'music') console.log(`   ${(marks[seen].t / 1000).toFixed(1).padStart(6)}s ${marks[seen].kind} ${marks[seen].value}`);
      if (state === 'done' || state === 'error') break;
      if ((late = Date.now() > end)) break;
    }
    const { state, error, marks } = await b.evaluate('({ state: __demo.state, error: __demo.error, marks: __demo.marks })');
    const file = join(RAW, `${id}.mkv`);
    const page = await b.stopRecording(file);
    const shift = Math.max(0, offset - 60);
    const moved = marks.map((m) => ({ ...m, t: m.t + shift }));
    writeFileSync(join(RAW, `${id}.json`), JSON.stringify({ size: [w, h], page, log: b.log, marks: moved }, null, 1));
    if (late) throw new Error(`${id}: not finished after ${o.max} s (the partial take is in ${file})`);
    if (state === 'error') throw new Error(`${id}: the script stopped: ${error}`);
    const s = await smoothness(file, plan(moved).keep);
    const bad = s.fps < 25;
    console.log(`${bad ? '⚠' : '✓'} ${id.padEnd(10)} ${w}x${h} · video ${s.fps.toFixed(1)} fps (longest gap ${s.worst.toFixed(0)} ms, ${s.gaps} stutters) · game ${page.fps.toFixed(0)} fps${audio ? '' : ' · NO SOUND'}`);
    if (bad) console.log('  under 25 fps: close other GPU-heavy apps and record this chapter again, or screen-record ?demo=autoplay by hand.');
    for (const l of b.log) console.log(`  page: ${l}`);
  } finally {
    await b.close();
  }
}

let server = null;
if (takes.length) {
  if (o.local) server = await (await import('./bot/serve.mjs')).serveSnapshot();
  try {
    for (const id of takes) await record(id, server?.url ?? o.url);
  } finally {
    await server?.close();
  }
}

if (!o['no-edit']) {
  const missing = ids.filter((id) => !existsSync(join(RAW, `${id}.mkv`)));
  if (missing.length) {
    console.log(`Not edited yet: still to record: ${missing.join(', ')}`);
    process.exit(0);
  }
  const clips = await Promise.all(ids.map(async (id) => {
    const file = join(RAW, `${id}.cut.mkv`);
    const { marks } = JSON.parse(readFileSync(join(RAW, `${id}.json`), 'utf8'));
    return { file, ...(await cutTake(join(RAW, `${id}.mkv`), marks, file)) };
  }));
  const out = join(OUT, `demo_${o.cut}.mp4`);
  await assemble(clips, { out, tmp: RAW, musicDir: join(ROOT, 'public/assets/audio/music'), musicGain: Number(o.music) });
  const p = await probe(out), v = p.streams.find((s) => s.width);
  console.log(`${out}\n${Math.floor(p.seconds / 60)}:${String(Math.round(p.seconds % 60)).padStart(2, '0')} · ${v.width}x${v.height} · ${fps(v.avg_frame_rate)} fps · ${v.codec_name} + ${p.streams.find((s) => !s.width).codec_name} · ${(p.bytes / 1e6).toFixed(0)} MB`);
}
