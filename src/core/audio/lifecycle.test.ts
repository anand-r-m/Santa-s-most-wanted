import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import assetsJson from '../../data/assets.json';
import audioJson from '../../data/audio.json';
import sprite from '../../data/sfxSprite.json';
import { EventBus } from '../events';
import { parseAudio } from './config';
import { AudioManager } from './index';
import { IDLE_INPUTS, MusicDirector, type MusicBackend } from './musicDirector';

const howler = vi.hoisted(() => ({ Howler: { ctx: null as unknown, masterGain: {}, autoSuspend: true, muted: false, mute(m: boolean) { this.muted = m; } } }));
vi.mock('howler', () => ({
  Howler: howler.Howler,
  Howl: class { play() { return 1; } volume() {} rate() {} stereo() {} stop() {} },
}));

const audioIds = new Set(Object.keys((assetsJson as { audio: Record<string, unknown> }).audio));
const cfg = parseAudio(audioJson, audioIds, new Set(Object.keys(sprite)));

const values: number[] = [];
const param = () => ({
  value: 0,
  setTargetAtTime: (v: number) => void values.push(v),
  setValueAtTime: (v: number) => void values.push(v),
  linearRampToValueAtTime: (v: number) => void values.push(v),
  exponentialRampToValueAtTime: (v: number) => void values.push(v),
});
const node = (): Record<string, unknown> => ({
  gain: param(), frequency: param(), pan: param(), Q: param(),
  connect: (n: unknown) => n, disconnect() {}, start() {}, stop() {},
});

class FakeCtx extends EventTarget {
  state = 'suspended';
  allow = false;
  currentTime = 0;
  sampleRate = 100;
  sources: unknown[] = [];
  resumes = 0;
  resume() {
    this.resumes++;
    if (!this.allow) return Promise.reject(new Error('not allowed'));
    this.state = 'running';
    return Promise.resolve();
  }
  createMediaElementSource(el: unknown) {
    if (this.sources.includes(el)) throw new Error('second source for one element');
    this.sources.push(el);
    return node();
  }
  createGain = node;
  createOscillator = node;
  createBiquadFilter = node;
  createStereoPanner = node;
  createBufferSource = node;
  createBuffer = (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) });
}

let allowPlay = false;
const elements: FakeAudio[] = [];
class FakeAudio {
  paused = true;
  src = '';
  crossOrigin = '';
  preload = '';
  loop = false;
  playbackRate = 1;
  currentTime = 0;
  constructor() { elements.push(this); }
  canPlayType() { return 'probably'; }
  play() {
    if (!allowPlay) return Promise.reject(new Error('NotAllowedError'));
    this.paused = false;
    return Promise.resolve();
  }
  pause() { this.paused = true; }
}

const flush = () => new Promise((r) => setTimeout(r, 0));
let ctx: FakeCtx, win: EventTarget, doc: EventTarget & { visibilityState: string }, bus: EventBus, audio: AudioManager;
const playing = () => elements.filter((e) => e.loop && !e.paused).length;
const gesture = async (type = 'click') => { win.dispatchEvent(new Event(type)); await flush(); };
const allowAll = () => { ctx.allow = true; allowPlay = true; };
const visibility = async (v: string) => { doc.visibilityState = v; doc.dispatchEvent(new Event('visibilitychange')); await flush(); };
const run = (sec: number) => { for (let i = 0; i < sec * 20; i++) audio.update(0.05); };

beforeEach(() => {
  allowPlay = false;
  elements.length = 0;
  values.length = 0;
  ctx = new FakeCtx();
  win = new EventTarget();
  doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  howler.Howler.ctx = ctx;
  howler.Howler.autoSuspend = true;
  howler.Howler.muted = false;
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('Audio', FakeAudio);
  bus = new EventBus();
  audio = new AudioManager(assetsJson.audio as never, '/', bus, cfg);
  audio.setScenes(['exterior'], 'r1_village', true);
});
afterEach(() => { audio.dispose(); vi.unstubAllGlobals(); });

describe('unlock (S04)', () => {
  it('retries on the next gesture until resume() and play() succeed, reusing the slots', async () => {
    await gesture('pointerdown');
    expect(ctx.state).toBe('suspended');
    expect(playing()).toBe(0);
    allowAll();
    await gesture('pointerup');
    await gesture('touchend');
    expect(ctx.state).toBe('running');
    expect(playing()).toBe(1);
    expect(ctx.sources).toHaveLength(4);
  });
});

describe('recovery and visibility (S07, S08, S09)', () => {
  beforeEach(async () => { allowAll(); await gesture(); });
  const interrupt = () => { ctx.state = 'interrupted'; for (const e of elements) e.paused = true; };

  it('keeps Howler from suspending the shared context', () => {
    expect(howler.Howler.autoSuspend).toBe(false);
  });
  it.each(['statechange', 'pageshow', 'visibility', 'gesture'])('comes back after an interruption via %s', async (how) => {
    interrupt();
    if (how === 'statechange') ctx.dispatchEvent(new Event('statechange'));
    else if (how === 'pageshow') win.dispatchEvent(new Event('pageshow'));
    else if (how === 'visibility') await visibility('visible');
    else await gesture('keydown');
    await flush();
    expect(ctx.state).toBe('running');
    expect(playing()).toBe(1);
  });
  it('silences a hidden tab and restores it', async () => {
    await visibility('hidden');
    expect(playing()).toBe(0);
    expect(howler.Howler.muted).toBe(true);
    await visibility('visible');
    expect(playing()).toBe(1);
    expect(howler.Howler.muted).toBe(false);
  });
  it('does not fight a game pause', async () => {
    audio.mute(true);
    await visibility('hidden');
    await visibility('visible');
    await gesture();
    expect(playing()).toBe(0);
    expect(howler.Howler.muted).toBe(true);
    audio.mute(false);
    await flush();
    expect(playing()).toBe(1);
  });
});

const drone = [{ id: 'd', kind: 'drone', x: 1, z: 1, state: 'patrol', active: true }];

describe('scene and run cleanup (S17, S24)', () => {
  beforeEach(async () => { allowAll(); audio.listener = { x: 0, z: 0 }; await gesture(); });

  it('a replaced scene stack drops boss state and duck sources', () => {
    audio.setScenes(['exterior', 'duel'], null, false);
    audio.setBoss(true, 2);
    audio.duck('card', true);
    bus.emit('scene:change', { to: 'exterior' });
    audio.setScenes(['exterior'], 'r1_village', true);
    run(3);
    expect(audio.director.state.baseKey).toBe('explore.r1_village');
    expect(audio.director.state.duck).toBe(1);
  });
  it('footsteps come back after quitting mid-jump', () => {
    const spy = vi.spyOn(audio, 'play');
    let t = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (t += 100));
    bus.emit('player:jumped', { kind: 'jump' });
    bus.emit('scene:change', { to: 'exterior' });
    for (let i = 0; i < 20; i++) bus.emit('player:moved', { x: i * 0.3, z: 0 });
    expect(spy).toHaveBeenCalled();
    vi.restoreAllMocks();
  });
  it('stops emitters when a scene is pushed on top', () => {
    audio.updateEmitters(0.1, drone);
    expect(audio.emitters.count).toBe(1);
    audio.setScenes(['exterior', 'interior'], null, false);
    expect(audio.emitters.count).toBe(0);
  });
  it.each(['player:arrested', 'region:failed'] as const)('%s stops emitters and the heartbeat until the next scene', (ev) => {
    audio.setScenes(['exterior', 'interior'], null, false);
    audio.setWake(1);
    audio.updateEmitters(0.1, drone);
    bus.emit(ev, (ev === 'region:failed' ? { reason: 'dawn' } : { enemyType: 'parent', enemyId: 'p' }) as never);
    const spy = vi.spyOn(audio.sfx, 'play');
    audio.setWake(1);
    audio.updateEmitters(0.1, drone);
    run(3);
    expect(audio.emitters.count).toBe(0);
    expect(spy).not.toHaveBeenCalledWith('heartbeat');
    bus.emit('scene:change', { to: 'exterior' });
    audio.setScenes(['exterior'], 'r1_village', true);
    audio.updateEmitters(0.1, drone);
    expect(audio.emitters.count).toBe(1);
  });
});

describe('finite values', () => {
  it('never hands NaN to WebAudio, even with broken settings', async () => {
    allowAll();
    audio.applySettings({ musicVolume: NaN, sfxVolume: NaN } as never);
    audio.listener = { x: 0, z: 0 };
    await gesture();
    audio.setThreat(NaN, false);
    audio.setWake(NaN);
    audio.play('jump', { rate: NaN, vol: NaN });
    audio.updateEmitters(0.1, [{ ...drone[0]!, x: NaN }]);
    run(1);
    expect(values.length).toBeGreaterThan(0);
    expect(values.filter((v) => !Number.isFinite(v))).toEqual([]);
  });
});

describe('full music pool (S24)', () => {
  const backend = (free: () => boolean) => {
    const started: string[] = [];
    let h = 0;
    const b: MusicBackend = { start: (t) => (free() ? (started.push(t), ++h) : null), setGain() {}, stop() {}, stinger() {} };
    return { b, started };
  };
  it('retries the base track on a later update', () => {
    let free = false;
    const { b, started } = backend(() => free);
    const d = new MusicDirector(cfg.music, cfg.duck, b);
    d.set({ ...IDLE_INPUTS, stack: ['home'] });
    d.update(0.05);
    expect(started).toEqual([]);
    free = true;
    d.update(0.05);
    expect(d.state.base).toBe(cfg.music.tracks.title!.track);
    expect(d.state.baseKey).toBe('title');
  });
  it('evicts a fading layer to make room', () => {
    let live = 0;
    const b: MusicBackend = { start: () => (live < 1 ? ++live : null), setGain() {}, stop: () => void live--, stinger() {} };
    const d = new MusicDirector(cfg.music, cfg.duck, b);
    d.set({ ...IDLE_INPUTS, stack: ['home'] });
    d.update(0.5);
    d.set({ ...IDLE_INPUTS, stack: ['credits'] });
    expect(d.state.base).toBe(cfg.music.tracks.credits!.track);
  });
});
