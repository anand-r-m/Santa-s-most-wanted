/** data/juice.json: slow-mo beats, spotted zoom, landing nudge, UI micro-animation timings. */
import { V } from '../data/validate';
import juiceJson from '../data/juice.json';

export interface JuiceConfig {
  slowMo: { seconds: number; bossSeconds: number; scale: number };
  spotZoom: { amount: number; inSec: number; outSec: number };
  landNudge: number;
  fade: { seconds: number };
  ui: { pressScale: number; counterPopMs: number; cardBounceMs: number; hudSlideMs: number; hudSlideStaggerMs: number };
}

export function parseJuice(raw: unknown): JuiceConfig {
  const v = new V('juice.json');
  const o = v.obj(raw, '$');
  const s = v.obj(o.slowMo, 'slowMo'), z = v.obj(o.spotZoom, 'spotZoom'), u = v.obj(o.ui, 'ui'), f = v.obj(o.fade, 'fade');
  return {
    slowMo: { seconds: v.num(s.seconds, 'slowMo.seconds', 0), bossSeconds: v.num(s.bossSeconds, 'slowMo.bossSeconds', 0), scale: v.num(s.scale, 'slowMo.scale', 0.05, 1) },
    spotZoom: { amount: v.num(z.amount, 'spotZoom.amount', 0, 0.3), inSec: v.num(z.inSec, 'spotZoom.inSec', 0.01), outSec: v.num(z.outSec, 'spotZoom.outSec', 0.01) },
    landNudge: v.num(o.landNudge, 'landNudge', 0, 1),
    fade: { seconds: v.num(f.seconds, 'fade.seconds', 0.05) },
    ui: {
      pressScale: v.num(u.pressScale, 'ui.pressScale', 0.5, 1), counterPopMs: v.num(u.counterPopMs, 'ui.counterPopMs', 50),
      cardBounceMs: v.num(u.cardBounceMs, 'ui.cardBounceMs', 50), hudSlideMs: v.num(u.hudSlideMs, 'ui.hudSlideMs', 50), hudSlideStaggerMs: v.num(u.hudSlideStaggerMs, 'ui.hudSlideStaggerMs', 0),
    },
  };
}

export const JUICE: JuiceConfig = parseJuice(juiceJson);

/** Real-time slow-motion beat: `scale(dt)` returns the factor to apply to game time while it runs. */
export class SlowMo {
  private left = 0;
  private factor = 1;

  start(seconds: number, scale: number): void {
    if (seconds <= 0) return;
    this.left = seconds;
    this.factor = scale;
  }

  get active(): boolean {
    return this.left > 0;
  }

  /** Advance by REAL dt; returns the game-time multiplier for this frame. */
  step(realDt: number): number {
    if (this.left <= 0) return 1;
    this.left -= realDt;
    return this.factor;
  }
}
