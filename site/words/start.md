# Start

Cordwain needs React 19 and a bundler. It adds nothing else to an app.

## Set it up

```ts vite.config.ts
import { cordwain } from "cordwain/vite";

export default { plugins: [cordwain({ themeScript: true })] };
```

There are adapters for webpack, Next, esbuild, Rollup, Bun and Metro too, each under its own name, such as `cordwain/next`.

```tsx main.tsx
import "cordwain/styles.css";
import { createRoot } from "react-dom/client";
import { Button, style } from "cordwain";

createRoot(document.getElementById("root")!).render(
  <main {...style({ p: 24, bg: "base", color: "ink" })}>
    <Button variant="primary">Start</Button>
  </main>,
);
```

## Write a style

```tsx
<div {...style({ px: 12, bg: "raised", r: "md", w: { default: "100%", md: 320 } })} />
```

- A number is a pixel, a name is a token. `p: 12` is 12 px, `bg: "raised"` is a colour of the theme.
- A condition is a key of the value: `hover`, `focus`, `press`, `dark`, `touch`, `rtl`, `md`, `@>=400`. They can be nested.
- Later arguments win: `style(card, active && { border: "accent" })`.
- A mistake stops the build, with the place, what was probably meant, and a fix.

What is known while the app is built becomes plain CSS classes. A value that is only known in the browser becomes a variable on the element.

## Change a part

Every part takes `className` and `style`. What `style()` returns can be given on, and wins over the part's own:

```tsx
<Button {...style({ w: "100%" })}>Go on to pay</Button>
```

When you want another behaviour or another look altogether, `cordwain/logic` has what the parts do without how they look: `useMenu`, `useDialog`, `useListbox`, `useDrag` and more.

## For agents

[llms.txt](./llms.txt) lists every page. Each page has the same address ending in `.md`. `cordwain check --json` says what is wrong in a project, with a stable code and a fix.
