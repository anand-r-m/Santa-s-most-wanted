/** ?debug=1 overlay: fps + named info lines + buttons. DOM only. Other milestones add panels. */

export type InfoFn = () => string;

export class DebugOverlay {
  readonly el: HTMLDivElement;
  private infoEl: HTMLPreElement;
  private btnEl: HTMLDivElement;
  private lines = new Map<string, InfoFn>();
  private frames = 0;
  private acc = 0;
  private fps = 0;
  private worst = 0;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'debug-overlay';
    this.infoEl = document.createElement('pre');
    this.btnEl = document.createElement('div');
    this.btnEl.className = 'debug-buttons';
    this.el.append(this.infoEl, this.btnEl);
    parent.appendChild(this.el);
  }

  /** Add or replace an info line. Returns a remover (call it on scene exit). */
  info(name: string, fn: InfoFn): () => void {
    this.lines.set(name, fn);
    return () => this.lines.delete(name);
  }

  button(label: string, onClick: () => void): () => void {
    const b = document.createElement('button');
    b.textContent = label;
    b.addEventListener('click', onClick);
    this.btnEl.appendChild(b);
    return () => b.remove();
  }

  /** Range slider 0..1 with a label. onInput gets the value. */
  slider(label: string, onInput: (v: number) => void): () => void {
    const wrap = document.createElement('label');
    wrap.className = 'debug-slider';
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '1';
    input.step = '0.01';
    input.value = '0';
    const val = document.createElement('span');
    val.textContent = '0.00';
    input.addEventListener('input', () => {
      val.textContent = Number(input.value).toFixed(2);
      onInput(Number(input.value));
    });
    wrap.append(`${label} `, input, ' ', val);
    this.btnEl.appendChild(wrap);
    return () => wrap.remove();
  }

  frame(dt: number): void {
    this.frames++;
    this.acc += dt;
    this.worst = Math.max(this.worst, dt);
    if (this.acc < 0.25) return;
    this.fps = this.frames / this.acc;
    const worstMs = (this.worst * 1000).toFixed(1);
    this.frames = 0;
    this.acc = 0;
    this.worst = 0;
    let out = `FPS ${this.fps.toFixed(0)}  worst ${worstMs}ms`;
    for (const [k, fn] of this.lines) {
      try {
        out += `\n${k}: ${fn()}`;
      } catch {
        out += `\n${k}: (error)`;
      }
    }
    this.infoEl.textContent = out;
  }
}
