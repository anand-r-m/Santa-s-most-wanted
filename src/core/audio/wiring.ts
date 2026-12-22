/** Event bus -> sound. The only place that knows which game event makes which sound (the ids live in audio.json). */
import type { EventBus, EventKey, GameEvents } from '../events';
import { gaitFor, StrideCounter } from './mix';
import type { AudioManager } from './index';

export function wireAudio(bus: EventBus, a: AudioManager): () => void {
  const cfg = a.cfg;
  const offs: (() => void)[] = [];
  const on = <K extends EventKey>(k: K, fn: (p: GameEvents[K]) => void) => offs.push(bus.on(k, fn));

  on('audio:play', ({ id, at }) => a.play(id, at ? { at } : {}));
  on('audio:duck', ({ source, on: d }) => a.duck(source, d));

  // Simple one-to-one events (data: audio.json "events").
  for (const [key, sfxId] of Object.entries(cfg.events)) {
    offs.push(bus.on(key as EventKey, ((p: { x?: number; z?: number } | null) => {
      const at = p && typeof p.x === 'number' && typeof p.z === 'number' ? { x: p.x, z: p.z } : undefined;
      a.play(sfxId, at ? { at } : {});
    }) as never));
  }

  // Footsteps from Santa's own movement: surface by scene/region, loudness by gait.
  const stride = new StrideCounter();
  let last: { x: number; z: number; t: number } | null = null;
  on('player:moved', ({ x, z }) => {
    a.listener = { x, z };
    const t = performance.now() / 1000;
    const prev = last;
    last = { x, z, t };
    if (!prev) return;
    const dt = t - prev.t, d = Math.hypot(x - prev.x, z - prev.z);
    if (noSteps || dt <= 0 || dt > 0.25 || d > 2) return stride.reset(); // teleport / first frame after a pause
    const g = cfg.footsteps.gaits[gaitFor(d / dt, cfg.footsteps)];
    if (!stride.step(d, g.stride)) return;
    const table = a.top === 'interior' ? cfg.footsteps.interior : cfg.footsteps.exterior;
    const id = table[a.region ?? ''] ?? 'step_snow';
    a.play(id, { vol: g.vol, rate: g.rate });
  });

  let noSteps = false;
  on('scene:change', () => { noSteps = false; last = null; stride.reset(); a.sceneReset(); });
  on('player:jumped', ({ kind }) => { noSteps = true; a.play(kind === 'zipline' ? 'zip_whirr' : 'jump'); });
  on('player:landed', () => { noSteps = false; a.play('land'); });
  on('player:ferry', ({ riding }) => { noSteps = riding; });

  // Combat.
  let combo = 1;
  on('combat:swing', (e) => { combo = e.combo; a.play('swing', { rate: cfg.combat.comboPitch[Math.min(e.combo, cfg.combat.comboPitch.length) - 1] ?? 1 }); });
  on('combat:hit', (e) => {
    const id = cfg.combat.hitKinds[e.kind] ?? 'hit_generic';
    const pitch = cfg.combat.comboPitch[Math.min(combo, cfg.combat.comboPitch.length) - 1] ?? 1;
    if (e.kind === 'melee') a.play(combo >= 3 ? 'hit_melee_big' : id, { rate: pitch, at: { x: e.x, z: e.z } });
    else a.play(id, { at: { x: e.x, z: e.z } });
  });
  on('ability:used', ({ id }) => a.play(cfg.combat.abilities[id] ?? 'ab_generic'));
  on('duel:telegraph', (e) => a.play(cfg.combat.bossTelegraphs[e.moveId] ?? cfg.combat.telegraphKinds[e.kind] ?? 'telegraph'));
  on('duel:end', ({ outcome }) => {
    if (outcome === 'win') a.stinger('victory');
    else if (outcome === 'lose') a.stinger('lose');
  });
  on('boss:music', ({ active, phase }) => a.setBoss(active, phase));
  on('boss:phase', () => undefined); // krampus_roar comes from the events map

  // Stealth / flow.
  on('wanted:changed', ({ level, prev }) => { if (level > prev) a.play('wanted_up'); });
  on('player:arrested', () => { a.halt(); a.setArrested(true); a.stinger('arrest'); });
  on('region:complete', () => a.stinger('summary'));
  on('region:failed', () => { a.halt(); a.stinger('lose'); });
  on('gift:chosen', ({ correct }) => a.play(correct ? 'heal' : 'denied'));
  on('flow:state', (s) => { if ('regionId' in s && s.regionId) a.setRegion(s.regionId); });
  on('lock:riddle', () => a.duck('riddle', true));
  on('lock:solved', () => a.duck('riddle', false));
  on('lock:cancel', () => a.duck('riddle', false));
  return () => { for (const o of offs) o(); };
}
