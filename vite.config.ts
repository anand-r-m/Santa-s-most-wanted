/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';

/** Changes whenever a model file changes: goes into the model URLs, so a browser never mixes new code with old cached art. */
function modelsHash(): string {
  const dir = join(import.meta.dirname, 'public/assets/models'), h = createHash('sha256');
  for (const f of (readdirSync(dir, { recursive: true }) as string[]).filter((n) => n.endsWith('.glb')).sort()) h.update(f).update(readFileSync(join(dir, f)));
  return h.digest('hex').slice(0, 10);
}

export default defineConfig({
  base: '/Santa-s-most-wanted/',
  define: { __MODELS_HASH__: JSON.stringify(modelsHash()) },
  build: { target: 'es2022', assetsDir: 'bundle', chunkSizeWarningLimit: 1500 },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});
