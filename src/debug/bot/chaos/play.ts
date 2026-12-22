/** One frame of plausible play: menus get random choices, the world gets walking, dashing and button mashing. */
import { findPath, nearestFree, smoothPath } from '../../../world/pathfinding';
import { body } from '../game';
import type { Driver } from '../driver';
import type { Plan, Point } from './goals';
import type { Hands } from './hands';
import type { Journal, Rand } from './log';

const MODAL = '.pause-ui:not([hidden]), .arrest-screen, .region-card, .dialogue-layer.on, .riddle-layer.on, .gift-layer.on, .letter-layer.on, .home-modal, .ios-tip-ok, .house-card-ok';

export class Player {
  private next = 0;
  private path: Point[] = [];
  private repath = 0;
  private stick: Point = [0, 0];
  private stickUntil = 0;
  private fightStart = 0;

  constructor(private d: Driver, private r: Rand, private log: Journal, private hands: Hands) {}

  frame(plan: Plan): void {
    const now = performance.now();
    const scene = this.d.g.scenes.current?.id;
    const world = this.d.flowName === 'region' && !this.d.find(MODAL) && (scene === 'exterior' || scene === 'interior' || scene === 'duel');
    if (!world) return this.menu(now);
    if (scene === 'duel') this.fight(now, plan);
    else this.walk(now, plan);
  }

  private menu(now: number): void {
    this.d.stop();
    if (now < this.next) return;
    // Read for a moment, like a person; cinematics and result screens are sometimes left running.
    this.next = now + this.r.range(120, 1100);
    const cinematic = ['intro', 'credits', 'ending'].includes(this.d.g.scenes.current?.id ?? '');
    if (cinematic && this.r.chance(0.6)) return;
    const roll = this.r.next();
    if (roll < 0.12 && !this.d.touch) {
      const code = this.r.pick(['Escape', 'Enter', 'KeyE', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Backspace', 'ArrowDown', 'ArrowUp', 'Space', 'KeyA', 'KeyD']);
      this.log.note(`key ${code}`);
      this.hands.key(code);
    } else if (roll < 0.17) this.hands.tapAnywhere();
    else if (roll < 0.18) this.hands.switchScheme();
    else if (!this.hands.clickSomething()) this.hands.tapAnywhere();
  }

  private pause(): void {
    this.log.note('pause');
    if (this.d.touch) this.hands.act('pause');
    else this.hands.key('Escape');
  }

  /** Random presses, about 4 a second. */
  private buttons(now: number, plan: Plan, arrived: boolean): void {
    if (now < this.next) return;
    this.next = now + this.r.range(80, 420);
    const roll = this.r.next();
    if (roll < (plan.interact ? (arrived ? 0.6 : 0.3) : 0.2)) this.hands.act('interact');
    else if (roll < 0.66) this.hands.act('dash');
    else if (roll < 0.73) this.hands.act('attack', this.r.range(30, 400));
    else if (roll < 0.78) this.hands.act(this.r.pick(['ability1', 'ability2', 'ability3'] as const));
    else if (roll < 0.8 && !this.d.touch) this.hands.act(this.r.pick(['tiptoe', 'peek'] as const), this.r.range(200, 1500));
    else if (roll < 0.815) this.pause();
    else if (roll < 0.82) this.hands.switchScheme();
  }

  private walk(now: number, plan: Plan): void {
    const b = body(this.d.g);
    if (!b) return;
    const t = plan.target();
    const dist = t ? Math.hypot(t[0] - b.player.x, t[1] - b.player.z) : 0;
    const arrived = !!t && dist < 0.6;
    if (now < this.stickUntil) this.d.move(this.stick[0], this.stick[1]);
    else if (this.r.chance(t ? 0.004 : 0.03)) {
      // A burst of free movement (also unsticks a walk that hangs on a corner).
      this.stick = [this.r.range(-1, 1), this.r.range(-1, 1)];
      this.stickUntil = now + this.r.range(200, 1200);
    } else if (t && !arrived && b.grid) {
      if (now >= this.repath) {
        this.repath = now + 800;
        const g = b.grid;
        const from = nearestFree(g, Math.floor(b.player.x), Math.floor(b.player.z)), to = nearestFree(g, Math.floor(t[0]), Math.floor(t[1]));
        this.path = from && to ? smoothPath(g, findPath(g, from, to), 0.3).slice(1) : [];
      }
      while (this.path.length > 1 && Math.hypot(this.path[0]![0] - b.player.x, this.path[0]![1] - b.player.z) < 0.3) this.path.shift();
      const [x, z] = this.path.length > 1 ? this.path[0]! : t;
      this.d.steer(x, z);
    } else this.d.stop();
    this.buttons(now, plan, arrived);
  }

  private fight(now: number, plan: Plan): void {
    const duel = this.d.duel;
    if (!duel || duel.phase !== 'fight') {
      this.fightStart = 0;
      this.d.stop();
      // Impatient players mash through the VS card and the result.
      if (this.r.chance(0.04)) this.hands.act(this.r.pick(['attack', 'interact', 'dash'] as const));
      return;
    }
    this.fightStart ||= now;
    const s = duel.state, p = duel.player;
    if (plan.duel === 'win' && now - this.fightStart > 6000 && s.enemy.hp > 1) this.d.setup.weakenDuelEnemy(1);
    if (plan.duel === 'escape' && s.escapeReady && this.r.chance(0.05)) {
      const b = this.d.find('.duel-escape');
      this.log.note('escape');
      if (this.d.touch && b) this.hands.click(b);
      else this.hands.act('interact');
    }
    const far = Math.hypot(s.ai.x - p.x, s.ai.z - p.z) > 1.2;
    if (now < this.stickUntil) this.d.move(this.stick[0], this.stick[1]);
    else if (this.r.chance(0.03)) {
      this.stick = [this.r.range(-1, 1), this.r.range(-1, 1)];
      this.stickUntil = now + this.r.range(200, 900);
    } else if (far && plan.duel !== 'lose') this.d.steer(s.ai.x, s.ai.z);
    else this.d.stop();
    if (now < this.next) return;
    this.next = now + this.r.range(90, 320);
    const roll = this.r.next();
    if (s.spirit.full && this.r.chance(0.3)) this.hands.act('super');
    else if (roll < (plan.duel === 'lose' ? 0.1 : 0.65)) this.hands.act('attack');
    else if (roll < 0.75) this.hands.act('dash');
    else if (roll < 0.86) this.hands.act(this.r.pick(['ability1', 'ability2', 'ability3'] as const));
    else if (roll < 0.87) this.pause();
    else if (roll < 0.875) this.hands.switchScheme();
  }
}
