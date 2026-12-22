/** ?demo=1: the ` key opens a hidden menu that jumps to any scene (for hand-recorded shots). */
import { h } from '../ui/root';
import type { Driver } from '../debug/bot/driver';
import { PROGRESSION } from '../systems/progressionConfig';
import * as J from './jumps';

export function mountJumpMenu(d: Driver, setSafe: (on: boolean) => void): void {
  const el = h('div', { class: 'demo-menu', hidden: '' });
  let busy = false;
  const add = (name: string, run: () => Promise<void>) => {
    const b = h('button', { type: 'button' }, name);
    b.addEventListener('click', () => {
      if (busy) return;
      busy = true;
      el.hidden = true;
      setSafe(true);
      d.g.ctx.pause.set('arrest', false);
      void run().catch((e: unknown) => console.error('[demo] jump failed', e)).finally(() => (busy = false));
    });
    el.append(b);
  };
  const inR1 = (then: () => Promise<void>) => async () => { await J.region(d, 'r1_village'); await then(); };
  add('Home', () => J.goto(d, 'home'));
  add('Intro', () => J.goto(d, 'intro'));
  add('R1 village', () => J.region(d, 'r1_village'));
  add('R1 inside a house', inR1(() => J.house(d, 'h3')));
  add('Duel (super full)', inR1(async () => { await J.fight(d); d.duel!.state.spirit.value = 1; }));
  add('Arrest report', inR1(async () => { setSafe(false); d.exterior!.stealth.arrestResisting(d.exterior!.stealth.enemies[0]!); }));
  add('Dawn summary', () => J.summary(d));
  add('Upgrade draft', () => J.goto(d, 'draft'));
  add('Loadout', async () => { await J.goto(d, 'home'); await d.clickText('.home-btn', PROGRESSION.text.home.loadout); });
  add('R2 city', () => J.region(d, 'r2_city'));
  add('R3 Kerala (Aunty)', async () => {
    await J.region(d, 'r3_kerala');
    const e = d.exterior!, a = e.stealth.enemies.find((x) => x.type.kind === 'aunty')!;
    d.setup.placeSanta(a.x - 3, a.z);
  });
  add('R4 North Pole', () => J.region(d, 'r4_pole'));
  add('Krampus phase 3', async () => {
    await J.region(d, 'r4_pole');
    await J.boss(d);
    await d.until(() => d.duel?.phase === 'fight', 8000, 'the fight');
    d.duel!.state.setBossPhase(3);
  });
  add('Ending', () => J.goto(d, 'ending'));
  document.body.append(el);
  window.addEventListener('keydown', (e) => { if (e.code === 'Backquote') el.hidden = !el.hidden; });
}
