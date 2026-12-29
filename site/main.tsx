import { StrictMode, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { IconButton, Segmented, setTheme, style, Switch, Theme, Toaster, CommandPalette, useTheme, type Command } from "cordwain";
import { SearchIcon } from "../packages/cordwain/src/components/icons";
import { SECTIONS } from "./sections";

const THEMES = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "both", label: "Both" },
] as const;

function Gallery() {
  const theme = useTheme();
  const [both, setBoth] = useState(location.hash === "#both");
  const [rtl, setRtl] = useState(document.documentElement.dir === "rtl");
  const [palette, setPalette] = useState(false);
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  const commands: Command[] = [
    ...SECTIONS.map((s) => ({ id: s.id, label: s.title, group: "Go to", run: () => document.getElementById(s.id)?.scrollIntoView() })),
    { id: "light", label: "Use the light theme", group: "Theme", run: () => setTheme("light") },
    { id: "dark", label: "Use the dark theme", group: "Theme", run: () => setTheme("dark") },
    { id: "system", label: "Follow the device", group: "Theme", keywords: "system automatic", run: () => setTheme("system") },
  ];
  return (
    <div onKeyDown={(e) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      setPalette(true);
    }}>
      <header {...style({ position: "sticky", top: 0, z: "pane", display: "flex", alignItems: "center", flexWrap: "wrap", gap: 12, px: { default: 16, md: 32 }, py: 10, bg: "raised", borderB: "line" })}>
        <h1 {...style({ m: 0, text: "strong", grow: 1 })}>Cordwain gallery</h1>
        <Switch checked={rtl} onChange={(on) => {
          document.documentElement.dir = on ? "rtl" : "ltr";
          setRtl(on);
        }}>Right to left</Switch>
        <Segmented label="Theme" options={THEMES} value={both ? "both" : dark ? "dark" : "light"} onChange={(v) => {
          setBoth(v === "both");
          if (v !== "both") setTheme(v);
        }} />
        <IconButton label="Commands" shortcut="Mod K" onClick={() => setPalette(true)}><SearchIcon /></IconButton>
      </header>
      <main {...style({ maxW: both ? 1600 : 1120, mx: "auto", px: { default: 16, md: 32 }, py: 24, display: "grid", gap: 40 })}>
        {SECTIONS.map(({ id, title, Show }) => (
          <section key={id} id={id} aria-labelledby={`${id}-title`} {...style({ minW: 0, scrollMarginBlock: 72 })}>
            <h2 id={`${id}-title`} {...style({ m: 0, mb: 12, text: "title" })}>{title}</h2>
            {both ? (
              <div {...style({ display: "grid", gap: 16, columns: { default: "minmax(0, 1fr)", lg: "minmax(0, 1fr) minmax(0, 1fr)" } })}>
                <Theme name="light"><Card><Show /></Card></Theme>
                <Theme name="dark"><Card><Show /></Card></Theme>
              </div>
            ) : <Card><Show /></Card>}
          </section>
        ))}
      </main>
      <CommandPalette open={palette} onClose={() => setPalette(false)} commands={commands} />
      <Toaster />
    </div>
  );
}

const Card = ({ children }: { readonly children: ReactNode }) => (
  <div {...style({ display: "grid", gap: 20, p: { default: 16, md: 24 }, bg: "raised", color: "ink", border: "line", r: "md", minW: 0 })}>{children}</div>
);

createRoot(document.getElementById("root")!).render(<StrictMode><Gallery /></StrictMode>);
