/** One consistent "reveal" for every full scene change: a night-blue veil that fades away. Outlives ui.clear() (lives on <body>). */
let veil: HTMLDivElement | null = null;

export function revealScene(seconds: number): void {
  if (typeof document === 'undefined') return;
  if (!veil || !veil.isConnected) {
    veil = document.createElement('div');
    veil.style.cssText = 'position:fixed;inset:0;background:#0B1020;pointer-events:none;z-index:950;opacity:0;';
    document.body.appendChild(veil);
  }
  const el = veil;
  el.style.transition = 'none';
  el.style.opacity = '1';
  void el.offsetWidth; // commit the opaque frame, then fade
  el.style.transition = `opacity ${seconds}s ease-out`;
  el.style.opacity = '0';
}
