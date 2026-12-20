export type InputKind = 'keyboard' | 'touch';

/** Tracks which control scheme the player is using right now. Starts from the device, flips on first real input. */
export class InputMode {
  private fns = new Set<(k: InputKind) => void>();
  constructor(public kind: InputKind) {}

  set(k: InputKind): void {
    if (k === this.kind) return;
    this.kind = k;
    for (const f of this.fns) f(k);
  }

  onChange(f: (k: InputKind) => void): () => void {
    this.fns.add(f);
    return () => this.fns.delete(f);
  }

  /** Listen for the first touch / key press and switch. Returns a remover. */
  attach(target: Window = window): () => void {
    const touch = (e: PointerEvent) => e.pointerType === 'touch' && this.set('touch');
    const key = () => this.set('keyboard');
    target.addEventListener('pointerdown', touch, true);
    target.addEventListener('keydown', key, true);
    return () => {
      target.removeEventListener('pointerdown', touch, true);
      target.removeEventListener('keydown', key, true);
    };
  }
}
