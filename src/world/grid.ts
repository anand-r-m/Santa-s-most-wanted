/**
 * Tile grid. Tile (x, z) covers world [x, x+1) × [z, z+1); its centre is (x + 0.5, z + 0.5).
 * 1 tile = 1 m. y is up. Pure logic: no Three.js.
 */
export class Grid {
  readonly solid: Uint8Array;
  /** Blocks line of sight (houses, trees). Fences and lamps are solid but see-through. */
  readonly opaque: Uint8Array;
  readonly floor: string[];

  constructor(readonly w: number, readonly h: number) {
    this.solid = new Uint8Array(w * h);
    this.opaque = new Uint8Array(w * h);
    this.floor = new Array<string>(w * h).fill('');
  }

  inBounds(x: number, z: number): boolean {
    return x >= 0 && z >= 0 && x < this.w && z < this.h;
  }

  idx(x: number, z: number): number {
    return z * this.w + x;
  }

  /** Out-of-bounds counts as solid (the world has walls). */
  isSolid(x: number, z: number): boolean {
    if (!this.inBounds(x, z)) return true;
    return this.solid[this.idx(x, z)] === 1;
  }

  setSolid(x: number, z: number, v = true): void {
    if (this.inBounds(x, z)) this.solid[this.idx(x, z)] = v ? 1 : 0;
  }

  /** Out-of-bounds blocks sight too. */
  isOpaque(x: number, z: number): boolean {
    if (!this.inBounds(x, z)) return true;
    return this.opaque[this.idx(x, z)] === 1;
  }

  setOpaque(x: number, z: number, v = true): void {
    if (this.inBounds(x, z)) this.opaque[this.idx(x, z)] = v ? 1 : 0;
  }

  floorAt(x: number, z: number): string {
    return this.inBounds(x, z) ? this.floor[this.idx(x, z)]! : '';
  }

  setFloor(x: number, z: number, f: string): void {
    if (this.inBounds(x, z)) this.floor[this.idx(x, z)] = f;
  }

  /** Mark a rectangle (tile coords, inclusive start, size w×d) solid. */
  fillSolid(x: number, z: number, w: number, d: number, v = true): void {
    for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) this.setSolid(x + dx, z + dz, v);
  }

  fillOpaque(x: number, z: number, w: number, d: number, v = true): void {
    for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) this.setOpaque(x + dx, z + dz, v);
  }

  /** World position → tile coords. */
  static toTile(wx: number, wz: number): [number, number] {
    return [Math.floor(wx), Math.floor(wz)];
  }

  static center(x: number, z: number): [number, number] {
    return [x + 0.5, z + 0.5];
  }

  /** Is the world point inside a solid tile? */
  solidAtWorld(wx: number, wz: number): boolean {
    const [x, z] = Grid.toTile(wx, wz);
    return this.isSolid(x, z);
  }

  countSolid(): number {
    let n = 0;
    for (const s of this.solid) n += s;
    return n;
  }
}
