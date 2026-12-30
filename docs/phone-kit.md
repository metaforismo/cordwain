# Write a phone component

Put the component in `packages/cordwain/src/kit-native`. Use the web component’s name and props. Import host views from `#platform`. The app’s build selects React Native or Welt.

## A note below a field

This example takes a message and an optional test ID. The text wraps as it grows.

```tsx
import { baseStyle } from "../style";
import { Text } from "#platform";
import { paint, useKit } from "./kit";

const note = baseStyle({ text: "body", color: "ink-secondary", textAlign: "start" });

interface NoteProps {
  /** The message to read. */
  children: string;
  /** Identifies this note in a test. */
  testID?: string;
}

export function Note({ children, testID }: NoteProps) {
  const env = useKit();
  return <Text testID={testID} style={paint(env, 0, note)}>{children}</Text>;
}
```

The build folds touch sizes into the style table. Call `useKit()` once to follow the current theme and phone settings. React Native scales the text. Leave its size in points.

Pass state bits as the second argument to `paint`. Zero means no active states. For a control, combine bits such as `PRESS | FOCUS`. Later styles override earlier ones. Use `colorOf(env, style)` for a host prop that takes a single colour.

## Five things the kit build refuses

1. Styles that need runtime subscriptions, merging or state helpers. Keep `baseStyle` calls at file scope.
2. Slots for values known only at render time. Choose between constants for fixed variants.
3. Fluid values (`fluid`). Give the style a fixed size.
4. Viewport units (`vp`). Let the parent lay out the view.
5. Dynamic font scaling instructions (`font`). Use a text preset.

## Test the host tree

Write a test in `test/native/kit-*.test.tsx`. Import `./kit-setup` first. Load the component with `await import(...)` so the test uses the same compiler as the build. Call `setup()` from `./kit-utils`. Render `h(Note, { testID: "note" }, "Platform four")`. Find the node with `tree.findByTestID("note")`. Check its words with `textOf` and its resolved style with `styleOf`.

Use `tree.act` to change the theme, direction, text scale and reduced motion. For controls, check the spoken role and state. Press once and count the calls. Repeat while disabled and busy. Unmount during motion. Run `bun test test/native`.

Welt uses a view for modals and safe areas. Its loop stays still. It has no external link opener here. Mount a `PortalHost` to follow environment changes.
