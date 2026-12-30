import { fileURLToPath } from "node:url";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { readParts, type Part } from "./props";

export const kit = "packages/cordwain/src/kit-native";
const names = (part: Part) => part.props.map(p => p.name).sort();

export function platforms(root: string) {
  const attributes = new Map<string, Set<string>>();
  const web = readParts(root, undefined, attributes);
  const phone = readParts(root, kit + "/index.ts");
  const rows = [...web.keys()].sort().map(name => {
    const twin = phone.get(name);
    return { name, web: names(web.get(name)!), phone: twin ? names(twin) : null };
  });
  const manifest = "[\n" + rows.map(row => "  " + JSON.stringify(row)).join(",\n") + "\n]\n";
  return { rows, manifest, attributes, phone };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = process.cwd();
  writeFileSync(resolve(root, kit, "manifest.json"), platforms(root).manifest);
}
