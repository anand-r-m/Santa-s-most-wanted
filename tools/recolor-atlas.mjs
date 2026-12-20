#!/usr/bin/env node
/**
 * tools/recolor-atlas.mjs — one recoloured copy of the shared Kenney character atlas per game role.
 *
 *   node tools/recolor-atlas.mjs            # all roles in tools/recolor-roles.json
 *   node tools/recolor-atlas.mjs santa elf  # only these roles
 *
 * Reads  public/assets/models/characters/character_<src>.glb  (embedded 512x512 palette atlas).
 * Writes public/assets/models/characters/roles/role_<id>.glb  (own atlas + remapped UVs).
 *
 * The atlas is 8 strip-columns (64 px) x 3 bands (128 px, y 128..511); the right half of each strip is a
 * light-to-dark gradient. Kenney reuses the same strip for unrelated parts (eyes vs trousers), so recolouring
 * strips alone cannot work. Instead every non-skin, non-eye UV cell is classified by where it sits on the body
 * (boots / legs / torso / collar / hair / hat) and re-pointed at a dedicated, unused strip which we paint with
 * the role's STYLE.md palette colour (gradient shading kept). Skin and eyes keep the original strips.
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHAR_DIR = join(ROOT, 'public/assets/models/characters');
const OUT_DIR = join(CHAR_DIR, 'roles');
const SIZE = 512, STRIP = 64, BAND = 128, BAND0 = 128;

// slot -> [column, band] of the (otherwise unused) destination strip
const SLOT_STRIP = { top: [5, 1], bottom: [6, 1], boots: [5, 2], hair: [6, 2], hat: [7, 1], trim: [4, 0] };
const SKIN = [2, 1];
const EYE_STRIPS = new Set(['3,2', '7,2']);

function loadPalette() {
  const src = readFileSync(join(ROOT, 'src/render/procedural/palette.ts'), 'utf8');
  const pal = {};
  for (const m of src.matchAll(/(\w+):\s*0x([0-9a-fA-F]{6})/g)) pal[m[1]] = parseInt(m[2], 16);
  return pal;
}
const rgb = (n) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

const stripOf = (px, py) => [Math.floor(px / STRIP), Math.floor((py - BAND0) / BAND)];

/** Paint strip (col, band): flat half = colour, gradient half = colour * ramp (ramp max = 1). */
function paint(data, col, band, color, ramp) {
  const x0 = col * STRIP, y0 = BAND0 + band * BAND;
  for (let j = 0; j < BAND; j++) {
    for (let i = 0; i < STRIP; i++) {
      const f = i < STRIP / 2 ? 1 : ramp[j];
      const o = ((y0 + j) * SIZE + x0 + i) * 4;
      for (let k = 0; k < 3; k++) data[o + k] = Math.min(255, Math.round(color[k] * f));
      data[o + 3] = 255;
    }
  }
}

/** Luminance ramp of a strip's gradient half, normalised so its brightest row = 1. */
function rampOf(data, col, band) {
  const x = col * STRIP + 48, y0 = BAND0 + band * BAND;
  const L = [];
  for (let j = 0; j < BAND; j++) {
    const o = ((y0 + j) * SIZE + x) * 4;
    L.push(lum(data[o], data[o + 1], data[o + 2]));
  }
  const max = Math.max(...L, 1);
  return L.map((v) => Math.max(0.55, v / max));
}

function classify(cell, isHead, def) {
  const s = cell.strip.join(',');
  if (s === SKIN.join(',')) return null;
  if (isHead) {
    if (EYE_STRIPS.has(s) && cell.stripHeadCount <= 80) {
      // def.fringeY: dark fringe/visor cells above this height become 'hair' (e.g. white fur band) instead of staying black
      return def.fringeY !== undefined && cell.meanY >= def.fringeY ? 'hair' : null;
    }
    return cell.meanY >= 0.6 ? 'hat' : 'hair';
  }
  if (cell.maxY <= 0.105) return 'boots';
  if (cell.meanY >= 0.335) return 'trim';
  if (cell.meanY < 0.19) return 'bottom';
  return 'top';
}

async function build(id, def, pal) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(join(CHAR_DIR, `character_${def.src}.glb`));
  const root = doc.getRoot();
  const tex = root.listTextures()[0];
  const { data, info } = await sharp(Buffer.from(tex.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== SIZE || info.height !== SIZE) throw new Error(`${id}: unexpected atlas size ${info.width}x${info.height}`);

  // 1. gather cells per mesh
  const prims = [];
  const headStrip = new Map();
  for (const mesh of root.listMeshes()) {
    const isHead = mesh.getName().startsWith('head');
    const cells = new Map();
    for (const prim of mesh.listPrimitives()) {
      const uv = prim.getAttribute('TEXCOORD_0'), pos = prim.getAttribute('POSITION');
      const verts = [];
      for (let i = 0; i < uv.getCount(); i++) {
        const u = uv.getElement(i, [0, 0]), p = pos.getElement(i, [0, 0, 0]);
        const px = u[0] * SIZE, py = u[1] * SIZE;
        const key = `${Math.floor(px)},${Math.floor(py)}`;
        let c = cells.get(key);
        if (!c) cells.set(key, (c = { strip: stripOf(px, py), n: 0, sumY: 0, sumX: 0, maxY: -9 }));
        c.n++; c.sumY += p[1]; c.sumX += Math.abs(p[0]); c.maxY = Math.max(c.maxY, p[1]);
        verts.push([key, u]);
        if (isHead) { const s = c.strip.join(','); headStrip.set(s, (headStrip.get(s) ?? 0) + 1); }
      }
      prims.push({ uv, verts, isHead, cells });
    }
  }

  // 2. remap UVs of classified cells onto the slot strips
  const used = new Set();
  for (const { uv, verts, isHead, cells } of prims) {
    const slotOf = new Map();
    for (const [key, c] of cells) {
      c.meanY = c.sumY / c.n; c.stripHeadCount = headStrip.get(c.strip.join(',')) ?? 0;
      slotOf.set(key, classify(c, isHead, def));
    }
    verts.forEach(([key, u], i) => {
      const slot = slotOf.get(key);
      if (!slot) return;
      const c = cells.get(key), [dc, db] = SLOT_STRIP[slot];
      uv.setElement(i, [u[0] + ((dc - c.strip[0]) * STRIP) / SIZE, u[1] + ((db - c.strip[1]) * BAND) / SIZE]);
      used.add(slot);
    });
  }

  // 3. paint the slot strips (+ optional skin)
  const slotRamp = rampOf(data, 0, 0);
  for (const [slot, [c, b]] of Object.entries(SLOT_STRIP)) {
    const name = def[slot];
    if (!(name in pal)) throw new Error(`${id}: ${slot} colour "${name}" not in palette.ts`);
    paint(data, c, b, rgb(pal[name]), slotRamp);
  }
  if (def.skin) {
    if (!(def.skin in pal)) throw new Error(`${id}: skin colour "${def.skin}" not in palette.ts`);
    paint(data, SKIN[0], SKIN[1], rgb(pal[def.skin]), rampOf(data, SKIN[0], SKIN[1]));
  }
  const png = await sharp(data, { raw: { width: SIZE, height: SIZE, channels: 4 } }).png({ compressionLevel: 9 }).toBuffer();
  tex.setImage(new Uint8Array(png)).setMimeType('image/png');

  mkdirSync(OUT_DIR, { recursive: true });
  const out = join(OUT_DIR, `role_${id}.glb`);
  await io.write(out, doc);
  return { out, slots: [...used].sort().join(',') };
}

const cfg = JSON.parse(readFileSync(join(ROOT, 'tools/recolor-roles.json'), 'utf8')).roles;
const pal = loadPalette();
const want = process.argv.slice(2);
for (const [id, def] of Object.entries(cfg)) {
  if (want.length && !want.includes(id)) continue;
  const r = await build(id, def, pal);
  console.log(`${id.padEnd(13)} ← character_${def.src}.glb  slots: ${r.slots}  → ${r.out.replace(ROOT + '/', '')}`);
}
