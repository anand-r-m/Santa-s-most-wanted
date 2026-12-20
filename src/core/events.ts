/** Typed event bus. Entities and systems talk through this, never by importing each other. */

export type SceneId =
  | 'title' | 'intro' | 'worldmap' | 'exterior' | 'interior' | 'boss' | 'summary' | 'ending' | 'gallery';

export interface SettingsPatch {
  musicVolume?: number;
  sfxVolume?: number;
  outline?: boolean;
}

export interface GameEvents {
  'scene:change': { to: SceneId; params?: Record<string, unknown> };
  'settings:changed': SettingsPatch;
  'player:moved': { x: number; z: number };
  'player:dashed': { x: number; z: number };
  'player:damaged': { amount: number; hp: number; source: string };
  'player:spotted': { enemyId: string; enemyType: string };
  'player:arrested': { enemyType: string };
  'wanted:changed': { level: number; prev: number };
  'noise:emitted': { x: number; z: number; radius: number; source: string };
  'interact:prompt': { label: string; key: string } | null;
  'delivery:done': { houseId: string; giftsLeft: number };
  'dawn:tick': { secondsLeft: number };
  'dawn:reached': Record<string, never>;
  'input:attack': Record<string, never>;
  'input:ability': { slot: 1 | 2 | 3 };
  'input:interact': Record<string, never>;
  'ability:used': { id: string; cooldown: number };
  'audio:play': { id: string; at?: { x: number; z: number } };
}

export type EventKey = keyof GameEvents;
export type Handler<K extends EventKey> = (payload: GameEvents[K]) => void;

export class EventBus {
  private handlers = new Map<EventKey, Set<Handler<never>>>();

  /** Subscribe; returns an unsubscribe function. */
  on<K extends EventKey>(key: K, fn: Handler<K>): () => void {
    let set = this.handlers.get(key);
    if (!set) {
      set = new Set();
      this.handlers.set(key, set);
    }
    set.add(fn as Handler<never>);
    return () => this.off(key, fn);
  }

  once<K extends EventKey>(key: K, fn: Handler<K>): () => void {
    const off = this.on(key, (p) => {
      off();
      fn(p);
    });
    return off;
  }

  off<K extends EventKey>(key: K, fn: Handler<K>): void {
    this.handlers.get(key)?.delete(fn as Handler<never>);
  }

  emit<K extends EventKey>(key: K, payload: GameEvents[K]): void {
    const set = this.handlers.get(key);
    if (!set) return;
    for (const fn of [...set]) (fn as Handler<K>)(payload);
  }

  /** Remove every handler (or every handler of one key). Called on scene change. */
  clear(key?: EventKey): void {
    if (key) this.handlers.delete(key);
    else this.handlers.clear();
  }

  count(key: EventKey): number {
    return this.handlers.get(key)?.size ?? 0;
  }
}
