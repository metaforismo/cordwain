// Deterministic generator for 200-line realistic TSX modules using Cordwain styles.
export function generateModule(index) {
  const tones = ["accent", "ink", "raised", "control", "overlay", "danger", "info", "success", "warning"];
  const spaces = ["xs", "sm", "md", "lg", "xl", "2xl"];
  const radii = ["xs", "sm", "md", "lg", "full"];
  const t1 = tones[index % tones.length];
  const t2 = tones[(index + 3) % tones.length];
  const sp = spaces[index % spaces.length];
  const rd = radii[index % radii.length];
  const pad = 4 + (index % 16);
  const w = 120 + (index % 200);
  const h = 28 + (index % 40);

  const lines = [
    `import { style } from "cordwain/style";`,
    `import type { ReactNode } from "react";`,
    ``,
    `const SPACE_${index} = ${pad};`,
    `const CARD_${index} = { p: SPACE_${index}, bg: "${t1}", r: "${rd}" } as const;`,
    `const baseRow_${index} = style({ display: "flex", alignItems: "center", gap: "${sp}", px: SPACE_${index} });`,
    ``,
    `export interface Props_${index} {`,
    `  readonly active: boolean;`,
    `  readonly dense?: boolean;`,
    `  readonly width?: number;`,
    `  readonly label: string;`,
    `  readonly children?: ReactNode;`,
    `}`,
    ``,
    `export function Card_${index}({ active, dense, width, label, children }: Props_${index}) {`,
    `  const accent = active ? "${t2}" : "${t1}";`,
    `  return (`,
    `    <section`,
    `      {...style(`,
    `        CARD_${index},`,
    `        {`,
    `          display: "grid",`,
    `          gap: dense ? "xs" : "${sp}",`,
    `          w: { default: "100%", md: ${w} },`,
    `          minH: ${h},`,
    `          border: active ? "accent" : "line",`,
    `          color: { default: "ink", hover: accent, dark: { default: "ink", hover: "accent" } },`,
    `        },`,
    `        active && { shadow: "float", bg: "overlay" },`,
    `      )}`,
    `    >`,
    `      <header {...style(baseRow_${index}, { py: 6, borderB: "line" })}>`,
    `        <span {...style({ text: "strong", color: active ? "accent" : "ink", truncate: true })}>{label}</span>`,
    `        <span {...style({ text: "caption", color: "ink-tertiary", ms: "auto" })}>#{${index}}</span>`,
    `      </header>`,
    `      <div {...style({ display: "flex", flexDirection: "column", gap: 8, w: width })}>`,
    `        {children}`,
    `      </div>`,
    `    </section>`,
    `  );`,
    `}`,
    ``,
  ];

  // Fill with realistic helper components and logic to reach exactly 200 lines of valid TSX.
  let item = 0;
  while (lines.length <= 190) {
    const ti = tones[(index + item) % tones.length];
    const ri = radii[(index + item) % radii.length];
    lines.push(`export function Item_${index}_${item}({ on, count }: { readonly on: boolean; readonly count: number }) {`);
    lines.push(`  const label = \`item-\${count}-\${${item}}\`;`);
    lines.push(`  const s = style({ px: ${4 + (item % 12)}, py: "${spaces[item % spaces.length]}", r: "${ri}", bg: on ? "${ti}" : "base", opacity: { default: 1, disabled: 0.5 } });`);
    lines.push(`  return (`);
    lines.push(`    <div {...s} data-item={label}>`);
    lines.push(`      <span {...style({ color: { default: "ink", hover: "accent" }, fontSize: ${12 + (item % 4)} })}>{label}</span>`);
    lines.push(`    </div>`);
    lines.push(`  );`);
    lines.push(`}`);
    lines.push(``);
    item++;
  }
  while (lines.length < 200) {
    lines.push(`export const META_${index}_${lines.length} = ${index + lines.length};`);
  }
  return lines.join("\n") + "\n";
}
