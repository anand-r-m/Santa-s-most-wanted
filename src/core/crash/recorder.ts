/**
 * Crash recorder: the last ~30 bus events plus the flow / scene state at the moment something failed, kept in a small localStorage
 * ring so a crash on a phone can still be copied out later. No DOM here (ui/crashScreen.ts shows it).
 */
import type { StorageLike } from '../save';

export type FailureKind = 'error' | 'watchdog' | 'context';

export interface Failure {
  kind: FailureKind;
  code: string;
  message: string;
  stack?: string;
  flow: string;
  scenes: string[];
  events: string[];
  at: string;
}

export interface CrashState {
  flow: string;
  scenes: string[];
}

export const CRASH_KEY = 'smw.crash';
/** Fired many times a second: useless in a crash log. */
const NOISY = new Set(['player:moved', 'noise:emitted', 'dawn:tick', 'audio:play', 'player:health']);

export class CrashRecorder {
  readonly failures: Failure[] = [];
  private events: string[] = [];
  private seen = new Set<string>();

  constructor(private state: () => CrashState, private max: { events: number; logs: number }, private storage: StorageLike | null, private now: () => number = Date.now) {}

  /** Bus tap: remember what happened, short. */
  event(key: string, payload: unknown): void {
    if (NOISY.has(key)) return;
    let p: string;
    try {
      p = JSON.stringify(payload, (k, v: unknown) => (k === 'params' || k === 'info' || k === 'result' ? '…' : v)) ?? '';
    } catch {
      p = '?';
    }
    this.events.push(`${new Date(this.now()).toISOString().slice(14, 23)} ${key} ${p.slice(0, 140)}`);
    if (this.events.length > this.max.events) this.events.shift();
  }

  /** Records a failure. The same code + message is only kept once (a broken frame repeats 60× a second). Returns null for a repeat. */
  report(kind: FailureKind, code: string, err: unknown): Failure | null {
    const message = err instanceof Error ? err.message : String(err);
    const id = `${code}|${message}`;
    if (this.seen.has(id)) return null;
    this.seen.add(id);
    let s: CrashState = { flow: '?', scenes: [] };
    try {
      s = this.state();
    } catch { /* the state itself may be what broke */ }
    const f: Failure = { kind, code, message, stack: err instanceof Error ? err.stack : undefined, flow: s.flow, scenes: s.scenes, events: [...this.events], at: new Date(this.now()).toISOString() };
    this.failures.push(f);
    this.persist(f);
    return f;
  }

  private persist(f: Failure): void {
    try {
      const old: unknown = JSON.parse(this.storage?.getItem(CRASH_KEY) ?? '[]');
      const list = (Array.isArray(old) ? old : []).concat(f).slice(-this.max.logs);
      this.storage?.setItem(CRASH_KEY, JSON.stringify(list));
    } catch { /* storage full or blocked */ }
  }

  clear(): void {
    this.failures.length = 0;
    this.seen.clear();
  }

  /** Text for "Copy crash log". */
  log(): string {
    return JSON.stringify(this.failures, null, 1);
  }
}
