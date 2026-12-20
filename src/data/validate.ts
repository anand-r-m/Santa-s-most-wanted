/** Tiny hand-written validators for JSON data. Throw DataError with a readable path. */

export class DataError extends Error {
  constructor(file: string, path: string, msg: string) {
    super(`[data] ${file}: ${path} ${msg}`);
    this.name = 'DataError';
  }
}

export type Json = unknown;

export class V {
  constructor(readonly file: string) {}

  fail(path: string, msg: string): never {
    throw new DataError(this.file, path, msg);
  }

  obj(v: Json, path: string): Record<string, Json> {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) this.fail(path, 'must be an object');
    return v as Record<string, Json>;
  }

  arr(v: Json, path: string): Json[] {
    if (!Array.isArray(v)) this.fail(path, 'must be an array');
    return v;
  }

  num(v: Json, path: string, min = -Infinity, max = Infinity): number {
    if (typeof v !== 'number' || !Number.isFinite(v)) this.fail(path, 'must be a number');
    if (v < min || v > max) this.fail(path, `must be in [${min}, ${max}], got ${v}`);
    return v;
  }

  str(v: Json, path: string): string {
    if (typeof v !== 'string') this.fail(path, 'must be a string');
    return v;
  }

  bool(v: Json, path: string): boolean {
    if (typeof v !== 'boolean') this.fail(path, 'must be a boolean');
    return v;
  }

  color(v: Json, path: string): string {
    const s = this.str(v, path);
    if (!/^#[0-9a-fA-F]{6}$/.test(s)) this.fail(path, `must be a #rrggbb colour, got "${s}"`);
    return s;
  }

  vec2(v: Json, path: string): [number, number] {
    const a = this.arr(v, path);
    if (a.length !== 2) this.fail(path, 'must be [x, z]');
    return [this.num(a[0], `${path}[0]`), this.num(a[1], `${path}[1]`)];
  }

  vec3(v: Json, path: string): [number, number, number] {
    const a = this.arr(v, path);
    if (a.length !== 3) this.fail(path, 'must be [x, y, z]');
    return [this.num(a[0], `${path}[0]`), this.num(a[1], `${path}[1]`), this.num(a[2], `${path}[2]`)];
  }

  optNum(v: Json, path: string, dflt: number, min?: number, max?: number): number {
    return v === undefined ? dflt : this.num(v, path, min, max);
  }

  optStr(v: Json, path: string): string | undefined {
    return v === undefined ? undefined : this.str(v, path);
  }

  optBool(v: Json, path: string, dflt: boolean): boolean {
    return v === undefined ? dflt : this.bool(v, path);
  }
}
