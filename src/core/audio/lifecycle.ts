/**
 * Browser lifecycle for sound: user gestures (first unlock and any later retry), tab hidden / shown, page restore and
 * AudioContext state changes (iOS 'interrupted' after a call, screen lock or app switch).
 */
export interface LifecycleHooks {
  /** Inside a user gesture: the only place iOS lets sound start. */
  gesture: () => void;
  hidden: (h: boolean) => void;
  /** Something may have stopped the sound: try to bring it back. */
  recover: () => void;
}

// `pointerdown` is not a user activation for touch on iOS, so the *up* events are listened to as well. Never removed
// before dispose: a later interruption may need another gesture.
const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;

export function bindLifecycle(ctx: AudioContext | null, h: LifecycleHooks): () => void {
  const offs: (() => void)[] = [];
  const on = (t: EventTarget | undefined, type: string, fn: () => void, capture = false) => {
    if (!t?.addEventListener) return;
    t.addEventListener(type, fn, { capture });
    offs.push(() => t.removeEventListener(type, fn, { capture }));
  };
  const win = typeof window === 'undefined' ? undefined : window;
  const doc = typeof document === 'undefined' ? undefined : document;
  const visibility = () => {
    const hidden = doc?.visibilityState === 'hidden';
    h.hidden(hidden);
    if (!hidden) h.recover();
  };
  for (const e of GESTURES) on(win, e, h.gesture, true);
  on(doc, 'visibilitychange', visibility);
  on(win, 'pageshow', visibility);
  on(ctx ?? undefined, 'statechange', h.recover);
  if (doc?.visibilityState === 'hidden') h.hidden(true);
  return () => { for (const o of offs) o(); };
}
