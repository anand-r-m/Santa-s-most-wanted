/** Duel → exterior: every outcome must release the lock, open the wipe and hand over to the right next state (BUGS.md S01). */
import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../core/events';

vi.mock('../../ui/duelCards', () => ({
  showVs: vi.fn(),
  Wipe: class {
    covered = false;
    cover(done?: () => void): void { this.covered = true; done?.(); }
    uncover(): void { this.covered = false; }
    dispose(): void {}
  },
}));
vi.mock('../../ui/worldTags', () => ({ WorldPops: class { show(): void {} update(): void {} dispose(): void {} } }));

const { DuelLink } = await import('./duelLink');

function setup() {
  const bus = new EventBus();
  const pushes: string[] = [];
  const wanted: number[] = [];
  bus.on('scene:push', ({ to }) => pushes.push(to));
  bus.on('wanted:add', ({ amount }) => wanted.push(amount));
  const mods = { get: (_: string, d: number) => d, getInt: (_: string, d: number) => d };
  const stealth = { onCatch: null, graceLeft: 0, endDuel: vi.fn(), holdForDuel: vi.fn(), arrestResisting: vi.fn(), enemies: [] };
  const enemy = { id: 'a1', type: { duel: 'tax_agent' }, wrap: vi.fn(), stunLeft: 0 };
  const other = { id: 'a2', type: { duel: 'tax_agent' }, wrap: vi.fn(), stunLeft: 0 };
  const player = { x: 0, z: 0, root: { traverse: () => {} } };
  const link = new DuelLink({ bus, ui: {}, debug: null, progress: { mods } } as never, { id: 'r1_village', lighting: 'r1_night' } as never, player as never, stealth as never, 5, 1);
  const wipe = (link as unknown as { wipe: { covered: boolean } }).wipe;
  return { bus, link, stealth, enemy, other, pushes, wanted, wipe };
}

describe('duel results in the exterior', () => {
  it('lose → arrest, screen uncovered', () => {
    const s = setup();
    s.link.start(s.enemy as never);
    expect(s.pushes).toEqual(['duel']);
    s.link.health.hp = 0;
    s.link.onResult({ outcome: 'lose', enemyId: 'a1' });
    expect(s.stealth.arrestResisting).toHaveBeenCalledWith(s.enemy);
    expect(s.stealth.endDuel).toHaveBeenCalled();
    expect(s.wipe.covered).toBe(false);
  });

  it('win → the enemy is wrapped, grace period, Wanted up, no arrest', () => {
    const s = setup();
    s.link.start(s.enemy as never);
    s.link.onResult({ outcome: 'win', enemyId: 'a1' });
    expect(s.enemy.wrap).toHaveBeenCalled();
    expect(s.stealth.graceLeft).toBeGreaterThan(0);
    expect(s.wanted).toHaveLength(1);
    expect(s.stealth.arrestResisting).not.toHaveBeenCalled();
    expect(s.wipe.covered).toBe(false);
  });

  it('escape → the enemy is stunned, grace period, no arrest', () => {
    const s = setup();
    s.link.start(s.enemy as never);
    s.link.onResult({ outcome: 'escape', enemyId: 'a1' });
    expect(s.enemy.stunLeft).toBeGreaterThan(0);
    expect(s.stealth.graceLeft).toBeGreaterThan(0);
    expect(s.stealth.arrestResisting).not.toHaveBeenCalled();
    expect(s.wipe.covered).toBe(false);
  });

  it('only one duel at a time, and a new one can start after each result', () => {
    const s = setup();
    s.link.start(s.enemy as never);
    s.link.start(s.other as never);
    expect(s.pushes).toHaveLength(1);
    s.link.onResult({ outcome: 'escape', enemyId: 'a1' });
    s.link.start(s.other as never);
    expect(s.pushes).toHaveLength(2);
  });

  it('a boss rematch refills the cookies and tells everyone (the HUD and the watchdog kept seeing 0)', () => {
    const s = setup();
    const seen: number[] = [];
    s.link.startBoss();
    s.link.health.hp = 0;
    s.link.onResult({ outcome: 'lose', enemyId: 'krampus' });
    s.bus.on('player:health', ({ hp }) => seen.push(hp));
    expect(s.link.startBoss()).toBe(true);
    expect(s.link.health.hp).toBe(5);
    expect(seen.at(-1)).toBe(5);
  });

  it('the boss cannot start while an agent duel is starting, and says so (S14)', () => {
    const s = setup();
    s.link.start(s.enemy as never);
    expect(s.link.startBoss()).toBe(false);
    s.link.onResult({ outcome: 'escape', enemyId: 'a1' });
    expect(s.link.startBoss()).toBe(true);
    expect(s.stealth.holdForDuel).toHaveBeenCalled();
    expect(s.pushes).toEqual(['duel', 'duel']);
  });
});
