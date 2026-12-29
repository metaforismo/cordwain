# Motion

What a hand moves follows the hand. It can be caught on its way, turned round and thrown. What the keyboard opens is there at once. With reduced motion everything is in its place at once, and you write nothing for it.

## In a style

```tsx
<div {...style({ translate: { default: "0 0", hover: "0 -2px" }, transition: "translate", duration: "fast", ease: "out" })} />
```

`duration` and `ease` are tokens. For a spring of your own, `springEase` gives both values:

```ts
import { springEase } from "cordwain/motion";

springEase({ duration: 0.35, bounce: 0.15 }); // { duration: "533ms", ease: "linear(0 0%, 0.038 3.1%, …)" }
```

`duration` is how long it feels, `bounce` how far it goes past the end: 0 not at all, 0.2 a little.

## Something that leaves

```tsx
import { Presence } from "cordwain/motion";

<Presence present={open}>
  <p {...style({ opacity: { default: 0, open: { default: 1, enter: 0 } }, transition: "opacity", duration: "base" })}>Saved</p>
</Presence>;
```

It stays until its transitions are over. When it comes back on the way, it turns round where it is.

## Something a finger moves

```tsx
import { Glide, useDrag } from "cordwain/motion";

const glide = useRef<Glide>(null);
const at = () => (glide.current ??= new Glide(() => [{ element: card.current, at: (x) => ({ transform: `translateX(${x}px)` }) }]));
const drag = useDrag({
  onStart: () => at().stop(),
  onMove: ({ dx }) => at().set(dx),
  onEnd: ({ vx }) => at().to(0, { velocity: vx, bounce: 0.2 }),
});
```

`Glide` gives the whole way to the browser at once, so it goes on smoothly while the page is busy. `Spring` does the same for what only a script can write, such as how far something is scrolled.
