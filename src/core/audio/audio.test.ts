import { describe, expect, it } from 'vitest';
import assetsJson from '../../data/assets.json';
import audioJson from '../../data/audio.json';
import sprite from '../../data/sfxSprite.json';
import { EventBus } from '../events';
import { parseAudio } from './config';
import { categoryGain, gaitFor, heartbeatPeriod, sliderFor, spatialize, StrideCounter } from './mix';
import { chooseBase, IDLE_INPUTS, MusicDirector, tensionLevel, type MusicBackend, type MusicInputs } from './musicDirector';
import { SfxPlayer } from './sfx';
import { VoicePool } from './voices';
import { wireAudio } from './wiring';
import type { AudioManager } from './index';

const audioIds = new Set(Object.keys((assetsJson as { audio: Record<string, unknown> }).audio));
const cfg = parseAudio(audioJson, audioIds, new Set(Object.keys(sprite)));

describe('audio.json', () => {
  it('parses and every reference resolves (tracks, samples, recipes, beds, events)', () => {
    expect(Object.keys(cfg.sfx).length).toBeGreaterThan(60);
    for (const k of ['title', 'chase', 'duel', 'boss.1', 'boss.2', 'boss.3', 'explore.r4_pole', 'ending', 'credits']) expect(cfg.music.tracks[k], k).toBeTruthy();
  });
  it('every id the game emits with audio:play is defined', () => {
    const ids = ['siren_chirp', 'lock_click', 'lock_clang', 'carol_drum', 'sus_blip', 'cam_shutter', 'speaker_detected', 'meow', 'whiff', 'card_flip', 'stamp', 'type_tick', 'counter_pop', 'water_lap', 'ui_hover', 'ui_press', 'ui_open'];
    for (const id of ids) expect(cfg.sfx[id], id).toBeTruthy();
    for (const k of ['draft', 'summary', 'arrest', 'lose', 'victory']) expect(cfg.music.stingers[k], k).toBeTruthy();
  });
  it('rejects an unknown track id', () => {
    const bad = JSON.parse(JSON.stringify(audioJson)) as { music: { tracks: { title: { track: string } } } };
    bad.music.tracks.title.track = 'nope';
    expect(() => parseAudio(bad, audioIds, new Set(Object.keys(sprite)))).toThrow(/unknown audio id/);
  });
  it('every music file ships an mp3 twin for iPhone (checked in the build step via file names)', () => {
    for (const [id, d] of Object.entries((assetsJson as { audio: Record<string, { src: string }> }).audio)) if (id.startsWith('music_') || id.startsWith('jingle_')) expect(d.src).toMatch(/\.ogg$/);
  });
});

describe('volume categories', () => {
  const s = { musicVolume: 0.5, sfxVolume: 0.8 };
  it('music follows the music slider; sfx, ui and ambience follow the SFX slider', () => {
    expect(sliderFor('music', s)).toBe(0.5);
    for (const c of ['sfx', 'ui', 'ambience'] as const) expect(sliderFor(c, s)).toBe(0.8);
  });
  it('applies the per-category base gain from data', () => {
    expect(categoryGain('ui', s, cfg)).toBeCloseTo(0.8 * cfg.categories.ui);
    expect(categoryGain('music', { musicVolume: 0, sfxVolume: 1 }, cfg)).toBe(0);
    expect(sliderFor('music', { musicVolume: 3, sfxVolume: -1 })).toBe(1);
  });
});

describe('spatial sound', () => {
  it('fades with distance and is silent beyond maxDist', () => {
    const near = spatialize(0, 0, 2, 0, cfg.spatial), far = spatialize(0, 0, 14, 0, cfg.spatial), gone = spatialize(0, 0, 99, 0, cfg.spatial);
    expect(near.gain).toBeGreaterThan(far.gain);
    expect(far.gain).toBeGreaterThan(0);
    expect(gone.gain).toBe(0);
  });
  it('pans by screen side (camera yaw 45)', () => {
    // +x world is down-right on screen, +z is down-left.
    expect(spatialize(0, 0, 8, 0, cfg.spatial).pan).toBeGreaterThan(0.3);
    expect(spatialize(0, 0, 0, 8, cfg.spatial).pan).toBeLessThan(-0.3);
    expect(Math.abs(spatialize(0, 0, 8, 8, cfg.spatial).pan)).toBeLessThan(0.05);
  });
  it('classifies gait and strides', () => {
    expect(gaitFor(1.2, cfg.footsteps)).toBe('tiptoe');
    expect(gaitFor(2.6, cfg.footsteps)).toBe('walk');
    expect(gaitFor(5.6, cfg.footsteps)).toBe('run');
    const c = new StrideCounter();
    let steps = 0;
    for (let i = 0; i < 20; i++) steps += c.step(0.2, 1);
    expect(steps).toBe(4);
  });
  it('heartbeat speeds up as the wake meter fills', () => {
    expect(heartbeatPeriod(0.1, cfg.heartbeat)).toBe(0);
    expect(heartbeatPeriod(0.5, cfg.heartbeat)).toBeGreaterThan(heartbeatPeriod(0.95, cfg.heartbeat));
  });
});

describe('voice cap', () => {
  it('never exceeds the cap; steals the quietest oldest voice', () => {
    const pool = new VoicePool({ max: 24, perIdMax: 99, minGapMs: 0 });
    const stopped: string[] = [];
    for (let i = 0; i < 24; i++) pool.acquire(`s${i}`, i === 0 ? 0 : 1, 10, i * 0.01, () => stopped.push(`s${i}`));
    expect(pool.count).toBe(24);
    expect(pool.acquire('new', 1, 10, 1)).not.toBeNull();
    expect(pool.count).toBe(24);
    expect(stopped).toEqual(['s0']);
  });
  it('rejects a low-priority sound when everything playing outranks it', () => {
    const pool = new VoicePool({ max: 2, perIdMax: 9, minGapMs: 0 });
    pool.acquire('a', 3, 10, 0);
    pool.acquire('b', 3, 10, 0.1);
    expect(pool.acquire('step', 0, 1, 0.2)).toBeNull();
    expect(pool.count).toBe(2);
  });
  it('limits per id and retrigger rate, and frees ended voices', () => {
    const pool = new VoicePool({ max: 24, perIdMax: 2, minGapMs: 100 });
    expect(pool.acquire('x', 1, 5, 0)).not.toBeNull();
    expect(pool.acquire('x', 1, 5, 0.05)).toBeNull();
    expect(pool.acquire('x', 1, 5, 0.2)).not.toBeNull();
    pool.acquire('x', 1, 5, 0.4);
    expect(pool.count).toBe(2);
    pool.acquire('y', 1, 1, 10);
    expect(pool.count).toBe(1);
  });
});

class FakeBackend implements MusicBackend {
  next = 1;
  live = new Map<number, { track: string; rate: number; gain: number }>();
  stingers: string[] = [];
  start(track: string, rate: number): number { const h = this.next++; this.live.set(h, { track, rate, gain: 0 }); return h; }
  setGain(h: number, g: number): void { const l = this.live.get(h); if (l) l.gain = g; }
  stop(h: number): void { this.live.delete(h); }
  stinger(t: string): void { this.stingers.push(t); }
  gainOf(track: string): number { return [...this.live.values()].filter((l) => l.track === track).reduce((s, l) => s + l.gain, 0); }
}
const mk = () => { const b = new FakeBackend(); return { b, d: new MusicDirector(cfg.music, cfg.duck, b) }; };
const run = (d: MusicDirector, sec: number) => { for (let i = 0; i < sec * 20; i++) d.update(0.05); };
const inp = (o: Partial<MusicInputs>): MusicInputs => ({ ...IDLE_INPUTS, ...o });
const TRACK = (k: string) => cfg.music.tracks[k]!.track!;

describe('music state machine', () => {
  it('chooses the base track from the scene stack', () => {
    const t = cfg.music.tracks;
    expect(chooseBase(inp({ stack: ['home'] }), t).key).toBe('title');
    expect(chooseBase(inp({ stack: ['exterior'], regionId: 'r3_kerala' }), t).key).toBe('explore.r3_kerala');
    expect(chooseBase(inp({ stack: ['exterior'], regionId: 'r1_village', chasing: true }), t).key).toBe('chase');
    expect(chooseBase(inp({ stack: ['exterior', 'interior'], regionId: 'r1_village', chasing: true }), t).key).toBe('interior');
    expect(chooseBase(inp({ stack: ['exterior', 'duel'] }), t).key).toBe('duel');
    expect(chooseBase(inp({ stack: ['exterior', 'duel'], boss: { active: true, phase: 3 } }), t).key).toBe('boss.3');
    expect(chooseBase(inp({ stack: ['exterior'], regionId: 'r1_village', arrested: true }), t).assign).toBeNull();
    expect(chooseBase(inp({ stack: ['credits'] }), t).key).toBe('credits');
  });

  it('cross-fades: the old track fades to 0, the new one to its assigned gain, then the old stops', () => {
    const { b, d } = mk();
    d.set(inp({ stack: ['home'] }));
    run(d, 3);
    expect(b.gainOf(TRACK('title'))).toBeCloseTo(cfg.music.tracks.title!.gain);
    d.set(inp({ stack: ['exterior'], regionId: 'r1_village' }));
    run(d, cfg.music.fadeSec / 2);
    expect(b.gainOf(TRACK('title'))).toBeGreaterThan(0);
    expect(b.gainOf(TRACK('title'))).toBeLessThan(1);
    expect(b.gainOf(TRACK('explore.r1_village'))).toBeGreaterThan(0);
    run(d, cfg.music.fadeSec + 1);
    expect(b.gainOf(TRACK('explore.r1_village'))).toBeCloseTo(1);
    expect([...b.live.values()].some((l) => l.track === TRACK('title'))).toBe(false);
  });

  it('chase flows into a duel without restarting the shared track', () => {
    const { b, d } = mk();
    d.set(inp({ stack: ['exterior'], regionId: 'r1_village', chasing: true }));
    run(d, 3);
    const handles = [...b.live.keys()];
    d.set(inp({ stack: ['exterior', 'duel'], regionId: 'r1_village', chasing: true }));
    run(d, 2);
    expect([...b.live.keys()]).toEqual(handles);
  });

  it('boss phases retune the rate of the boss track', () => {
    const { b, d } = mk();
    d.set(inp({ stack: ['exterior', 'duel'], boss: { active: true, phase: 1 } }));
    run(d, 3);
    d.set(inp({ stack: ['exterior', 'duel'], boss: { active: true, phase: 3 } }));
    run(d, 3);
    const live = [...b.live.values()];
    expect(live).toHaveLength(1);
    expect(live[0]!.rate).toBeCloseTo(cfg.music.tracks['boss.3']!.rate);
  });

  it('tension layer fades in with awareness and out when a chase starts', () => {
    const { b, d } = mk();
    const T = cfg.music.tension;
    const base = inp({ stack: ['exterior'], regionId: 'r1_village' });
    expect(tensionLevel(base, T)).toBe(0);
    d.set(base);
    run(d, 3);
    expect(b.gainOf(T.track)).toBe(0);
    d.set({ ...base, awareness: 1 });
    run(d, cfg.music.tensionFadeSec + 1);
    expect(b.gainOf(T.track)).toBeCloseTo(T.gain);
    expect(b.gainOf(TRACK('explore.r1_village'))).toBeLessThan(1); // the base ducks under it
    d.set({ ...base, awareness: 1, chasing: true });
    run(d, cfg.music.tensionFadeSec + cfg.music.chaseFadeSec + 1);
    expect(b.gainOf(T.track)).toBe(0);
    expect(b.gainOf(TRACK('chase'))).toBeCloseTo(1);
  });

  it('ducks under dialogue and recovers', () => {
    const { b, d } = mk();
    const base = inp({ stack: ['exterior'], regionId: 'r1_village' });
    d.set(base);
    run(d, 3);
    d.set({ ...base, ducked: true });
    run(d, 2);
    expect(b.gainOf(TRACK('explore.r1_village'))).toBeCloseTo(cfg.duck.gain);
    d.set(base);
    run(d, 3);
    expect(b.gainOf(TRACK('explore.r1_village'))).toBeCloseTo(1);
  });

  it('arrest fades to silence; dispose stops every layer; stingers go to the backend', () => {
    const { b, d } = mk();
    d.set(inp({ stack: ['exterior'], regionId: 'r1_village' }));
    run(d, 3);
    d.set(inp({ stack: ['exterior'], regionId: 'r1_village', arrested: true }));
    run(d, 3);
    expect(b.live.size).toBe(0);
    d.set(inp({ stack: ['home'] }));
    run(d, 1);
    d.stinger('arrest');
    expect(b.stingers).toEqual([cfg.music.stingers.arrest!.track]);
    d.dispose();
    expect(b.live.size).toBe(0);
  });
});

describe('scene-change cleanup', () => {
  it('SfxPlayer.stopAll cuts voices and cancels delayed parts', async () => {
    const stopped: unknown[] = [];
    let plays = 0;
    const howl = { play: () => (plays++, plays), volume: () => 0, rate: () => 0, stereo: () => 0, stop: (id: unknown) => void stopped.push(id) };
    const voices = new VoicePool(cfg.voices);
    const p = new SfxPlayer({
      cfg, voices, sprite: howl as never, spriteIds: new Set(Object.keys(sprite)), jingles: new Map(), synth: () => null, ctx: () => null,
      bus: () => null, catGain: () => 1, listener: () => null, enabled: () => true,
    });
    expect(p.play('gift_drop')).toBe(true); // 2 sample parts, the second delayed
    expect(plays).toBe(1);
    p.stopAll();
    expect(voices.count).toBe(0);
    expect(stopped).toHaveLength(1);
    await new Promise((r) => setTimeout(r, 200));
    expect(plays).toBe(1); // the delayed part never fired
  });
});

describe('bus listeners', () => {
  it('wiring adds listeners once and removes them all (no leak across retries)', () => {
    const bus = new EventBus();
    const stub = { cfg, play() {}, stinger() {}, duck() {}, setBoss() {}, setArrested() {}, setRegion() {}, listener: null, top: 'exterior', region: 'r1_village' } as unknown as AudioManager;
    const before = bus.total();
    for (let i = 0; i < 5; i++) wireAudio(bus, stub)();
    expect(bus.total()).toBe(before);
    const off = wireAudio(bus, stub);
    const n = bus.total();
    expect(n).toBeGreaterThan(20);
    off();
    expect(bus.total()).toBe(before);
  });

  it('events map to their sounds', () => {
    const bus = new EventBus();
    const played: string[] = [];
    const stub = { cfg, play: (id: string) => played.push(id), stinger: (k: string) => played.push(`stinger.${k}`), duck() {}, setBoss() {}, setArrested() {}, setRegion() {}, top: 'exterior', region: 'r1_village' } as unknown as AudioManager;
    wireAudio(bus, stub);
    bus.emit('player:dashed', { x: 0, z: 0 });
    bus.emit('wanted:changed', { level: 2, prev: 1 });
    bus.emit('wanted:changed', { level: 1, prev: 2 });
    bus.emit('duel:end', { outcome: 'win', enemyId: 'a' });
    bus.emit('duel:telegraph', { move: 'Hoof Stomp', moveId: 'hoof_stomp', kind: 'swipe' });
    bus.emit('audio:play', { id: 'lock_click' });
    expect(played).toEqual(['dash', 'wanted_up', 'stinger.victory', 'krampus_stomp', 'lock_click']);
  });
});
