/** ?debug=1: flow / progression tools: jump to any flow state, complete a region instantly, grant upgrades, unlock abilities, reset. */
import type { DebugOverlay } from './overlay';
import type { GameFlow } from '../core/gameFlow';
import type { Progress } from '../core/progress';
import type { SceneManager } from '../scenes/SceneManager';
import { nextRegion, REGIONS } from '../systems/regions';
import { UPGRADES } from '../systems/upgrades';
import type { RegionResult } from '../systems/runStats';

export function mountFlowDebug(d: DebugOverlay, flow: GameFlow, p: Progress, scenes: SceneManager): void {
  const fakeResult = (): RegionResult => {
    const s = flow.state;
    const id = s.name === 'region' || s.name === 'summary' || s.name === 'draft' ? s.regionId : (nextRegion(p.completed)?.id ?? REGIONS[0]!.id);
    const total = REGIONS.find((r) => r.id === id)?.gifts ?? 5;
    return { regionId: id === 'debug' ? REGIONS[0]!.id : id, delivered: total, total, secondsLeft: 90, dawnSeconds: 360, right: Math.max(0, total - 1), gifts: [
      { houseId: 'h1', kid: 'Arjun', wantedId: 'telescope', gotId: 'socks', correct: false, line: 'Arjun wanted a telescope. Arjun got socks.' },
    ], spotted: 1, woken: 0, duelsWon: 1, elves: id === 'r4_pole' ? 5 : 0 };
  };
  let upIdx = 0;
  d.info('flow', () => `${flow.state.name}${'regionId' in flow.state ? ` (${flow.state.regionId})` : ''} · scenes ${scenes.depth} · done [${[...p.completed].join(', ')}]`);
  d.info('progress', () => `upgrades [${p.upgrades.join(', ')}] · abilities [${p.abilities.join(', ')}] · loadout [${p.loadout.join(', ')}]`);
  d.button('flow: home', () => flow.dispatch({ type: 'goto', to: 'home' }));
  d.button('flow: draft', () => flow.dispatch({ type: 'goto', to: 'draft' }));
  d.button('flow: intro', () => flow.dispatch({ type: 'goto', to: 'intro' }));
  d.button('flow: credits', () => flow.dispatch({ type: 'goto', to: 'credits' }));
  d.button('flow: ending', () => flow.dispatch({ type: 'goto', to: 'ending' }));
  d.button('complete region', () => flow.dispatch({ type: 'forceComplete', result: fakeResult() }));
  d.button('upgrade +', () => {
    const u = UPGRADES.upgrades.find((x) => !p.hasUpgrade(x.id));
    if (u) p.addUpgrade(u.id);
    p.persist();
  });
  d.button('upgrade: next (cycle)', () => {
    const u = UPGRADES.upgrades[upIdx++ % UPGRADES.upgrades.length]!;
    if (!p.hasUpgrade(u.id)) p.addUpgrade(u.id);
    p.persist();
  });
  d.button('all upgrades', () => {
    for (const u of UPGRADES.upgrades) p.addUpgrade(u.id);
    p.persist();
  });
  d.button('unlock abilities', () => {
    p.unlockAllAbilities();
    p.persist();
  });
  d.button('RESET progress', () => {
    p.reset();
    flow.dispatch({ type: 'goto', to: 'home' });
  });
}
