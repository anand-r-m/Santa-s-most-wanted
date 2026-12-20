// Usage: node tools/inspect-bones.mjs public/assets/models/characters/roles/role_santa.glb
// Prints bone world positions (bind pose) and the bbox of vertices dominated by each bone, in model units.
import { NodeIO } from '@gltf-transform/core';
const io = new NodeIO();
const doc = await io.read(process.argv[2]);
const root = doc.getRoot();
const fmt = (v) => v.map((n) => n.toFixed(3)).join(', ');
const world = (n) => n.getWorldTranslation();
for (const n of root.listNodes()) if (!n.getMesh()) console.log('node', n.getName().padEnd(12), 'world', fmt(world(n)));
const skin = root.listSkins()[0];
const joints = skin.listJoints();
for (const node of root.listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION'), ji = prim.getAttribute('JOINTS_0'), w = prim.getAttribute('WEIGHTS_0');
    const per = new Map();
    const all = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] };
    const p = [0, 0, 0], j = [0, 0, 0, 0], ww = [0, 0, 0, 0];
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, p);
      let best = 0;
      if (ji) { ji.getElement(i, j); w.getElement(i, ww); for (let k = 1; k < 4; k++) if (ww[k] > ww[best]) best = k; }
      const name = ji ? joints[j[best]].getName() : '-';
      const b = per.get(name) ?? { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] };
      for (let a = 0; a < 3; a++) { b.min[a] = Math.min(b.min[a], p[a]); b.max[a] = Math.max(b.max[a], p[a]); all.min[a] = Math.min(all.min[a], p[a]); all.max[a] = Math.max(all.max[a], p[a]); }
      per.set(name, b);
    }
    console.log('mesh', node.getName(), 'bbox', fmt(all.min), '→', fmt(all.max));
    for (const [k, b] of per) console.log('   ', k.padEnd(10), fmt(b.min), '→', fmt(b.max));
  }
}
