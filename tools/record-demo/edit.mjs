/** ffmpeg: cut the loading out of a take, join the chapters, lay the music under them. */
import { execFile } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
export const ffmpeg = (args) => run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { maxBuffer: 1 << 26 });
export async function probe(file) {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_name,width,height,avg_frame_rate', '-of', 'json', file]);
  const j = JSON.parse(stdout);
  return { seconds: Number(j.format.duration), bytes: Number(j.format.size), streams: j.streams };
}

/** The stretches to keep (seconds) and where each music cue lands once the loading is gone. */
export function plan(marks) {
  const keep = [], music = [];
  let from = 0, done = 0, cutting = false;
  const at = (t) => done + (cutting ? 0 : t - from);
  for (const m of marks) {
    const t = m.t / 1000;
    if (m.kind === 'chapter') from = t; // before this the page was only waiting for the script
    if (m.kind === 'cut' && !cutting) {
      if (t - from > 0.04) { keep.push([from, t]); done += t - from; }
      cutting = true;
    } else if (m.kind === 'resume') { cutting = false; from = t; }
    else if (m.kind === 'music') music.push({ t: at(t), track: m.value });
    else if (m.kind === 'end' && !cutting) keep.push([from, t]);
  }
  return { keep, music };
}

const X264 = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-g', '60', '-r', '30', '-video_track_timescale', '30000'];

export async function cutTake(raw, marks, out) {
  const { keep, music } = plan(marks);
  const f = keep.flatMap(([a, b], i) => [
    `[0:v]trim=${a}:${b},setpts=PTS-STARTPTS,fps=30,scale=1920:1080:flags=lanczos,setsar=1[v${i}]`,
    `[0:a]atrim=${a}:${b},asetpts=PTS-STARTPTS,aresample=48000:async=1,afade=t=in:d=0.02[a${i}]`]);
  const all = keep.map((_, i) => `[v${i}][a${i}]`).join('');
  await ffmpeg(['-i', raw, '-filter_complex', `${f.join(';')};${all}concat=n=${keep.length}:v=1:a=1[v][a]`, '-map', '[v]', '-map', '[a]', ...X264, '-c:a', 'pcm_s16le', '-ar', '48000', out]);
  return { seconds: (await probe(out)).seconds, music };
}

const FADE = 1.2;

/** clips: [{ file, seconds, music: [{t, track}] }] */
export async function assemble(clips, { out, tmp, musicDir, musicGain }) {
  const cues = [];
  let t = 0;
  for (const c of clips) {
    for (const m of c.music) if (cues.at(-1)?.track !== m.track) cues.push({ t: t + m.t, track: m.track });
    t += c.seconds;
  }
  const total = t, list = join(tmp, 'clips.txt');
  writeFileSync(list, clips.map((c) => `file '${c.file}'`).join('\n'));
  const inputs = [], fl = [], names = [];
  cues.forEach((c, i) => {
    const file = join(musicDir, `${c.track}.ogg`);
    if (!existsSync(file)) throw new Error(`no music file for "${c.track}"`);
    const start = Math.max(0, c.t - (i ? FADE / 2 : 0)), end = Math.min(total, (cues[i + 1]?.t ?? total) + FADE / 2), len = end - start;
    const outFade = i === cues.length - 1 ? 2.5 : FADE;
    inputs.push('-stream_loop', '-1', '-t', len.toFixed(3), '-i', file);
    // Every track is levelled first, so no chapter is louder than the next.
    fl.push(`[${i + 1}:a]loudnorm=I=-20:TP=-3:LRA=11,aresample=48000,aformat=channel_layouts=stereo,volume=${musicGain},afade=t=in:d=${i ? FADE : 0.05},afade=t=out:st=${Math.max(0, len - outFade).toFixed(3)}:d=${outFade},adelay=${Math.round(start * 1000)}:all=1[m${i}]`);
    names.push(`[m${i}]`);
  });
  fl.push(`[0:a]aformat=channel_layouts=stereo[sfx]`, `[sfx]${names.join('')}amix=inputs=${cues.length + 1}:normalize=0:duration=first,loudnorm=I=-15:TP=-1.5:LRA=11,aresample=48000[a]`);
  await ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, ...inputs, '-filter_complex', fl.join(';'), '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-t', total.toFixed(3), out]);
  return cues;
}

/** Frames per second the recording really holds, and its longest gap, inside the kept stretches. */
export async function smoothness(raw, keep) {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', raw], { maxBuffer: 1 << 26 });
  const pts = stdout.split('\n').map(parseFloat).filter(Number.isFinite).sort((a, b) => a - b);
  let n = 0, sec = 0, worst = 0, gaps = 0;
  for (const [a, b] of keep) {
    const p = pts.filter((t) => t >= a && t <= b);
    n += p.length; sec += b - a;
    for (let i = 1; i < p.length; i++) { const g = p[i] - p[i - 1]; worst = Math.max(worst, g); if (g > 0.07) gaps++; }
  }
  return { fps: n / sec, worst: worst * 1000, gaps };
}
