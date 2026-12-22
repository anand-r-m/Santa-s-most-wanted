/** A frozen snapshot of the game (`vite build --mode bot` into a temp dir) served by `vite preview` on a free port. Shared by the bot runners. */
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, preview } from 'vite';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

const freePort = () => new Promise((resolve, reject) => {
  const s = createServer();
  s.on('error', reject);
  s.listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => resolve(port));
  });
});

export async function serveSnapshot() {
  const outDir = mkdtempSync(join(tmpdir(), 'smw-build-'));
  const common = { root: ROOT, mode: 'bot', logLevel: 'warn', build: { outDir, emptyOutDir: true } };
  await build(common);
  const server = await preview({ ...common, preview: { port: await freePort(), strictPort: true, host: '127.0.0.1' } });
  return {
    url: server.resolvedUrls.local[0],
    async close() {
      await new Promise((r) => server.httpServer.close(r));
      server.httpServer.closeAllConnections?.();
      rmSync(outDir, { recursive: true, force: true });
    },
  };
}
