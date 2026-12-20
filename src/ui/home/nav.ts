/** Keyboard navigation for menus: arrows / WASD move focus between items, Enter / Space press the focused one (native on buttons). */
export function bindNav(container: () => HTMLElement | null, cols = 1): () => void {
  const items = (): HTMLElement[] => [...(container()?.querySelectorAll<HTMLElement>('[data-nav]:not([disabled])') ?? [])];
  const onKey = (e: KeyboardEvent) => {
    const list = items();
    if (!list.length) return;
    const dir: Record<string, [number, number]> = {
      ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
    };
    const d = dir[e.code];
    if (!d) return;
    // A range slider keeps left / right for itself.
    const cur = document.activeElement as HTMLElement | null;
    if (cur instanceof HTMLInputElement && cur.type === 'range' && d[0] !== 0) return;
    e.preventDefault();
    const i = Math.max(0, list.indexOf(cur as HTMLElement));
    const next = cols > 1 && d[0] !== 0 ? i + d[0] : i + d[1] * (d[1] !== 0 ? cols : 1);
    list[(next + list.length) % list.length]!.focus({ preventScroll: true });
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}

/** Hovering an item focuses it, so mouse and keyboard share one "selected" look. */
export function hoverFocus(el: HTMLElement): void {
  el.setAttribute('data-nav', '');
  el.addEventListener('pointerenter', () => el.focus({ preventScroll: true }));
}
