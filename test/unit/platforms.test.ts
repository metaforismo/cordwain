import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { kit, platforms } from "../../site/tools/platforms";

const root = resolve(import.meta.dir, "../..");
const read = (file: string) => readFileSync(resolve(root, kit, file), "utf8");
const { manifest, rows, attributes, phone } = platforms(root);
interface Gap { name: string; prop?: string; reason: string; instead: string }
const missing: Gap[] = JSON.parse(read("missing.json"));
const key = ({ name, prop }: Pick<Gap, "name" | "prop">) => prop === undefined ? name : name + "." + prop;
const keys = new Set(missing.map(key));

test("the manifest matches both entries", () => {
  expect(read("manifest.json") === manifest, "Run npm run manifest").toBe(true);
});

test("each missing component and own prop has a reason", () => {
  const absent = rows.flatMap(({ name, web, phone }) => phone === null ? [name] :
    web.filter(prop => !phone.includes(prop)).map(prop => key({ name, prop })));
  expect(absent.filter(item => !keys.has(item))).toEqual([]);
});

test("no missing entry is stale or repeated", () => {
  expect(keys.size).toBe(missing.length);
  for (const item of missing) {
    const row = rows.find(r => r.name === item.name);
    const prop = item.prop;
    if (prop === undefined) expect(row?.phone, key(item)).toBeNull();
    else {
      expect(row?.web.includes(prop) || attributes.get(item.name)?.has(prop), key(item)).toBe(true);
      expect(row?.phone?.includes(prop), key(item)).toBe(false);
    }
  }
});

test("each reason and alternative is a sentence about available parts", () => {
  for (const item of missing) {
    expect(item.reason, key(item)).toMatch(/\S\.$/);
    expect(item.instead, key(item)).toMatch(/\S\.$/);
    expect(item.instead.length, key(item)).toBeLessThanOrEqual(90);
    for (const row of rows) {
      if (new RegExp("\\b" + row.name + "\\b").test(item.instead)) {
        expect(phone.has(row.name), key(item) + " suggests " + row.name).toBe(true);
      }
    }
  }
});
