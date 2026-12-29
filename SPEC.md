# Cordwain: specification

Styles and components for the web and for phones, from one source. Typed, compiled, with as little as possible left to do at run time. Written first for the coding agent that uses it, then for the person who reads the result.

Cordwain is fine leather: the material an app is made of. Its sister, Welt, is the app framework that holds one together. Each works without the other.

## What has to be true

1. **One grammar.** Typed objects. A number is a pixel or a point, a string is a token or a CSS keyword, a condition is a key of the value. No second syntax, no strings with their own language, no sigil and no silent guess.
2. **One meaning.** Every target gets the same intermediate form (IR). Compiled code, run-time code, web and native give the same result for the same source. This is tested with random styles, not claimed.
3. **A mistake stops the build**, with file, line, column, what was meant, and the same as JSON. Nothing is dropped in silence, on any target. A property a target does not have is an error there, with the way around it.
4. **Nothing to install behind it.** React is the only peer. No Babel, no PostCSS, no run-time packages. The compiler is one WebAssembly file that every bundler can load.
5. **Order never decides by accident.** Later arguments win, specific wins over general, conditions have a fixed order.
6. **Numbers are published, also the lost ones.** Each number with its command, machine and the version of what it is compared with.
7. **Small public surface that does not churn.** What is exported is documented, tested and in the manifest. Everything else is not exported.

## Parts

```
crates/compiler     Rust. Source text + config -> IR + rewritten source + CSS or native tables + diagnostics + source map.
packages/cordwain   The npm package. Subpaths: "." (components), "/style", "/logic", "/motion", "/theme", "/native",
                    "/vite", "/webpack", "/next", "/metro", "/esbuild", "/bun", "/mcp", "/styles.css"
packages/create     Templates, only what `cordwain init` writes into an existing project.
site/               Documentation and gallery, built with Welt when Welt can. Until then Vite.
bench/              Every published number, one command each.
test/               Browser suite, packed-package test, native suite, random parity suite.
```

### The compiler (Rust, `crates/compiler`)

- Parses with `oxc_parser` (one Rust dependency, MIT, compiled in; users install nothing). TypeScript's own parser is not used: it is slow and its JavaScript API goes away.
- Finds `style(...)`, `variants(...)`, `keyframes(...)`, `theme(...)` calls through their import, also `import * as c`, renamed imports and re-exports of the same project. Evaluates what is known when building: literals, constants of the module and of other modules (the plugin hands those in), spreads, ternaries, `&&`, template strings, arithmetic, token lookups. What is not known becomes a variable (web) or a slot (native). It never runs user code.
- IR: a list of `{ property, value, conditions[], priority }` for each call. Written down in `docs/ir.md`, versioned, printable with `cordwain explain --ir`.
- Back ends: `css` (atomic classes, one rule for one declaration), `native` (frozen style tables with slots), `host` (numbered tables that Welt's phone host loads once and reads in native code). Later `swiftui` and `compose` source.
- Flattening: `<Box {...style(...)}>`, `<Text …>` and components of the kit with nothing dynamic become the plain element.
- Output is deterministic: same input, same bytes, whatever the order of files. Incremental: a module is compiled again only when it, the config or a constant it read has changed, and the plugin tells the bundler that (this is what others get wrong with Metro).
- Limits on input: nesting, length and count are bounded. No panic on any text: fuzzed.
- Wrapped as wasm (`wasm32-unknown-unknown`, own small ABI, no wasm-bindgen output larger than needed) and as a native binary for the command line and for very large projects.

### Styles

```tsx
<div {...style({ px: 12, bg: "raised", r: "md", w: { default: "100%", md: 320 }, color: { hover: "accent" } })} />
<Box {...style(card, active && { border: "accent" }, props)} />

const button = variants({
  base: { r: "md", minH: 44 },
  size: { sm: { px: 10 }, md: { px: 14 } },
  tone: { plain: {}, danger: { bg: "danger", color: "onDanger" } },
  when: [{ size: "sm", tone: "danger", style: { fw: 600 } }],
  default: { size: "md", tone: "plain" },
});
<button {...style(button({ size, tone }), props)} />
```

The grammar, conditions and rules are the ones of the starting code (`packages/ui` of the simulator project, given in the brief): keep them. New on top: `variants` with slots, `keyframes`, `group`/`peer` names, `print`, `forcedColors`, `contrast`, `portrait`/`landscape`, `supports`, platform keys `web`, `native`, `ios`, `android`, colours in any CSS space with `mix(color, amount)` and `alpha(color, n)` that work on native too, fluid sizes `fluid(min, max)`, container units.

Coverage goal: every CSS property a browser in the baseline has, typed; on native every property the target can draw, the rest an error with a reason. The table of what works where is generated from the compiler and shipped as JSON.

### Themes and tokens

- Tokens for colour, space, size, radius, type, shadow, motion, layer. A theme changes one attribute; nothing renders again. Nested themes to any depth, on the web and on native.
- `cordwain theme` makes a full theme from one to three colours: a perceptual scale (OKLCH), light and dark, each text on each surface checked for contrast (WCAG 2 and APCA), and says what it had to move.
- Imports and exports the W3C design token format. Unused tokens and themes are left out of the CSS without being asked.
- Type: system faces first, `text` styles with size, line, tracking and weight that follow the reader's text size.

### Motion

One model: a spring with `duration` and `bounce`, or a curve with a duration, for the same `transition` value everywhere. Web: CSS transitions with `linear()` and the Web Animations API, off the main thread. Native: `Animated` with the native driver, or Welt's host. `Presence` for leaving. Gesture-driven values can be caught in flight and keep their speed. Reduced motion is on by default and needs no code.

### Components

Three layers, separate import paths: `/logic` (behaviour, no look), the components (look, made only from public parts), and `cordwain add button` which writes the source into the project for people who want to own it.

First list, each with web and native behaviour, keyboard, screen reader, touch, right to left, forced colours, long text and 200 % text:
Accordion, AlertDialog, Avatar, Badge, Breadcrumbs, Button, ButtonGroup, Calendar, Card, Carousel, Checkbox, Collapsible, ColorField, Combobox (one and many, async), CommandPalette, ContextMenu, DataTable (sort, filter, resize, pin, virtual, select), DateField, DatePicker, DateRangePicker, Dialog, DropZone, EmptyState, Field, Form (Standard Schema, first error focused, server errors), Grid, HoverCard, Icon, IconButton, Image, InputGroup, InputOTP, Kbd, Label, Link, List, Markdown (streaming, safe), Menu, Menubar, Meter, NavigationMenu, NumberField, Pagination, PasswordField, Popover, Progress, RadioGroup, RangeSlider, ScrollArea, SearchField, Segmented, Select (one and many), Separator, Sheet, Skeleton, Slider, Spinner, Splitter, Stack, StatusDot, Stepper, Switch, Table, Tabs, TagField, TextArea, TextField, TimeField, Toast, Toggle, ToggleGroup, Toolbar, Tooltip, Tree, VirtualList, VisuallyHidden.

On a phone, controls that the system has (switch, picker, date picker, menu, sheet, alert) are the system's when `look="system"`.

### For agents

- `cordwain check --json`: every diagnostic of the project, stable codes, a fix as text edits when there is one, `--fix`. Exit code 1 on errors. Under a second for 1,000 files.
- `cordwain explain src/App.tsx:12 --json`: what each property ends up as, which rule won, what lost, on which target.
- `cordwain manifest`: one JSON with every component, its props, parts, keys, roles, defaults and platforms. Generated from the source, tested against it.
- `cordwain mcp`: `find` (a component for a need), `read` (its page, short), `check`, `explain`, `tokens`, `render` (a picture and the accessibility tree of a snippet, through the simulator or an installed browser when there is one).
- `llms.txt` is an index under 2,000 tokens; every page also exists as Markdown under 1,500 tokens. One page for each thing, one version, no old names.
- `cordwain init` writes a short `AGENTS.md` block with this project's tokens and rules.

## Budgets, checked in CI

| | Goal | For comparison |
| --- | --- | --- |
| Run time for only static styles, web | 0 bytes | Tamagui core about 25-28 KB gzip |
| `style` at run time, without the compiler | under 9 KB gzip | |
| Button and List | under 5 KB gzip JS | |
| Compile, cold, 10,000 modules of 200 lines | under 3 s on an M3 | Tamagui with Metro: about 2 min, by its own page |
| Compile one module again | under 2 ms | about 12 ms |
| Mount 200 rich items, web | within 5 % of a hand-written class | Tamagui 0.57 ms, Tailwind 0.33 ms, by its page |
| Mount 200 rich items, React Native | within 5 % of `StyleSheet.create` | Tamagui 39.4 ms, Uniwind 4.7 ms, by Tamagui's page |
| Theme change | 0 renders | |
| Compiler wasm | under 1.5 MB, under 500 KB gzip | |

A goal is not a result. The README shows only what `bench/` measured.

## Order of work

1. Repository, compiler in Rust with the CSS back end, plugins, the starting components moved over with all their tests, parity suite. **First.**
2. Native back end and run time, native tests, Metro and Next.
3. The component list, look and behaviour, gallery.
4. Commands, manifest, MCP, documentation, benchmarks against Tailwind, Tamagui, Uniwind, inline styles.
5. Release checks: packed package in new apps (Vite, Next, Expo, Welt), Safari and Firefox, a screen reader pass, licence notices, security of the build plugin.
