/** Pure gallery layout: sections stacked along +z, items packed left→right in rows of maxRowWidth. */

export interface LayoutItem {
  id: string;
  section: string;
  /** footprint width (x) and depth (z) in metres */
  w: number;
  d: number;
}

export interface Placed {
  id: string;
  x: number;
  z: number;
}

export interface SectionHeader {
  section: string;
  x: number;
  z: number;
}

export const SECTION_ORDER = ['character', 'enemy', 'boss', 'house', 'building', 'prop', 'interior', 'furniture', 'nature', 'city', 'road', 'accessory', 'vfx'];

export function sectionOf(tags: string[]): string {
  for (const s of SECTION_ORDER) if (tags.includes(s)) return s;
  return tags[0] ?? 'misc';
}

export function layoutGallery(items: LayoutItem[], maxRowWidth = 30, gap = 1.2, sectionGap = 3): { placed: Placed[]; headers: SectionHeader[]; depth: number } {
  const order = (s: string) => {
    const i = SECTION_ORDER.indexOf(s);
    return i < 0 ? SECTION_ORDER.length : i;
  };
  const sections = [...new Set(items.map((i) => i.section))].sort((a, b) => order(a) - order(b) || a.localeCompare(b));
  const placed: Placed[] = [];
  const headers: SectionHeader[] = [];
  let z = 0;
  for (const s of sections) {
    headers.push({ section: s, x: 0, z });
    z += 1.5;
    let x = 0;
    let rowDepth = 0;
    for (const it of items.filter((i) => i.section === s)) {
      const w = Math.max(1, it.w);
      const d = Math.max(1, it.d);
      if (x > 0 && x + w > maxRowWidth) {
        x = 0;
        z += rowDepth + gap;
        rowDepth = 0;
      }
      placed.push({ id: it.id, x: x + w / 2, z: z + d / 2 });
      x += w + gap;
      rowDepth = Math.max(rowDepth, d);
    }
    z += rowDepth + sectionGap;
  }
  return { placed, headers, depth: z };
}
