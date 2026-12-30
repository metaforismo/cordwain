import ts from "typescript";
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { kit, platforms, standIns, phoneTable, type Gap } from "../../site/tools/platforms";

const root = resolve(import.meta.dir, "../..");
const read = (file: string) => readFileSync(resolve(root, kit, file), "utf8");
const { manifest, rows, attributes, phone } = platforms(root);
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

test("the Calendar JSX diagnostic says not on the phone", () => {
  const file = resolve(root, "test/unit/types.tsx");
  const config = ts.readConfigFile(resolve(root, "tsconfig.json"), ts.sys.readFile).config;
  const { options } = ts.parseJsonConfigFileContent({ ...config, files: [file], include: [] }, ts.sys, root);
  const host = ts.createCompilerHost(options);
  const source = host.readFile(file)!.replace("// @ts-expect-error Calendar is not on the phone.", "");
  const readFile = host.readFile;
  host.readFile = path => path === file ? source : readFile(path);
  const program = ts.createProgram([file], options, host);
  const diagnostics = program.getSemanticDiagnostics(program.getSourceFile(file));
  const tag = source.indexOf("<PhoneCalendar open");
  expect(diagnostics.some(d => d.start !== undefined && d.start >= tag &&
    ts.flattenDiagnosticMessageText(d.messageText, " ").includes("not on the phone"))).toBe(true);
});

test("the phone exports use the current explanations", () => {
  expect(read("absent.ts") === standIns(missing), "Run npm run manifest").toBe(true);
});

test("the phone guide lists the current gaps", () => {
  const guide = readFileSync(resolve(root, "docs/phone-kit.md"), "utf8");
  expect(guide.slice(guide.indexOf("<!-- platforms:start -->")) === phoneTable(missing), "Run npm run manifest").toBe(true);
});
