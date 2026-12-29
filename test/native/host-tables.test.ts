import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "../../packages/cordwain/src/style/config";
import { getWasmCompiler } from "../../packages/cordwain/src/compiler/wasm";
import {
  CWHT_MAGIC,
  CWHT_VERSION,
  HOST_ENV_DARK,
  HOST_ENV_LIGHT,
  HOST_ENV_RTL,
  HOST_STATE_DISABLED,
  HOST_STATE_FOCUS,
  HOST_STATE_HOVER,
  HOST_STATE_PRESS,
  HOST_TABLE_FLAG_HAS_MOTION,
  HOST_TABLE_FLAG_MIN_H_SCALES,
  HostStyleEngine,
  decodeBase64,
  decodeHostBundle,
  packRgba32,
  parseColor,
} from "../../packages/cordwain/src/native";

const wasm = getWasmCompiler();
const HEAD = 'import { style } from "cordwain";\n';

const configWithBrand = defineConfig({
  themes: {
    brand: {
      scheme: "dark",
      color: {
        raised: "#1C1429",
        accent: "#D946EF",
      },
    },
  },
});

describe("host back end and CWHT v1 binary tables", () => {
  test("compiles to numbered styleId with zero JS subscriptions and round-trips CWHT v1", () => {
    const src = `${HEAD}
export function ActionButton() {
  return (
    <View {...style({
      ps: 16,
      pe: 8,
      py: 10,
      r: "md",
      minH: 44,
      bg: { default: "raised", hover: "control-hover", press: "accent", disabled: "control" },
      w: { default: "100%", md: 320 },
      transition: "background-color",
      duration: "base",
      ease: "spring",
    })} />
  );
}`;
    const res = wasm.compile({
      file: "ActionButton.tsx",
      code: src,
      config: configWithBrand,
      sources: ["cordwain"],
      target: "host",
      emitCode: true,
    });
    expect(res.problems).toEqual([]);
    expect(res.code).toContain("styleId={1}");
    expect(res.code).not.toContain("__cwSub");
    expect(res.code).toContain("registerHostBundle");
    expect(res.hostBundle).toBeDefined();
    expect(res.hostBundle!.format).toBe("CWHT");
    expect(res.hostBundle!.version).toBe(CWHT_VERSION);
    expect(res.hostBundle!.tables.length).toBe(1);

    const bytes = decodeBase64(res.hostBundle!.binaryBase64);
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(dv.getUint32(0, true)).toBe(CWHT_MAGIC);
    expect(dv.getUint32(4, true)).toBe(CWHT_VERSION);
    expect(dv.getUint32(20, true)).toBe(bytes.byteLength);

    const engine = new HostStyleEngine();
    const bundle = engine.loadBundle(bytes);
    expect(bundle.themes.map((t) => [t.themeId, t.name, t.scheme])).toEqual([
      [0, "light", "light"],
      [1, "dark", "dark"],
      [2, "brand", "dark"],
    ]);

    const tbl = engine.getTable(1)!;
    expect(tbl).toBeDefined();
    expect((tbl.flags & HOST_TABLE_FLAG_MIN_H_SCALES) !== 0).toBe(true);
    expect((tbl.flags & HOST_TABLE_FLAG_HAS_MOTION) !== 0).toBe(true);
    expect(tbl.motionDurationMs).toBe(200);
    expect(tbl.motionBounce).toBeGreaterThan(0);

    // 1. Default LTR light state
    const ltrLight = engine.resolve(1, { envMask: HOST_ENV_LIGHT, viewportWidth: 390 });
    expect(ltrLight.get(26)?.value).toBe(16); // paddingLeft = ps (16)
    expect(ltrLight.get(24)?.value).toBe(8); // paddingRight = pe (8)
    expect(ltrLight.get(12)).toEqual({ propId: 12, tag: 2, value: 100 }); // width: 100%
    expect(ltrLight.get(15)?.value).toBe(44); // minHeight: 44
    const lightRaised = packRgba32(parseColor("raised", { config: configWithBrand, scheme: "light", theme: "light" })!);
    expect(ltrLight.get(42)?.value).toBe(lightRaised);

    // 2. RTL flips logical paddingLeft <-> paddingRight natively with zero JS!
    const rtlLight = engine.resolve(1, { envMask: HOST_ENV_LIGHT | HOST_ENV_RTL, viewportWidth: 390 });
    expect(rtlLight.get(26)?.value).toBe(8); // paddingLeft = pe (8)
    expect(rtlLight.get(24)?.value).toBe(16); // paddingRight = ps (16)

    // 3. Breakpoint md (>= 768) flips width to 320px natively!
    const wide = engine.resolve(1, { envMask: HOST_ENV_LIGHT, viewportWidth: 820 });
    expect(wide.get(12)).toEqual({ propId: 12, tag: 1, value: 320 });

    // 4. Interactive states flip natively in canonical IR precedence order (hover < press < disabled)!
    const pressed = engine.resolve(1, { stateMask: HOST_STATE_HOVER | HOST_STATE_PRESS, envMask: HOST_ENV_LIGHT });
    const lightAccent = packRgba32(parseColor("accent", { config: configWithBrand, scheme: "light", theme: "light" })!);
    expect(pressed.get(42)?.value).toBe(lightAccent);

    const disabled = engine.resolve(1, {
      stateMask: HOST_STATE_HOVER | HOST_STATE_PRESS | HOST_STATE_DISABLED,
      envMask: HOST_ENV_LIGHT,
    });
    const lightControl = packRgba32(parseColor("control", { config: configWithBrand, scheme: "light", theme: "light" })!);
    expect(disabled.get(42)?.value).toBe(lightControl);

    // 5. Dark mode & named theme switch natively without JS!
    engine.setRootTheme("dark", "dark");
    const dark = engine.resolve(1);
    const darkRaised = packRgba32(parseColor("raised", { config: configWithBrand, scheme: "dark", theme: "dark" })!);
    expect(dark.get(42)?.value).toBe(darkRaised);

    engine.setRootTheme("brand", "dark");
    const brand = engine.resolve(1);
    expect(brand.get(42)?.value).toBe(0x1c1429ff);

    // Nested subtree theme override (pass themeId: 0 while root is brand)
    const nestedLight = engine.resolve(1, { themeId: 0, envMask: HOST_ENV_LIGHT });
    expect(nestedLight.get(42)?.value).toBe(lightRaised);

    // 6. minH scales with fontScale natively
    const bigText = engine.resolve(1, { envMask: HOST_ENV_LIGHT, fontScale: 1.5 });
    expect(bigText.get(15)?.value).toBe(66);

    // Also verify focus bitmask constant
    expect(HOST_STATE_FOCUS).toBe(4);
  });

  test("base records are 100% compatible with Welt Commit Protocol v1 decodeStyleRecords", async () => {
    const weltStylePath = resolve(process.env.HOME ?? "", "Developer/active/welt/packages/protocol/src/style.ts");
    const res = wasm.compile({
      file: "Card.tsx",
      code: `${HEAD}export const Card = () => <View {...style({ display: "flex", flexDirection: "column", gap: 8, p: 12, r: "md", bg: "raised", border: "line", shadow: "float", opacity: 0.95, scale: 1.02 })} />;`,
      config: configWithBrand,
      sources: ["cordwain"],
      target: "host",
      emitCode: true,
    });
    expect(res.problems).toEqual([]);
    const decoded = decodeHostBundle(res.hostBundle!.binaryBase64);
    const tbl = decoded.tables.get(1)!;
    expect(tbl.baseRecordBytes.byteLength % 8).toBe(0);
    expect(tbl.baseRecordBytes.byteLength).toBeGreaterThan(0);

    if (existsSync(weltStylePath)) {
      const weltProto = (await import(weltStylePath)) as {
        decodeStyleRecords: (bytes: Uint8Array, row: number) => { readonly ok: boolean; readonly records?: readonly unknown[]; readonly error?: unknown };
      };
      const check = weltProto.decodeStyleRecords(tbl.baseRecordBytes, 0);
      expect(check.ok).toBe(true);
      expect(check.records?.length).toBe(tbl.baseRecords.length);
    }
  });

  test("rejects malformed and untrusted CWHT binary buffers safely", () => {
    expect(() => decodeHostBundle(new Uint8Array(8))).toThrow(/header/);
    const badMagic = new Uint8Array(24);
    expect(() => decodeHostBundle(badMagic)).toThrow(/bad magic/);

    const badVer = new Uint8Array(24);
    const dv = new DataView(badVer.buffer);
    dv.setUint32(0, CWHT_MAGIC, true);
    dv.setUint32(4, 99, true);
    dv.setUint32(20, 24, true);
    expect(() => decodeHostBundle(badVer)).toThrow(/version/);

    const lenMismatch = new Uint8Array(24);
    const dv2 = new DataView(lenMismatch.buffer);
    dv2.setUint32(0, CWHT_MAGIC, true);
    dv2.setUint32(4, 1, true);
    dv2.setUint32(20, 999, true);
    expect(() => decodeHostBundle(lenMismatch)).toThrow(/mismatch/);
  });
});
