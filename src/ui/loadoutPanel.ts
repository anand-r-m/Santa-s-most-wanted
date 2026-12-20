/** World-map Loadout panel: three slots + every ability (locked ones greyed with the region that unlocks them). */
import { h } from './root';
import { abilityInfo, ABILITY_IDS, type AbilitiesConfig, type AbilityId } from '../systems/combat/combatConfig';
import { setSlot } from '../systems/loadout';
import { fmt, type ProgressionText } from '../systems/progressionConfig';
import type { RegionDef } from '../systems/regions';

export interface LoadoutOptions {
  abilities: AbilitiesConfig;
  text: ProgressionText['loadout'];
  regions: RegionDef[];
  unlocked: () => readonly string[];
  loadout: () => readonly string[];
  onChange: (next: string[]) => void;
  onClose: () => void;
}

export function mountLoadoutPanel(parent: HTMLElement, o: LoadoutOptions): () => void {
  const wrap = h('div', { class: 'loadout-wrap' });
  const panel = h('div', { class: 'loadout-panel' });
  wrap.append(panel);
  let active = 0;
  const render = () => {
    panel.replaceChildren();
    const lo = o.loadout();
    const slots = h('div', { class: 'lo-slots' });
    lo.forEach((id, i) => {
      const a = isId(id) ? abilityInfo(o.abilities, id) : null;
      const b = h('button', { class: `lo-slot${i === active ? ' active' : ''}`, type: 'button' },
        h('span', { class: 'lo-slot-n' }, fmt(o.text.slot, { n: i + 1 })), h('span', { class: 'lo-icon' }, a?.icon ?? '?'), h('span', { class: 'lo-name' }, a?.label ?? id));
      b.addEventListener('click', () => {
        active = i;
        render();
      });
      slots.append(b);
    });
    const list = h('div', { class: 'lo-list' });
    for (const id of ABILITY_IDS) {
      const a = abilityInfo(o.abilities, id);
      const open = o.unlocked().includes(id);
      const by = o.regions.find((r) => r.unlocks === id);
      const item = h('button', { class: `lo-item${open ? '' : ' locked'}${lo.includes(id) ? ' equipped' : ''}`, type: 'button' },
        h('span', { class: 'lo-icon' }, a.icon),
        h('span', { class: 'lo-text' }, h('span', { class: 'lo-name' }, a.label),
          h('span', { class: 'lo-desc' }, open ? a.desc : fmt(o.text.locked, { region: by?.name ?? '???' })),
          open ? h('span', { class: 'lo-cd' }, fmt(o.text.cooldown, { n: a.cooldown })) : ''));
      if (open) {
        item.addEventListener('click', () => {
          o.onChange(setSlot(lo, active, id, o.unlocked()));
          render();
        });
      } else item.disabled = true;
      list.append(item);
    }
    const close = h('button', { class: 'btn btn-primary lo-close', type: 'button' }, o.text.close);
    close.addEventListener('click', o.onClose);
    panel.append(h('div', { class: 'lo-title' }, o.text.title), h('div', { class: 'lo-hint' }, o.text.hint), slots, list, close);
  };
  render();
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap) o.onClose();
  });
  parent.append(wrap);
  return () => wrap.remove();
}

function isId(id: string): id is AbilityId {
  return (ABILITY_IDS as readonly string[]).includes(id);
}
