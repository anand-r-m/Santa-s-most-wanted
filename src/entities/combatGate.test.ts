import { describe, expect, it } from 'vitest';
import { AssetRegistry } from '../core/assets/registry';
import { parseAssets } from '../core/assets/parse';
import { EventBus } from '../core/events';
import { Input } from '../core/input/input';
import { Grid } from '../world/grid';
import { Puffs } from '../render/particles/puffs';
import { Player } from './player';
import { parsePlayer } from './playerConfig';
import playerJson from '../data/player.json';
import assetsJson from '../data/assets.json';

function setup() {
  const bus = new EventBus();
  const input = new Input();
  const player = new Player(parsePlayer(playerJson), new Grid(10, 10), new AssetRegistry(parseAssets(assetsJson), {}, null), bus, new Puffs(4), 5, 5);
  const seen: string[] = [];
  bus.on('input:attack', () => seen.push('attack'));
  bus.on('input:ability', ({ slot }) => seen.push(`ability${slot}`));
  bus.on('input:interact', () => seen.push('interact'));
  const press = () => {
    for (const k of ['Space', 'Digit1', 'Digit2', 'Digit3', 'KeyE']) input.keyDown(k);
    player.update(1 / 60, input, { right: { x: 1, z: 0 }, forward: { x: 0, z: 1 } }, true);
    input.endFrame();
    for (const k of ['Space', 'Digit1', 'Digit2', 'Digit3', 'KeyE']) input.keyUp(k);
  };
  return { player, seen, press };
}

describe('combat exists only in duels', () => {
  it('outside a duel, attack and ability keys do nothing (only interact is read)', () => {
    const { seen, press } = setup();
    press();
    expect(seen).toEqual(['interact']);
  });
  it('inside a duel (combatEnabled) they become events', () => {
    const { player, seen, press } = setup();
    player.combatEnabled = true;
    press();
    expect(seen).toEqual(['attack', 'ability1', 'ability2', 'ability3', 'interact']);
  });
});
