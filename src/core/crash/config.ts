import crashJson from '../../data/crash.json';
import type { WatchdogConfig } from './watchdogs';

export interface CrashConfig {
  ring: { events: number; logs: number };
  watchdog: WatchdogConfig & { sampleSeconds: number };
  context: { restoreSeconds: number };
  text: Record<'title' | 'body' | 'home' | 'copy' | 'copied' | 'contextTitle' | 'contextBody' | 'contextReload', string>;
}

/** The crash handler must never crash: this file is typed by the compiler (resolveJsonModule), and checked in crash.test.ts. */
export const CRASH: CrashConfig = crashJson;
