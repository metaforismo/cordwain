/**
 * Binary `CWHT` v1 host style-table decoder and zero-JS-render host evaluator.
 * Matches `docs/host-tables.md` and `crates/compiler/src/host.rs` byte-for-byte.
 */
import type { HostThemeDriver } from "./env";

export const CWHT_MAGIC = 0x5448_5743; // "CWHT"
export const CWHT_VERSION = 1;
export const THEME_ANY = 0xffff;

export const HOST_STATE_HOVER = 1 << 0;
export const HOST_STATE_PRESS = 1 << 1;
export const HOST_STATE_FOCUS = 1 << 2;
export const HOST_STATE_DISABLED = 1 << 3;
export const HOST_STATE_SELECTED = 1 << 4;
export const HOST_STATE_CHECKED = 1 << 5;
export const HOST_STATE_OPEN = 1 << 6;
export const HOST_STATE_INVALID = 1 << 7;
export const HOST_STATE_WITHIN = 1 << 8;
export const HOST_STATE_GROUP_HOVER = 1 << 9;
export const HOST_STATE_PEER_HOVER = 1 << 10;
export const HOST_STATE_PEER_FOCUS = 1 << 11;
export const HOST_STATE_PEER_CHECKED = 1 << 12;
export const HOST_STATE_ENTER = 1 << 13;

export const HOST_ENV_LIGHT = 1 << 0;
export const HOST_ENV_DARK = 1 << 1;
export const HOST_ENV_RTL = 1 << 2;
export const HOST_ENV_PORTRAIT = 1 << 3;
export const HOST_ENV_LANDSCAPE = 1 << 4;
export const HOST_ENV_CONTRAST = 1 << 5;
export const HOST_ENV_REDUCED = 1 << 6;
export const HOST_ENV_TOUCH = 1 << 7;
export const HOST_ENV_IOS = 1 << 8;
export const HOST_ENV_ANDROID = 1 << 9;

export const HOST_TABLE_FLAG_MIN_H_SCALES = 1 << 0;
export const HOST_TABLE_FLAG_HAS_MOTION = 1 << 1;

export interface DecodedHostRecord {
  readonly propId: number;
  readonly tag: number;
  readonly value: number;
}

export interface DecodedHostTheme {
  readonly themeId: number;
  readonly scheme: "light" | "dark";
  readonly name: string;
}

export interface DecodedHostVariant {
  readonly stateMask: number;
  readonly envMask: number;
  readonly minWidth: number;
  readonly maxWidth: number;
  readonly themeId: number;
  readonly isContainerWidth: boolean;
  readonly rank: number;
  readonly records: readonly DecodedHostRecord[];
}

export interface DecodedHostTable {
  readonly tableId: number;
  readonly depsMask: number;
  readonly flags: number;
  readonly motionDurationMs: number;
  readonly motionBounce: number | null;
  readonly baseRecords: readonly DecodedHostRecord[];
  readonly baseRecordBytes: Uint8Array;
  readonly variants: readonly DecodedHostVariant[];
}

export interface DecodedHostBundle {
  readonly version: number;
  readonly themes: readonly DecodedHostTheme[];
  readonly tables: ReadonlyMap<number, DecodedHostTable>;
}

/** Pure-JS strict UTF-8 decoder (works identically in bare Hermes without TextDecoder). */
function decodeUtf8(bytes: Uint8Array): string {
  let out = "";
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++]!;
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if ((b0 & 0xe0) === 0xc0) {
      if (i >= bytes.length) throw new Error("CWHT invalid UTF-8 sequence.");
      const b1 = bytes[i++]!;
      if ((b1 & 0xc0) !== 0x80) throw new Error("CWHT invalid UTF-8 continuation.");
      const cp = ((b0 & 0x1f) << 6) | (b1 & 0x3f);
      if (cp < 0x80) throw new Error("CWHT overlong UTF-8 sequence.");
      out += String.fromCharCode(cp);
    } else if ((b0 & 0xf0) === 0xe0) {
      if (i + 1 >= bytes.length) throw new Error("CWHT invalid UTF-8 sequence.");
      const b1 = bytes[i++]!;
      const b2 = bytes[i++]!;
      if ((b1 & 0xc0) !== 0x80 || (b2 & 0xc0) !== 0x80) throw new Error("CWHT invalid UTF-8 continuation.");
      const cp = ((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f);
      if (cp < 0x800 || (cp >= 0xd800 && cp <= 0xdfff)) throw new Error("CWHT invalid UTF-8 code point.");
      out += String.fromCharCode(cp);
    } else if ((b0 & 0xf8) === 0xf0) {
      if (i + 2 >= bytes.length) throw new Error("CWHT invalid UTF-8 sequence.");
      const b1 = bytes[i++]!;
      const b2 = bytes[i++]!;
      const b3 = bytes[i++]!;
      if ((b1 & 0xc0) !== 0x80 || (b2 & 0xc0) !== 0x80 || (b3 & 0xc0) !== 0x80) {
        throw new Error("CWHT invalid UTF-8 continuation.");
      }
      const cp = ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
      if (cp < 0x10000 || cp > 0x10ffff) throw new Error("CWHT invalid UTF-8 code point.");
      const sub = cp - 0x10000;
      out += String.fromCharCode(0xd800 + (sub >> 10), 0xdc00 + (sub & 0x3ff));
    } else {
      throw new Error("CWHT invalid UTF-8 lead byte.");
    }
  }
  return out;
}

const B64_LOOKUP = /* @__PURE__ */ (() => {
  const table = new Int16Array(128).fill(-1);
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  for (let i = 0; i < chars.length; i++) table[chars.charCodeAt(i)] = i;
  return table;
})();

/** Pure JS base64 decoder (works identically in Hermes, React Native, browsers, Node, and Bun). */
export function decodeBase64(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, "");
  if (!clean.length) return new Uint8Array(0);
  if (clean.length % 4 !== 0) throw new Error("CWHT invalid base64 length.");
  let pad = 0;
  if (clean.endsWith("==")) pad = 2;
  else if (clean.endsWith("=")) pad = 1;
  const outLen = (clean.length / 4) * 3 - pad;
  const out = new Uint8Array(outLen);
  let oi = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = clean.charCodeAt(i);
    const c1 = clean.charCodeAt(i + 1);
    const c2 = clean.charCodeAt(i + 2);
    const c3 = clean.charCodeAt(i + 3);
    const v0 = c0 < 128 ? B64_LOOKUP[c0]! : -1;
    const v1 = c1 < 128 ? B64_LOOKUP[c1]! : -1;
    const v2 = c2 === 61 ? 0 : c2 < 128 ? B64_LOOKUP[c2]! : -1;
    const v3 = c3 === 61 ? 0 : c3 < 128 ? B64_LOOKUP[c3]! : -1;
    if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) throw new Error("CWHT invalid base64 character.");
    const n = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
    if (oi < outLen) out[oi++] = (n >>> 16) & 0xff;
    if (oi < outLen) out[oi++] = (n >>> 8) & 0xff;
    if (oi < outLen) out[oi++] = n & 0xff;
  }
  return out;
}

function readStyleRecords(view: DataView, bytes: Uint8Array, offset: number, count: number): DecodedHostRecord[] {
  const end = offset + count * 8;
  if (end > bytes.byteLength) {
    throw new Error(`CWHT truncated style records at offset ${offset}.`);
  }
  const records: DecodedHostRecord[] = [];
  for (let i = 0; i < count; i++) {
    const off = offset + i * 8;
    const propId = view.getUint16(off, true);
    const tag = view.getUint8(off + 2);
    const flags = view.getUint8(off + 3);
    if (propId < 1 || propId > 69) throw new Error(`CWHT invalid propId ${propId}.`);
    if (flags !== 0) throw new Error(`CWHT non-zero record flags ${flags}.`);
    let value: number;
    if (tag === 0) {
      const raw = view.getUint32(off + 4, true);
      if (raw !== 0) throw new Error(`CWHT Auto record must have value 0.`);
      value = 0;
    } else if (tag === 1 || tag === 2 || tag === 5) {
      value = view.getFloat32(off + 4, true);
      if (!Number.isFinite(value)) throw new Error(`CWHT non-finite float for propId ${propId}.`);
    } else if (tag === 6) {
      value = view.getInt32(off + 4, true);
    } else if (tag === 3 || tag === 4 || tag === 7) {
      value = view.getUint32(off + 4, true);
    } else {
      throw new Error(`CWHT unknown value tag ${tag}.`);
    }
    records.push({ propId, tag, value });
  }
  return records;
}

/** Decodes and validates a `CWHT` v1 binary bundle. */
export function decodeHostBundle(input: Uint8Array | string): DecodedHostBundle {
  const bytes = typeof input === "string" ? decodeBase64(input) : input;
  if (bytes.byteLength < 24) throw new Error("CWHT buffer shorter than 24-byte header.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint32(0, true);
  if (magic !== CWHT_MAGIC) throw new Error(`CWHT bad magic 0x${magic.toString(16)}.`);
  const version = view.getUint32(4, true);
  if (version !== CWHT_VERSION) throw new Error(`CWHT unsupported version ${version}.`);
  const flags = view.getUint32(8, true);
  if (flags !== 0) throw new Error(`CWHT non-zero header flags ${flags}.`);
  const themeCount = view.getUint32(12, true);
  const tableCount = view.getUint32(16, true);
  const totalBytes = view.getUint32(20, true);
  if (totalBytes !== bytes.byteLength) {
    throw new Error(`CWHT length mismatch: header ${totalBytes}, buffer ${bytes.byteLength}.`);
  }

  let cursor = 24;
  const themes: DecodedHostTheme[] = [];
  for (let i = 0; i < themeCount; i++) {
    if (cursor + 4 > bytes.byteLength) throw new Error("CWHT truncated theme entry.");
    const themeId = view.getUint16(cursor, true);
    const schemeByte = view.getUint8(cursor + 2);
    const nameLen = view.getUint8(cursor + 3);
    cursor += 4;
    if (cursor + nameLen > bytes.byteLength) throw new Error("CWHT truncated theme name.");
    const name = decodeUtf8(bytes.subarray(cursor, cursor + nameLen));
    cursor += nameLen;
    while (cursor % 4 !== 0) cursor++;
    themes.push({ themeId, scheme: schemeByte === 1 ? "dark" : "light", name });
  }

  const tables = new Map<number, DecodedHostTable>();
  for (let i = 0; i < tableCount; i++) {
    if (cursor + 16 > bytes.byteLength) throw new Error("CWHT truncated table header.");
    const tableId = view.getUint16(cursor, true);
    const variantCount = view.getUint16(cursor + 2, true);
    const baseRecordCount = view.getUint16(cursor + 4, true);
    const tFlags = view.getUint16(cursor + 6, true);
    const depsMask = view.getUint32(cursor + 8, true);
    const motionDurationMs = view.getUint16(cursor + 12, true);
    const bounceQ8 = view.getInt16(cursor + 14, true);
    cursor += 16;

    const baseByteLen = baseRecordCount * 8;
    const baseRecords = readStyleRecords(view, bytes, cursor, baseRecordCount);
    const baseRecordBytes = bytes.slice(cursor, cursor + baseByteLen);
    cursor += baseByteLen;

    const variants: DecodedHostVariant[] = [];
    for (let j = 0; j < variantCount; j++) {
      if (cursor + 20 > bytes.byteLength) throw new Error("CWHT truncated variant header.");
      const stateMask = view.getUint16(cursor, true);
      const envMask = view.getUint16(cursor + 2, true);
      const minWidth = view.getUint16(cursor + 4, true);
      const maxWidth = view.getUint16(cursor + 6, true);
      const themeId = view.getUint16(cursor + 8, true);
      const vFlags = view.getUint16(cursor + 10, true);
      const rank = view.getUint32(cursor + 12, true);
      const recordCount = view.getUint16(cursor + 16, true);
      const reserved = view.getUint16(cursor + 18, true);
      if (reserved !== 0) throw new Error("CWHT non-zero variant reserved field.");
      cursor += 20;

      const records = readStyleRecords(view, bytes, cursor, recordCount);
      cursor += recordCount * 8;
      variants.push({
        stateMask,
        envMask,
        minWidth,
        maxWidth,
        themeId,
        isContainerWidth: (vFlags & 1) !== 0,
        rank,
        records,
      });
    }

    tables.set(tableId, {
      tableId,
      depsMask,
      flags: tFlags,
      motionDurationMs,
      motionBounce: bounceQ8 === -32768 ? null : bounceQ8 / 256,
      baseRecords,
      baseRecordBytes,
      variants,
    });
  }

  if (cursor !== bytes.byteLength) {
    throw new Error(`CWHT trailing bytes: read ${cursor} of ${bytes.byteLength}.`);
  }
  return { version, themes, tables };
}

export interface HostEvalQuery {
  readonly stateMask?: number;
  readonly envMask?: number;
  readonly viewportWidth?: number;
  readonly containerWidth?: number;
  readonly themeId?: number;
  readonly fontScale?: number;
}

/**
 * Reference native phone-host style table engine (mirrors Swift/Kotlin host logic).
 * Loads `CWHT` bundles once, flips states/env/themes without executing JS or re-rendering React.
 */
export class HostStyleEngine implements HostThemeDriver {
  readonly zeroRenderThemeSwitch = true;
  private readonly themesByName = new Map<string, DecodedHostTheme>();
  private readonly tables = new Map<number, DecodedHostTable>();
  private activeThemeId = 0;
  private activeScheme: "light" | "dark" = "light";
  public nativeUpdateCount = 0;

  loadBundle(input: Uint8Array | string): DecodedHostBundle {
    const decoded = decodeHostBundle(input);
    for (const t of decoded.themes) this.themesByName.set(t.name, t);
    for (const [id, tbl] of decoded.tables) this.tables.set(id, tbl);
    return decoded;
  }

  getTable(tableId: number): DecodedHostTable | undefined {
    return this.tables.get(tableId);
  }

  getActiveThemeId(): number {
    return this.activeThemeId;
  }

  setRootTheme(themeName: string, scheme: "light" | "dark"): void {
    const found = this.themesByName.get(themeName);
    this.activeThemeId = found ? found.themeId : scheme === "dark" ? 1 : 0;
    this.activeScheme = found ? found.scheme : scheme;
    this.nativeUpdateCount++;
  }

  /** Evaluates `tableId` using the exact algorithm in `docs/host-tables.md` Section 4. */
  resolve(tableId: number, query: HostEvalQuery = {}): ReadonlyMap<number, DecodedHostRecord> {
    const tbl = this.tables.get(tableId);
    const out = new Map<number, DecodedHostRecord>();
    if (!tbl) return out;

    for (const r of tbl.baseRecords) out.set(r.propId, r);

    const stateBits = query.stateMask ?? 0;
    const themeId = query.themeId ?? this.activeThemeId;
    const schemeBit = this.activeScheme === "dark" ? HOST_ENV_DARK : HOST_ENV_LIGHT;
    const envBits =
      query.envMask !== undefined
        ? query.envMask
        : schemeBit;
    const vpWidth = query.viewportWidth ?? 390;
    const cwWidth = query.containerWidth ?? vpWidth;

    for (const v of tbl.variants) {
      if ((stateBits & v.stateMask) !== v.stateMask) continue;
      if ((envBits & v.envMask) !== v.envMask) continue;
      if (v.themeId !== THEME_ANY && v.themeId !== themeId) continue;
      const w = v.isContainerWidth ? cwWidth : vpWidth;
      if (v.minWidth !== 0 && w < v.minWidth) continue;
      if (v.maxWidth !== 0 && w >= v.maxWidth) continue;
      for (const r of v.records) out.set(r.propId, r);
    }

    const fontScale = query.fontScale ?? 1;
    if ((tbl.flags & HOST_TABLE_FLAG_MIN_H_SCALES) !== 0 && fontScale > 1) {
      const mh = out.get(15); // StylePropId.minHeight = 15
      if (mh && mh.tag === 1) {
        out.set(15, { propId: 15, tag: 1, value: Math.round(mh.value * fontScale * 100) / 100 });
      }
    }
    return out;
  }

  clear(): void {
    this.themesByName.clear();
    this.tables.clear();
    this.activeThemeId = 0;
    this.activeScheme = "light";
    this.nativeUpdateCount = 0;
  }
}

export const defaultHostEngine = /* @__PURE__ */ new HostStyleEngine();

/** Called once at module load by compiled `target: "host"` modules to register their `CWHT` bundle. */
export function registerHostBundle(base64OrBytes: string | Uint8Array, engine: HostStyleEngine = defaultHostEngine): DecodedHostBundle {
  return engine.loadBundle(base64OrBytes);
}

/** Binds a numbered host tableId alongside optional dynamic inline slot overrides. */
export function hostStyle(
  _bundle: DecodedHostBundle,
  tableId: number,
  _entry?: unknown,
  slots?: readonly unknown[],
): { readonly styleId: number; readonly slots?: readonly unknown[] } {
  return slots && slots.length ? { styleId: tableId, slots } : { styleId: tableId };
}
