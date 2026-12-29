# The look

Cordwain is named after a trade: the cordwainer makes new shoes from new leather. The kit should feel like fine leather
worked by hand. Exact edges, quiet surfaces, one warm detail, and things that give a little under the finger. It never
shows leather. There is no grain, no brown texture and no stitching around boxes for decoration.

Everything below is a token in `packages/cordwain/src/style/config.ts`, so an app changes it without touching a component.

## Colour

| Token | Light | Dark | What it is for |
| --- | --- | --- | --- |
| `accent` | #531C26 | #7A2C35 | The one thing to do next, and whatever is switched on |
| `thread` | #B56A17 | #F1AF57 | Where you are, how far you are, and the focus |
| `base` | #F2EFF0 | #171113 | The page |
| `raised`, `overlay` | #FBF9FA, #FFFFFF | #21181B, #2C2226 | A card, then what floats above it |
| `control` | #EBE6E8 | #352A2E | What can be pressed |
| `ink` | #271A1E | #F2EDED | Text |

- **The accent is shell cordovan**, the dense oxblood leather that gave the trade its name. It is so dark that it reads
  almost as ink, which lets a screen have a strong main button without a bright patch.
- **The surfaces are neutral with a trace of the accent's hue**, about .006 of chroma in OKLCH. Grey next to oxblood looks
  green; this does not. They are not cream, so white photographs and tables stay white.
- **The thread is the only warm colour**, and it always answers the same question: where am I? Because it means
  something it is never used to decorate, and the focus ring has the same colour for the same reason.
- `accent-ink` is the accent as text. In the dark the accent itself is a fill that white text can be read on, and far too
  dark to be a link.
- `danger-fill` is apart from `danger` for the same reason. In the dark, a red that can be read as text is pink, and a
  pink button does not look like a warning.
- Text has 4.5 to 1 and lines around controls have 3 to 1 on every surface, the hovered and the chosen ones too.

## Depth

A thing is either cut into the surface or lies on it.

- `lip`: a cut edge, one pixel, under what can be pressed. Pressing takes the edge away and moves the thing down onto it.
- `groove`: a pixel of shade inside the top of what is filled in, and of tracks.
- `crease`: a fine line pressed in beside the edge, the way a shoemaker finishes a strap. Only the main button has it, so
  it can be found without reading.
- `float` and `dialog` are the only soft shadows, for what really is above the page. Cards have a line and no shadow.

## The seam

This is the one detail to remember. Thread shows where you are, and pricked holes show what is still to come.

A slider is sewn up to its thumb, and the rest of its track is holes. The current tab stands on five stitches or so. The
same seam says how far a file has got, which steps are done, which days are in a range and where a file may be dropped.
Nothing else is stitched. When there is no "here" and no "how far", there is no seam.

A stitch is 6 px long and 2 px thick, and the next one starts 9 px after it. The ends lean by 15 degrees, as they do when a hand
sews with two needles.

## Radius

A corner follows the size of the thing: a quarter of the height for what is pressed or filled in (28 px has 7, 34 has 9,
42 has 11). A box around such things has their radius plus its own padding, so the two curves run side by side. A round
end is only for what is round by nature: a knob, a switch, a portrait.

## Type

Titles are in Optima where there is one and in Candara on Windows. Both are humanist faces whose strokes swell
toward the ends, like something cut with a knife. Text and controls use the system's face, because it is the one that is hinted for
the screen, knows every script and costs no download. There are no web fonts in the kit.

Text is 14 px on 20, controls 13 px a little heavier, titles 20 and 34. On touch everything goes up to 16, since iOS
zooms into a smaller field.

## Icons

16 units square, 2 of them free on every side, a line of 1.5, ends cut straight and corners round. An icon with a
direction turns around when the text runs from right to left.

## Motion

Springs, short and nearly without overshoot. What a hand moves follows the hand, can be caught on its way and thrown. What
the keyboard opens is there at once. What opens comes from the thing that opened it, and leaves faster than it came. With
reduced motion everything is in its place at once.

A spring is said with a `duration` and a `bounce`, everywhere. After a hand lets go, the whole way is given to the browser
at once (`Glide`), so a sheet goes on smoothly while the page is busy with something else. A finger can still take it: where
it is at any moment is known from the clock. Only what a browser cannot move by itself, such as how far a carousel is
scrolled, is moved by a script (`Spring`). Neither bounces unless it was thrown.

## A theme of your own

`cordwain theme "#0A84FF"` makes a whole theme, light and dark, from the accent; a second colour is the thread, a third the
ground. The default theme is the recipe: how light each surface and each text is, and how strong. What is given stays as it
is wherever its text can be read, with white or with dark text, whichever moves it less. Every text is measured on every
surface with WCAG 2 (4.5, the main text 7) and with APCA (Lc 55 where most is read, 45 under a pointer), and every move is
said with its reason. A colour that can be read but is weak in another way, such as a pale yellow button on white, stays and
is remarked on: that is a decision for a person. `--check` measures a config, `--import` and `--format tokens` speak the W3C
token format.

## When the system decides the colours

With forced colours every surface is the system's. Gradients and shadows are gone, so nothing may depend on them. `accent`, `thread` and `focus` become the system's own colour for what is chosen, and a seam becomes one line of it. What is on or chosen gets a 2 px edge in that colour, not a fill: the system paints a plate behind text, and on a fill that looks like a mistake.

## Two other themes

They are there to prove that a theme is another workshop and not another dye. Neither changes a component.

- `fair` is loud: a market stall. Thick black lines, flat colours, shadows cut from paper, a spring that overshoots, and a
  seam of short fat stitches.
- `ledger` is severe: no corners, no shadow, almost no time. Black lines, one face, and an unbroken red line for where you are.

## The site

The front page is work, not a wall of parts: a booking, a desk at night, the settings of a phone, all of one railway that does not exist. Whoever comes can use them, then dye them. That says more than a sentence about themes, so there is no such sentence.

- One subject for every example, so a reader learns it once. The words are ones a person on a night train would read.
- A page starts with the part on its bench. The bench can be turned round and put into another theme, because that is what people fear will break.
- Do and do not are pictures of the real part. They cannot be used, so nobody mistakes them for the example.
- The code shown is cut out of the file that runs. It cannot be out of date.
- Props are rows, not a table: on a phone a third column has room for one word.
