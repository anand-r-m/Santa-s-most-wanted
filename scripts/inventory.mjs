// Prints a markdown inventory of GLBs under public/assets/models. Usage: node scripts/inventory.mjs
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/functions';
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets', 'models');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const f = (n) => (Math.round(n * 100) / 100).toString();
for (const cat of readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
  console.log(`\n### models/${cat}\n`);
  for (const file of readdirSync(join(root, cat)).filter((x) => x.endsWith('.glb')).sort()) {
    const doc = await io.read(join(root, cat, file));
    const b = getBounds(doc.getRoot().getDefaultScene());
    const size = [0, 1, 2].map((i) => f(b.max[i] - b.min[i]));
    const mats = doc.getRoot().listMaterials().map((m) => m.getName());
    const anims = doc.getRoot().listAnimations().map((a) => a.getName());
    let line = `- models/${cat}/${file} | size ${size.join(' x ')} m | y-min ${f(b.min[1])} | mats: ${mats.join(', ') || '-'}`;
    if (anims.length) line += ` | anims(${anims.length}): ${anims.join(',')}`;
    if (cat === 'characters' || anims.length) {
      const nodes = doc.getRoot().listNodes().map((n) => n.getName());
      line += ` | nodes: ${nodes.join(',')}`;
    }
    console.log(line);
  }
}
