# Cordwain

Styles and components for the web and for phones, from one source. Typed objects compile to atomic CSS on the web and to frozen style tables on React Native, and a mistake stops the build with its file, line and fix. React 19 is the only peer, and nothing else is installed behind it.

Cordwain is fine leather, the material an app is made of. [Welt](https://github.com/metaforismo/welt) is the framework that holds one together. Each works without the other.

> Version 0.1, before its first release on npm. Until then, pack it from this repository as shown below.

## Start

```sh
git clone https://github.com/metaforismo/cordwain
cd cordwain && npm install
npm run build:wasm --workspace=cordwain   # the compiler: Rust with the target wasm32-unknown-unknown
npm run build
npm pack --workspace=cordwain             # cordwain-0.1.0.tgz, for `npm install` in your app
npm run site                              # every component in every state
```

```ts
// vite.config.ts
import { cordwain } from "cordwain/vite";
export default { plugins: [cordwain()] };
```

```tsx
// main.tsx
import "cordwain/styles.css";
import { createRoot } from "react-dom/client";
import { Button, style } from "cordwain";

createRoot(document.getElementById("root")!).render(
  <main {...style({ p: 24, bg: "base", color: { default: "ink", hover: "accent" } })}>
    <Button variant="primary">Start</Button>
  </main>,
);
```

There are adapters for Vite, webpack, Next.js, Metro, esbuild, Rollup and Bun. Without one, the same function works at run time with the same result.

## What is in the box

- **Styles.** A number is a pixel or a point, a name is a token, and a condition is a key of the value: `{ w: { default: "100%", md: 320 }, color: { hover: "accent" } }`. Later arguments win, the specific name wins over the general one, and conditions have a fixed order.
- **Themes.** `setTheme("dark")` changes one attribute and renders no component. `<Theme>` does the same for a part of the page. `cordwain theme` makes a whole theme from one to three colours and checks its contrast.
- **Components.** More than fifty, from buttons and fields to a data table, a command palette, date pickers and sheets that follow the finger. They keep focus, keyboard and screen reader behaviour, in both writing directions.
- **Motion.** Springs by duration and bounce that keep their speed when interrupted, and stay out of the way when a person asks for less motion.
- **Phones.** The same styles on React Native. Compiling 4,000 random styles for web and phone and comparing what they mean gives no difference. What a phone cannot draw is an error with the way around it, never dropped in silence.
- **Agents.** Every message has a code and a JSON form, `cordwain explain` says where a style comes from, and the documentation has a Markdown twin for each page.

The [package README](packages/cordwain/README.md) has the full grammar. [docs/look.md](docs/look.md) explains how the components look and why, [docs/ir.md](docs/ir.md) and [docs/host-tables.md](docs/host-tables.md) describe the compiled formats.

## Measured

On an Apple M3, 29 December 2026. Commands are in `bench/`.

| What | Result |
| --- | ---: |
| Run-time code when every style is static, web | 0 B |
| Compiler, one WebAssembly file | 372 KB gzip |
| 1,000 different styles for a phone, compiled tables | 9.7 KB gzip |
| Mounting 200 styled items on Hermes, against `StyleSheet.create` | 1.03 times |

The Hermes figures were taken on a busy machine, so read the ratio and not the milliseconds.

## Work on it

```sh
npm test                 # grammar, compiler parity, logic
npm run test:browser     # keyboard, touch, names, contrast and pictures in Chrome
npm run test:package     # installs the packed package in an empty project
cargo test --manifest-path crates/compiler/Cargo.toml
```

## License

MIT
