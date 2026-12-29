# Themes

A theme is a set of values under fixed names. Changing it changes one attribute on the page, and no part renders again.

```tsx
import { setTheme, Theme } from "cordwain";

setTheme("dark"); // or "light", "system", or a name of your own
<Theme name="dark">The night desk</Theme>; // for a part of the page
```

## Your own from one colour

```sh
cordwain theme "#0B5FA5" --out theme.json
```

The first colour is the accent. A second one is the thread, which marks where people are. A third is the ground. From these it makes light and dark, measures every text on every surface, and says what it had to move:

```
Moved accent in the light theme from #0A84FF to #0070DC, to carry its text.
light: 83 pairs measured, all can be read
```

Then give it to the plugin:

```ts vite.config.ts
import { cordwain } from "cordwain/vite";
import { defaultConfig } from "cordwain/style";
import theme from "./theme.json";

export default { plugins: [cordwain({ config: { ...defaultConfig, ...theme } })] };
```

## Check one

```sh
cordwain theme --check theme.json
```

It measures by WCAG 2 and by APCA, and ends with 1 when a text is too weak, so it can stand in a build.

## From and to a design tool

`--format tokens` writes the W3C design token format, and `--import tokens.json` reads it. What cannot be used is named with the reason.

## The colours and what they are for

| Name | For |
|:--|:--|
| `base`, `well`, `raised`, `overlay` | The page, what is sunk into it, what lies on it, what floats |
| `ink`, `ink-secondary`, `ink-tertiary` | Text, and text that matters less |
| `accent`, `on-accent` | The one thing to do next, whatever is on, and the text on it |
| `accent-ink` | Links and chosen words |
| `thread` | Where people are, and how far something has got. Never decoration |
| `line`, `line-strong`, `line-control` | Between groups, around things, around things to fill in |
| `success`, `warning`, `danger`, `info` | What they say |
