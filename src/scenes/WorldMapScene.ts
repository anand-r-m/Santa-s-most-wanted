import { DomScene } from './flow/DomScene';
import { h } from '../ui/root';
import { mountLoadoutPanel } from '../ui/loadoutPanel';
import { fmt, PROGRESSION } from '../systems/progressionConfig';
import { isEnterable, nextRegion, REGIONS, regionStatus, type RegionDef } from '../systems/regions';
import { upgradeById } from '../systems/upgrades';
import { ABILITIES } from './DuelScene';

const NS = 'http://www.w3.org/2000/svg';
type Pt = [number, number];

/** A gentle arc between two pins (quadratic bezier, bowed to one side). */
function curve(a: Pt, b: Pt, bow: number): { d: string; c: Pt } {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const nx = -(b[1] - a[1]), ny = b[0] - a[0];
  const len = Math.hypot(nx, ny) || 1;
  const c: Pt = [mx + (nx / len) * bow * Math.hypot(b[0] - a[0], b[1] - a[1]), my + (ny / len) * bow * Math.hypot(b[0] - a[0], b[1] - a[1])];
  return { d: `M${a[0]},${a[1]} Q${c[0]},${c[1]} ${b[0]},${b[1]}`, c };
}

const MAP_SVG = `<svg class="map-svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
<rect x="-400" width="2080" height="720" fill="#0F1630"/>
<g stroke="#1E2A55" stroke-width="2" fill="none"><ellipse cx="640" cy="360" rx="600" ry="330"/><ellipse cx="640" cy="360" rx="400" ry="330"/><ellipse cx="640" cy="360" rx="200" ry="330"/><line x1="40" y1="360" x2="1240" y2="360"/><line x1="100" y1="200" x2="1180" y2="200"/><line x1="100" y1="520" x2="1180" y2="520"/></g>
<polygon points="470,40 560,20 720,22 820,48 760,110 620,120 520,96" fill="#E8F0FF"/><polygon points="620,120 760,110 820,48 720,22" fill="#B9C8E8"/>
<polygon points="140,190 260,150 380,170 420,240 360,330 330,420 280,470 230,400 180,330 120,270" fill="#2E3F78"/><polygon points="260,150 380,170 420,240 360,330 300,300" fill="#3D5191"/>
<polygon points="300,470 360,480 380,560 340,660 300,640 280,550" fill="#2E3F78"/>
<polygon points="520,170 640,150 700,190 680,260 610,290 540,270 500,220" fill="#2E3F78"/><polygon points="640,150 700,190 680,260 640,240" fill="#3D5191"/>
<polygon points="560,300 660,300 700,380 670,500 610,560 570,460 540,360" fill="#2E3F78"/>
<polygon points="700,170 860,140 1040,160 1120,230 1060,300 960,330 900,380 840,320 760,280 700,240" fill="#2E3F78"/><polygon points="860,140 1040,160 1120,230 1060,300 960,250" fill="#3D5191"/>
<polygon points="850,330 920,350 900,440 870,420" fill="#2E8B57"/><polygon points="1000,470 1120,450 1160,520 1080,560 1010,540" fill="#2E3F78"/>
<g fill="#E8F0FF"><circle cx="90" cy="80" r="2"/><circle cx="1180" cy="90" r="2"/><circle cx="1220" cy="620" r="2"/><circle cx="60" cy="640" r="2"/></g>
<g class="map-routes"></g>
<g class="map-sleigh"><g transform="scale(1.3) rotate(-10)"><path d="M-22,4 Q-26,14 -14,16 L18,16 Q26,14 22,4 Z" fill="#D6342E"/><path d="M-14,4 L16,4 L20,-6 L-10,-6 Z" fill="#A8282A"/><circle cx="-2" cy="-12" r="6" fill="#D6342E"/><path d="M-26,20 Q0,24 28,20" stroke="#F2C94C" stroke-width="3" fill="none"/><path d="M24,-2 L44,-10 M30,4 L50,-2" stroke="#C9A06A" stroke-width="3"/></g></g>
</svg>`;

/** World route map (board 07): the 4 regions + sleigh route, states, Fly, upgrades + Loadout. */
export class WorldMapScene extends DomScene {
  readonly id = 'worldmap' as const;
  protected readonly cls = 'screen-map';
  private selected: RegionDef | null = null;
  private pins = new Map<string, HTMLElement>();
  private fly!: HTMLButtonElement;
  private note!: HTMLElement;
  private zoom!: HTMLElement;
  private sleigh!: SVGGElement;
  private sleighAt: Pt = [0, 0];
  private anim: { t: number; path: SVGPathElement; len: number; to: RegionDef } | null = null;
  private loadoutOff: (() => void) | null = null;

  protected build(): void {
    const T = PROGRESSION.text.map;
    const P = this.ctx.progress;
    const done = P.completed;
    const stage = h('div', { class: 'map-stage' });
    this.zoom = h('div', { class: 'map-zoom' });
    this.zoom.innerHTML = MAP_SVG;
    stage.append(this.zoom);
    const svg = this.zoom.querySelector('svg')!;
    this.sleigh = svg.querySelector<SVGGElement>('.map-sleigh')!;
    this.drawRoutes(svg.querySelector('.map-routes')!, done);

    const next = nextRegion(done);
    this.selected = next ?? REGIONS.find((r) => isEnterable(r, done)) ?? null;
    for (const r of REGIONS) {
      const pin = this.pin(r, done);
      this.pins.set(r.id, pin);
      this.zoom.append(pin);
    }
    // The sleigh waits at the last stop it finished (or just before the first one).
    const last = [...REGIONS].reverse().find((r) => done.has(r.id));
    const first = REGIONS[0]!;
    this.setSleigh(last ? last.map : [first.map[0] - 110, first.map[1] - 70], last ? 0 : -18);

    const nightN = Math.min(REGIONS.length, done.size + 1);
    const head = h('div', { class: 'map-head' }, h('span', { class: 'map-kicker' }, T.kicker), h('span', { class: 'map-title' }, T.title),
      h('span', { class: 'map-night' }, fmt(T.night, { n: nightN, total: REGIONS.length })));
    const owned = h('div', { class: 'map-owned' }, h('span', { class: 'map-owned-lbl' }, `${P.upgrades.length} ${T.held}`));
    const icons = h('div', { class: 'map-owned-icons' });
    for (const id of P.upgrades) {
      const u = upgradeById(id);
      if (u) icons.append(h('span', { class: 'own-icon', title: `${u.name}: ${u.desc}`, 'data-rarity': u.rarity }, u.icon));
    }
    if (!P.upgrades.length) icons.append(h('span', { class: 'own-none' }, T.noUpgrades));
    owned.append(icons);

    this.note = h('div', { class: 'map-note' });
    this.fly = h('button', { class: 'btn btn-primary map-fly', type: 'button' }, '');
    this.fly.addEventListener('click', () => this.startFly());
    const loadout = h('button', { class: 'btn btn-kraft', type: 'button' }, T.loadout);
    loadout.addEventListener('click', () => this.openLoadout());
    const stats = h('div', { class: 'map-stats' },
      h('span', {}, h('b', {}, String(done.size)), ` ${T.completed}`), h('span', {}, h('b', {}, String(P.upgrades.length)), ` ${T.held}`));
    const bar = h('div', { class: 'map-bar' }, stats, this.note, h('div', { class: 'map-btns' }, loadout, this.fly));
    this.root.append(stage, head, owned, bar);
    this.refresh();
    this.keys({ Enter: () => this.startFly(), Space: () => this.startFly(), KeyL: () => this.openLoadout() });
  }

  /** Dashed route segments between consecutive regions: gold done, amber next, faded later. */
  private drawRoutes(g: Element, done: Set<string>): void {
    for (let i = 1; i < REGIONS.length; i++) {
      const a = REGIONS[i - 1]!, b = REGIONS[i]!;
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', curve(a.map, b.map, i % 2 ? 0.25 : -0.25).d);
      path.setAttribute('class', `route ${done.has(b.id) ? 'done' : done.has(a.id) ? 'next' : 'later'}`);
      g.append(path);
    }
  }

  private pin(r: RegionDef, done: Set<string>): HTMLElement {
    const T = PROGRESSION.text.map;
    const st = regionStatus(r, done);
    const best = this.ctx.progress.bestRating(r.id);
    const badge = h('div', { class: 'pin-badge' }, st === 'completed' ? '✓' : String(r.order));
    const card = h('div', { class: 'pin-card' }, h('span', { class: 'pin-name' }, r.name));
    if (st === 'completed') card.append(h('span', { class: 'pin-sub' }, `${T.done}${best ? ` · ${PROGRESSION.rating.labels[best]}` : ''}`));
    else if (st === 'next') card.append(h('span', { class: 'pin-sub' }, `${T.next}${r.gifts ? ` · ${fmt(T.gifts, { n: r.gifts })}` : ''}`));
    else card.append(h('span', { class: 'pin-sub' }, r.blurb.split('·').pop()!.trim()), h('span', { class: 'pin-tag' }, st === 'soon' ? T.soon : T.locked));
    const pin = h('button', { class: `map-pin ${st}`, type: 'button' }, badge, card);
    pin.style.left = `${(r.map[0] / 1280) * 100}%`;
    pin.style.top = `${(r.map[1] / 720) * 100}%`;
    pin.addEventListener('click', () => {
      this.selected = r;
      this.refresh();
    });
    return pin;
  }

  /** Selection ring, Fly button text and the status note. */
  private refresh(): void {
    const T = PROGRESSION.text.map;
    const done = this.ctx.progress.completed;
    for (const [id, el] of this.pins) el.classList.toggle('sel', this.selected?.id === id);
    const r = this.selected;
    const ok = !!r && isEnterable(r, done);
    this.fly.disabled = !ok || !!this.anim;
    this.fly.textContent = ok ? fmt(done.has(r!.id) ? `${T.replay} ${T.fly}` : T.fly, { name: r!.name.split(' ').slice(0, 2).join(' ') }) : T.flyDisabled;
    this.note.textContent = r ? (ok ? r.blurb : r.available ? T.locked : T.soon) : '';
  }

  private setSleigh(p: Pt, rot = 0): void {
    this.sleighAt = p;
    this.sleigh.setAttribute('transform', `translate(${p[0]},${p[1]}) rotate(${rot})`);
  }

  private startFly(): void {
    const r = this.selected;
    if (!r || this.anim || this.loadoutOff || !isEnterable(r, this.ctx.progress.completed)) return;
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', curve(this.sleighAt, r.map, 0.2).d);
    this.anim = { t: 0, path, len: path.getTotalLength(), to: r };
    this.zoom.style.transformOrigin = `${(r.map[0] / 1280) * 100}% ${(r.map[1] / 720) * 100}%`;
    this.refresh();
  }

  protected override tick(dt: number): void {
    const a = this.anim;
    if (!a) return;
    a.t += dt;
    const k = Math.min(1, a.t / PROGRESSION.flySeconds);
    const e = k * k * (3 - 2 * k);
    const p = a.path.getPointAtLength(a.len * e), q = a.path.getPointAtLength(Math.min(a.len, a.len * e + 1));
    this.setSleigh([p.x, p.y], (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI);
    // The map zooms into the destination for the last part of the flight.
    this.zoom.style.transform = `scale(${1 + 1.6 * Math.max(0, (k - 0.4) / 0.6) ** 2})`;
    if (k >= 1) {
      this.anim = null;
      this.flow({ type: 'fly', regionId: a.to.id });
    }
  }

  private openLoadout(): void {
    if (this.loadoutOff || this.anim) return;
    const P = this.ctx.progress;
    const close = () => {
      this.loadoutOff?.();
      this.loadoutOff = null;
    };
    this.loadoutOff = mountLoadoutPanel(this.root, {
      abilities: ABILITIES, text: PROGRESSION.text.loadout, regions: REGIONS,
      unlocked: () => P.abilities, loadout: () => P.loadout,
      onChange: (next) => {
        P.setLoadout(next);
        P.persist();
      },
      onClose: close,
    });
  }

  override exit(): void {
    this.loadoutOff?.();
    super.exit();
  }
}
