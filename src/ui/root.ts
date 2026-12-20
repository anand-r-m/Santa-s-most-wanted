/** DOM overlay root. Scenes mount screens/HUD here; `clear()` on scene exit. */
export class UIRoot {
  readonly el: HTMLElement;

  constructor(el: HTMLElement) {
    this.el = el;
  }

  /** Create a child layer. Returns the element; remove it with `.remove()`. */
  layer(className: string): HTMLDivElement {
    const d = document.createElement('div');
    d.className = `ui-layer ${className}`;
    this.el.appendChild(d);
    return d;
  }

  clear(): void {
    this.el.replaceChildren();
  }
}

/** Tiny DOM helper: h('div', {class: 'x'}, 'text', child) */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else el.setAttribute(k, v);
  }
  el.append(...children);
  return el;
}
