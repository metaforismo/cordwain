import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { cordwain } from "./index";

/** What the plugin makes of a file that takes `style` from `specifier`; undefined when it leaves the file alone. */
function transform(file: string, specifier: string): string | undefined {
  const plugin = cordwain();
  const run = plugin.transform as unknown as (this: object, code: string, id: string) => { code: string } | undefined;
  const code = `import { style } from ${JSON.stringify(specifier)};\nexport const a = <p {...style({ color: "ink" })} />;\n`;
  return run.call({ addWatchFile: () => undefined, error: (e: { message: string }) => { throw new Error(e.message); } }, code, file)?.code;
}

const packages = resolve(import.meta.dir, "../../..");
const app = `${packages}/../site/components/A.tsx`;

test.each(["cordwain", "cordwain/style", "../../packages/cordwain/src", "../../packages/cordwain/src/index", "../../packages/cordwain/src/index.ts", "../../packages/cordwain/src/style"])(
  "a style from %s is compiled",
  (specifier) => {
    const out = transform(app, specifier);
    expect(out).toContain("className=");
    expect(out).not.toContain("style({");
  },
);

test.each(["./style", "../../packages/other/src", "another-package", "../../packages/cordwain/src/components"])("a style from %s is somebody else's", (specifier) => {
  expect(transform(app, specifier)).toBeUndefined();
});

test("a style reached through a linked folder is compiled", () => {
  const root = mkdtempSync(join(tmpdir(), "cordwain-link-"));
  try {
    symlinkSync(packages, join(root, "packages"));
    expect(transform(join(root, "app/A.tsx"), "../packages/cordwain/src")).toContain("className=");
  } finally {
    rmSync(root, { recursive: true });
  }
});
