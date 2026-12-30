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

## Where overlays open

With a `PortalHost` around the app, overlays share a stack. The host hides the screen beneath a modal layer from screen readers. Back and accessibility escape act on the top layer. The host draws layers above its children, so put app providers above it. For a context provided further down, register it once where it is created with `carryThroughPortals(MyContext)`. The compiler cannot detect an unregistered context.

Without a host, React Native opens a transparent `Modal` in place. This preserves local React contexts and lets Android deliver Back through the modal. The kit requests a translucent status bar. It dismisses the keyboard on entry and restores the previous field after exit. Pass the trigger ref to the overlay for screen reader focus to return.

Welt creates a local portal host inside a view when the app has none. That view cannot hide siblings outside its own tree. Use an app-wide host for modal isolation. The current adapter has no system back, keyboard dismissal, accessibility focus or escape API. The layer appears and disappears immediately.

## Sheet

```tsx
<Sheet open={open} onClose={() => setOpen(false)} title="Departure"
  stops={[320, 0.9]} at={stop} onAt={setStop}
  footer={<Button variant="primary" onClick={save}>Save</Button>}>
  <TextField label="Station" value={station} onChange={setStation} />
</Sheet>
```

A bottom sheet starts at the first stop. Give a fraction of the available sheet height, a number of points above one, or `"fit"` for the measured content (the default). `at` is a zero-based index into your array. Leave it out to let the sheet remember its own stop. The heading and footer stay in place unless together they take more than half the sheet height. Then all three sections scroll together. Use `side="start"` or `side="end"` with `width` for a side panel. A nested sheet scales its parent unless you set `scaleBehind={false}`.

A standalone native Modal blocks background touches even with `modal={false}`, so wrap the app in a `PortalHost` for a nonmodal sheet. Supply safe insets through the surrounding measured `SafeArea` or the host. Welt reports keyboard height but cannot restore the previous keyboard or move screen reader focus, and has no system Back handler.

## Dialog and AlertDialog

Give `Dialog` an `open` flag, `onClose`, a `title` and optional `description` and `footer`. Below 640 points it becomes a sheet when a kit input is mounted or the content exceeds half the screen height. Set `narrow="window"` or `narrow="sheet"` to choose. The field tree stays mounted through rotation. Centered dialogs and alerts fit the measured heading, body and footer up to the available height. Both titles start 20 points below the top edge.

Use `AlertDialog` for a question. Give it a description, a verb in `confirm` and an `onConfirm` that may return a promise. The cancel action receives initial accessibility focus. Outside taps do nothing. Set `danger` for destructive actions and `failed` to explain a rejection.

## ActionSheet

Pass `open`, `onClose`, `title` and an `items` array of actions with a label and an `onSelect` callback. Rows are at least 56 points high. The separate `cancel` action and a downward swipe dismiss the sheet.

## Menu and ContextMenu

Render the `Menu` trigger with the supplied props, including its ref. Give `items` a label and an `onSelect`, optional icon, hint, checked state, radio, danger or disabled flag. Nested items open a page with Back. Use `type="heading"` or `type="separator"` for groups. Shortcuts stay hidden. `ContextMenu` takes the same items, a label, optional preview and a child function for the long press target. On React Native the trigger is rendered again above the dimmed page. Keep the trigger render function free of side effects. Slide onto a row and let go to choose. Welt uses local layout coordinates and a second tap.

## Popover, HoverCard and Tooltip

`Popover` takes a label, trigger and content. Its child function receives a close callback. Below 640 points it opens a sheet unless you set `narrow="window"`. `HoverCard` opens after a hold or pointer delay. Floating cards and hints point to the trigger. Pass `arrow={false}` to hide the pointer. Give `Tooltip` a text hint and a child function. A hold shows the hint until 1.5 seconds after release on React Native. Welt lacks release events here, so tap outside to dismiss.

## Select and Combobox

Use `options` with a value, label and optional group, icon, hint or disabled flag. Pass `value` and `onChange`, or set `many` and use an array. `renderValue` draws the selected options. Select opens a menu through seven options, a sheet from eight and a search field from fifteen.

Combobox always opens a searchable sheet. Search stays above results while space permits. Pass `placeholder` to change the prompt and `empty` to add guidance below the unmatched query. On React Native group headings stick in scrolling sheets. Welt lacks sticky headers and pressed-state feedback. Pass an array or a loader receiving the query and an abort signal. A newer query cancels the last one. Supply `known` for preselected remote labels and `onCreate` to accept a new value.

## CommandPalette

Supply `open`, `onClose` and commands with an id, label and `run` callback. Optional groups and keywords aid browsing and search. Recent commands stay first while the palette is mounted. On hosts that deliver key events, use the arrows to move, Return to run and Escape to leave.

## Overlay motion

On React Native, reduced motion uses a 120 ms fade without zoom or slide. Welt presents and dismisses these overlays immediately because its adapter lacks completion callbacks for native transitions.

## Toaster

Mount one `Toaster` near the app root. Call `toast("Saved")` from anywhere. Pass an id to update a notice, or call `closeToast(id)` to dismiss it. The newest three show by default. Choose `place="top"` or swipe towards the bottom edge in the default layout. An action takes a label and a run callback. Errors stay until dismissed, even with a duration. When more than three are open, tap the stack on React Native to see all notices. Hidden clocks resume with their remaining time. Welt shows up to three in a column.

On React Native the clock pauses in the background and during a touch. Welt reports drags but has no foreground, touch-down or announcement API in this adapter. Both routes move notices inside the highest Cordwain overlay.

<!-- platforms:start -->
## Phone availability

Use `style` instead of `className` on phones.

| Component | Phone | Instead |
| --- | --- | --- |
| `Accordion` | Not built for the phone yet. | Use a Button for each heading and show the open section. |
| `Breadcrumbs` | Phones have no place for it. | Show the current title and a Back button. |
| `Calendar` | Not built for the phone yet. | Use a date input with a format hint. |
| `Carousel` | Not built for the phone yet. | Use a sideways ScrollArea. |
| `Collapsible` | Not built for the phone yet. | Use a Button to show or hide the content. |
| `ColorField` | Not built for the phone yet. | Use a TextField for the colour code. |
| `DataTable` | Not built for the phone yet. | Use FlatList from react-native with one Card per item. |
| `DateField` | Not built for the phone yet. | Use TextField and give the date format in hint. |
| `DatePicker` | Not built for the phone yet. | Use TextField and give the date format in hint. |
| `DateRangePicker` | Not built for the phone yet. | Use two TextField controls for the start and end dates. |
| `DropZone` | Phones have no files to drop. | Use a Button to open the app's file picker. |
| `Image` | Not built for the phone yet. | Use the image view from react-native. |
| `List` | Not built for the phone yet. | Use FlatList from react-native. |
| `Markdown` | Not built for the phone yet. | Write the content with Heading and Text. |
| `Menubar` | Phones have no place for it. | Use Toolbar for the main actions. |
| `NavigationMenu` | Phones have no place for it. | Use Link for each destination. |
| `Pagination` | Phones have no place for it. | Use a Button for each direction. |
| `Splitter` | Phones have no place for it. | Place the two sections in a Stack. |
| `Stepper` | Not built for the phone yet. | Use Progress and show the current step in a Heading. |
| `Table` | Not built for the phone yet. | Use FlatList from react-native with one Row per item. |
| `Tabs` | Not built for the phone yet. | Use Segmented and show the chosen part. |
| `TagField` | Not built for the phone yet. | Use TextField and show each tag in a Badge. |
| `TimeField` | Not built for the phone yet. | Use TextField with a time format hint. |
| `Tree` | Not built for the phone yet. | Use nested Stack views with a Button to expand each branch. |
| `VirtualList` | Not built for the phone yet. | Use FlatList from react-native. |
| `Area.name` | Native views do not submit HTML forms. | Keep the value in app state. |
| `Button.form` | The host cannot submit an HTML form. | Call the action in onClick. |
| `Checkbox.name` | Native views do not submit HTML forms. | Keep the value in app state. |
| `Combobox.name` | Native views do not submit HTML forms. | Keep the value in app state. |
| `Grid.as` | The host draws a native view. | Set role to describe the view. |
| `IconButton.tooltip` | The phone kit has no tooltip overlay. | Use label and shortcut for spoken help. |
| `Input.name` | Native views do not submit HTML forms. | Keep the value in app state. |
| `InputOTP.name` | Native views do not submit HTML forms. | Keep the value in app state. |
| `Link.rel` | The phone opens a URL without a browser opener. | Use external. |
| `NumberField.name` | Native views do not submit HTML forms. | Keep the value in app state. |
| `NumberField.pixelsPerStep` | There is no drag handle on phones. | Type or use the step buttons. |
| `RadioGroup.name` | Native views do not submit HTML forms. | Keep the value in app state. |
| `RangeSlider.name` | Native views do not submit HTML forms. | Keep the value in app state. |
| `Select.name` | Native views do not submit HTML forms. | Keep the value in app state. |
| `Slider.name` | Native views do not submit HTML forms. | Keep the value in app state. |
| `Stack.as` | The host draws a native view. | Set role to describe the view. |
| `Switch.name` | Native views do not submit HTML forms. | Keep the value in app state. |
<!-- platforms:end -->
