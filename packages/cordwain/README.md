# Cordwain

Typed styles that compile to plain class names, themes that switch without a render, and React controls that behave like native ones. React 19 is the only peer dependency at run time.

## Start

```ts vite.config.ts
import { cordwain } from "cordwain/vite";
export default { plugins: [cordwain()] };
```

```tsx main.tsx
import "cordwain/styles.css";
import { createRoot } from "react-dom/client";
import { Button, style } from "cordwain";

createRoot(document.getElementById("root")!).render(
  <main {...style({ p: 24, bg: "base", color: { default: "ink", hover: "accent" } })}>
    <Button variant="primary">Start</Button>
  </main>,
);
```

`npm run site` shows every control in every state, in light, dark, and both side by side.

## Styles

```tsx
<div {...style({ px: 12, bg: "raised", r: "md", w: { default: "100%", md: 320 }, opacity: progress })} />
<div {...style(card, active && { border: "accent" }, { className, style })} />
```

- **A number is a pixel, a name is a token.** `p: 12` is 12 px, `p: "md"` is the token. Inside longer CSS a token is written `$space-md`.
- **Conditions are keys of a value**: `hover`, `focus`, `press`, `disabled`, `selected`, `checked`, `open`, `invalid`, `dark`, `light`, `rtl`, `touch`, `reduced`, `print`, `sm`…`xl`, `<640`, `>=900`, and `@md` or `@<400` for the nearest `container: true`. They nest: `{ hover: { default: "accent", dark: "ink" } }`.
- **Order never decides by accident.** Later arguments win over earlier ones. Inside one object the specific name wins over the general one, `ps` over `px` over `p`. When several conditions hold, a fixed order decides.
- **A value replaces, a condition adds.** `{ color: "ink" }` after `{ color: { hover: "accent" } }` removes the hover. `{ color: { hover: "accent" } }` after `{ color: "ink" }` keeps the ink.
- **Mistakes stop the build** with file, line, column, code, suggestion and fix. While developing, `data-style="src/App.tsx:12"` on the element says where its style is written.

What is known when the app is built becomes atomic CSS, and the call becomes a string. A value that is only known in the browser becomes a CSS variable on the element. When every style is static, no style run time ships with the app. Without a plugin the same function works at run time with the same result.

## Themes

`setTheme("dark")` changes one attribute on `<html>`. No component renders. `<Theme name="dark">` does the same for a part of the page, to any depth. `cordwain({ themeScript: true })` puts a line in the head that sets the saved theme before the first paint.

Your own tokens, with their names in the types:

```ts
// cordwain.config.ts
import { defaultConfig, defineConfig } from "cordwain/style";
export const config = defineConfig({ color: { ...defaultConfig.color, brand: ["#7A2E8E", "#D59BE4"] } });
declare module "cordwain/style" { interface Register { config: typeof config } }
// vite.config.ts: cordwain({ config })
```

## Subpaths

- `cordwain` — components and core exports
- `cordwain/style` — `style`, `baseStyle`, `variants`, `keyframes`, `defineConfig`
- `cordwain/logic` — headless behaviour hooks
- `cordwain/motion` — spring primitives
- `cordwain/theme` — `Theme`, `setTheme`, `useTheme`, `themeScript`, `themeCss`
- `cordwain/vite`, `cordwain/webpack`, `cordwain/next`, `cordwain/esbuild`, `cordwain/bun`, `cordwain/rollup`, `cordwain/metro` — bundler adapters
- `cordwain/native`, `cordwain/mcp` — native and agent entry points
- `cordwain/styles.css`, `cordwain/tokens.css` — prebuilt styles and tokens
