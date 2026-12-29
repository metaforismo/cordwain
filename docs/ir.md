# Cordwain Intermediate Representation (IR v1)

Version: `1` (`irVersion: 1`). Every compiler back end (`css`, and later `native`, `host`, `swiftui`, `compose`) consumes this IR. `cordwain explain <file>:<line> --ir [--json]` prints it directly.

## Wire Shapes

`compile_module` (WASM ABI with `emitIr: true`) returns top-level `atoms`, `keyframes`, `usedDeps`, `problems`, plus:

```json
{
  "ir": {
    "irVersion": 1,
    "file": "src/App.tsx",
    "target": "web",
    "calls": [ ... ]
  }
}
```

`cordwain explain <file>:<line> --json` returns:

```json
{
  "irVersion": 1,
  "file": "src/App.tsx",
  "target": "web",
  "line": 12,
  "calls": [ ... ],
  "diagnostics": [ ... ]
}
```

`cordwain explain <file>:<line> --ir` returns `{ "irVersion": 1, "file", "target", "calls" }`.

## Call IR

Each compiled `style(...)`, `baseStyle(...)`, `variants(...)`, or `keyframes(...)` call produces one `CallIR`:

```json
{
  "kind": "style",
  "origin": "app",
  "span": { "start": 42, "end": 98, "line": 3, "column": 12 },
  "entries": [ ... ]
}
```

Offsets `start` and `end` are UTF-16 code-unit offsets into the source text; `line` and `column` are 1-based. Keyframe declarations are also emitted as `KeyframeIR`: `{ "name": "ui-kf-1a2b3c", "body": "to{rotate:1turn}", "span": { ... } }`.

## Entry IR

Each declaration produced by evaluating a call is an `EntryIR`:

| Field | Type | Meaning |
| --- | --- | --- |
| `property` | `string` | Authored property name (`"px"`, `"bg"`, `"text"`, `"--row"`). |
| `longhand` | `string` | Canonical conflict key (`"ps"`, `"bg"`, `"fontSize"`, `"$row"`). Two styles conflict if and only if `(origin, pseudo, longhand, conditionKey)` match. |
| `cssProperties` | `string[]` | CSS property names emitted (`["padding-inline-start"]`, `["-webkit-user-select", "user-select"]`). |
| `pseudo` | `string` | `""` or a pseudo-element (`"::before"`, `"::after"`, `"::placeholder"`, `"::backdrop"`, `"::marker"`, `"::selection"`, `"::file-selector-button"`). |
| `conditions` | `ConditionIR[]` | Canonical conditions sorted by `name` for class identity and by `rank` for selector/at-rule order. |
| `priority` | `PriorityIR` | `{ origin: "base" \| "app", level: number, layer: number, order: string }`. |
| `value` | `ValueIR` | Static CSS value, dynamic variable/slot binding, or branch tree. |
| `span` | `SpanLoc` | UTF-16 `{ start, end, line, column }` of the authored property value. |
| `status` | `"active" \| "overridden"` | Whether this entry survives in the final output or was replaced. |
| `overriddenBy` | `OverrideIR \| null` | Present when `status === "overridden"`: `{ reason: "more-specific" \| "later-argument" \| "base-reset", property, layer, span }`. |

### `ConditionIR`

```json
{ "name": "hover", "rank": "0450000", "pseudo": ":where(:hover:not(:disabled,[aria-disabled=true]))", "ancestor": null, "at": "@media (hover:hover)", "platform": null }
```

### `ValueIR`

- Static: `{ "kind": "static", "raw": "12", "css": "12px", "className": "x-ps-12" }` (`raw` is always stringified)
- Dynamic: `{ "kind": "dynamic", "expression": "w", "variable": "--x-w", "mode": 1, "path": "control-", "sure": false, "className": "x-w-var" }`
  - `mode`: `0` colour, `1` length, `2` bare number or raw CSS, `3` text style part.
- Branch: `{ "kind": "branch", "test": "on", "yes": ValueIR | null, "no": ValueIR | null }`

## Precedence and Ordering

1. **Within one object**: higher `level` wins regardless of source order (`truncate: -1 < p/m/inset/size/gap/border/flex/text: 0 < px/py/mx/my/insetX/insetY/borderX/borderY: 1 < borderT/B/S/E: 2 < longhand: 9`).
2. **Across arguments**: later `layer` wins over earlier `layer`. A value (or `default` key) resets all prior conditions for that `(pseudo, longhand)`; an object without `default` overlays only the conditions it specifies.
3. **Between origins**: `app` (`x-`, selector `.cls:not(#_)`) always beats `base` (`u-`, selector `.cls.cls`).
4. **Across conditions**: fixed 7-digit `rank` order (weakest to strongest):
   - Platform keys (`05`–`06`): `web`, `native` (`05`), `ios`, `android` (`06`)
   - Direction & theme (`10`–`12`): `rtl`, `light`, `dark`
   - Media & container widths (`30`–`33`): `<N` (`30`, narrower higher), `>=N` / screens (`31`, wider higher), `@<N` (`32`, narrower higher), `@>=N` / `@screen` (`33`, wider higher)
   - Orientation, contrast, forced colours, supports (`35`–`39`): `portrait` (`35`), `landscape` (`36`), `contrast` (`37`), `forcedColors` (`38`), `supports(...)` (`39`)
   - Interaction & state (`43`–`56`): `touch` (`43`), `groupHover` / `groupHover/<name>` / `groupFocus/<name>` / `peerHover` / `peerHover/<name>` / `peerFocus` / `peerChecked` / `peerChecked/<name>` (`44`), `hover` (`45`), `within` (`46`), `focus` (`47`), `open` (`48`), `selected` (`49`), `checked` (`50`), `press` (`51`), `invalid` (`52`), `disabled` (`53`), `enter` (`54`), `reduced` (`55`), `print` (`56`)
   - `order` is the condition ranks sorted descending and joined by `.`.
5. **Platform keys**: `web`, `native`, `ios`, `android`. Recorded on `ConditionIR.platform`. Back ends keep entries matching their target (`web` for CSS; `native`/`ios`/`android` for native/host) and omit non-matching platform branches without error.

## Determinism

- All atoms emitted across a build are deduplicated by `className` (collision with differing rule is a hard error) and sorted by `(order, at.join(","), className)`.
- `@property` and `@keyframes` rules are deduplicated and sorted lexicographically before atomic rules.
- Identical source modules and config always produce byte-identical CSS regardless of module discovery or compilation order.

## Diagnostics

Every diagnostic carries:

```json
{
  "code": "CW003",
  "severity": "error",
  "file": "src/App.tsx",
  "start": 18,
  "end": 28,
  "line": 2,
  "column": 9,
  "endLine": 2,
  "endColumn": 19,
  "message": "bg: there is no colour \"acent\". Did you mean \"accent\"?",
  "suggestion": "accent",
  "fix": { "start": 20, "end": 27, "text": "\"accent\"" }
}
```

## Bounds

The compiler enforces hard limits on untrusted input and never panics:
- Max source file size: `4 MiB` (`4_194_304` bytes)
- Max AST recursion depth: `128`
- Max constant evaluation depth: `40`
- Max constant follow depth: `20`
- Max condition nesting depth: `6`
- Max constant lookup map entries: `24`
- Max properties per style object: `256`
- Max string value length: `2_048` bytes
