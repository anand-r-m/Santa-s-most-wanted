/**
 * The exterior side of the chimney riddle locks: owns the RiddleLock + its panel, the camera close-up on the
 * chimney (dolly in 2.2× over 0.4 s), the padlock visual (shakes on a wrong answer, pops open with sparkles on
 * a right one) and the debug buttons. While `active` the scene freezes the world; only the dawn clock runs.
 */
import * as THREE from 'three';
import type { GameContext } from '../Scene';
import type { BuiltLevel } from '../../world/levelBuilder';
import type { Level } from '../../world/levelLoader';
import type { CameraRig } from '../../render/cameraRig';
import type { Player } from '../../entities/player';
import { RIDDLE_FILE, RIDDLES, RiddleDeck } from '../../systems/riddles';
import { RiddleLock } from '../../systems/riddleLock';
import { RiddlePanel } from '../../ui/riddle';
import { answerHints, setAnswerHints } from '../../ui/modalKeys';
import { Sparkles } from '../../render/particles/sparkles';
import { seededRng } from '../../core/rng';

/** Houses with a riddle lock (target houses whose `lock` is "riddle"). */
export function riddleHouseIds(level: Level): string[] {
  return level.houses.filter((h) => h.target && h.lock === 'riddle').map((h) => h.id);
}

const ease = (u: number) => u * u * (3 - 2 * u);

export class RiddleLink {
  readonly lock: RiddleLock;
  private panel: RiddlePanel;
  private sparkles: Sparkles;
  private u = 0;
  private focus = { x: 0, y: 0, z: 0 };
  private shake = new Map<string, number>();
  private cleanups: (() => void)[] = [];
  private debugIndex = 0;

  constructor(private ctx: GameContext, level: Level, private built: BuiltLevel, scene: THREE.Scene, private player: Player, total: number) {
    const cfg = { ...RIDDLE_FILE.config, seconds: ctx.progress.mods.get('riddle.seconds', RIDDLE_FILE.config.seconds) };
    this.lock = new RiddleLock(ctx.bus, cfg, new RiddleDeck(RIDDLES, seededRng(`${level.id}:riddles`)), seededRng(`${level.id}:answers`), total, (id) => this.chimney(id));
    this.panel = new RiddlePanel(ctx.ui, ctx.bus, ctx.input, this.lock, cfg, RIDDLE_FILE.text);
    this.sparkles = new Sparkles('#F2C94C', 0.16, 0.9);
    scene.add(this.sparkles.mesh);
    const bus = ctx.bus;
    this.cleanups.push(
      bus.on('lock:open', ({ houseId }) => this.aim(houseId)),
      bus.on('lock:wrong', ({ houseId }) => this.shake.set(houseId, 0.4)),
      bus.on('lock:solved', ({ houseId }) => this.pop(houseId)),
      bus.on('region:failed', () => this.lock.cancel()),
      bus.on('region:complete', () => this.lock.cancel()),
    );
    if (ctx.debug) this.mountDebug(level);
  }

  get active(): boolean {
    return this.lock.active;
  }

  /** Chimney mouth in world space (falls back to the house, then Santa). */
  private chimney(houseId: string): { x: number; y: number; z: number } {
    const h = this.built.houses.get(houseId);
    const c = h?.chimney?.position ?? h?.root.position;
    return c ? { x: c.x, y: (h?.chimney ? c.y + 0.9 : h!.top), z: c.z } : { x: this.player.x, y: 0, z: this.player.z };
  }

  private aim(houseId: string): void {
    this.focus = this.chimney(houseId);
  }

  private padlock(houseId: string): THREE.Object3D | undefined {
    return this.built.houses.get(houseId)?.chimney?.getObjectByName('lock');
  }

  private pop(houseId: string): void {
    const p = this.padlock(houseId);
    const at = this.chimney(houseId);
    if (p) p.visible = false;
    this.sparkles.burst(at.x, at.y, at.z + 0.4, 28);
  }

  /** Camera close-up: eased zoom + a focus that looks up at the chimney (left of the panel on the right). */
  applyCamera(rig: CameraRig, dt: number): void {
    const cu = RIDDLE_FILE.config.closeup;
    this.u = Math.min(1, Math.max(0, this.u + (this.active ? dt : -dt) / cu.seconds));
    const k = ease(this.u);
    rig.camera.zoom = 1 + (cu.zoom - 1) * k;
    rig.camera.updateProjectionMatrix();
    if (this.active) {
      const f = this.focus;
      const side = 1.4 / cu.zoom;
      rig.follow(f.x + rig.right.x * side, f.z + rig.right.z * side, f.y * cu.lift);
    }
  }

  update(dt: number): void {
    this.lock.update(dt);
    this.panel.update();
    this.sparkles.update(dt);
    for (const [id, t] of this.shake) {
      const p = this.padlock(id);
      const left = t - dt;
      if (p) p.rotation.z = left > 0 ? Math.sin(left * 60) * 0.5 * (left / 0.4) : 0;
      if (left > 0) this.shake.set(id, left);
      else this.shake.delete(id);
    }
  }

  private mountDebug(level: Level): void {
    const d = this.ctx.debug!;
    const ids = riddleHouseIds(level);
    this.cleanups.push(
      d.info('riddle', () => (this.lock.view ? `${this.lock.view.riddle.id} · ${this.lock.timeLeft.toFixed(1)} s · answer ${'ABCD'[this.lock.view.answers.findIndex((a) => a.correct)]}` : `locks: ${ids.join(', ') || '-'} · solved ${this.lock.solved}`)),
      d.button('riddle ▸', () => {
        if (this.active) this.lock.cancel();
        const r = RIDDLES[this.debugIndex++ % RIDDLES.length]!;
        this.aim(ids[0] ?? 'debug');
        this.lock.open(ids[0] ?? 'debug', r.id);
      }),
      d.button('answers on/off', () => setAnswerHints(!answerHints.on)),
    );
  }

  dispose(): void {
    for (const c of this.cleanups) c();
    this.cleanups = [];
    this.panel.dispose();
    this.lock.dispose();
    this.sparkles.mesh.removeFromParent();
    this.sparkles.dispose();
  }
}
