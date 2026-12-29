# Cordwain Host Style Tables (`CWHT` v1)

Shared binary contract between Cordwain's `host` compiler back end (`crates/compiler/src/host.rs`) and Welt's phone host (`welt/docs/protocol.md`, `hosts/ios`). Both sides read this file.

A `CWHT` v1 bundle is loaded **once** into the phone host at startup. After loading, a view binds a single `tableId` (`1..65535`, matching `styleId` in Welt Commit Protocol v1 `CREATE` / `UPDATE_PROPS`). Interactive states (`hover`, `press`, `focus`, `disabled`, `selected`, `checked`, `open`, `invalid`, `within`, `groupHover`, `peer*`), environment changes (Dark Mode, RTL, orientation, contrast, reduced motion, viewport/container breakpoints), and theme switches (including nested subtree themes) flip directly in native host code **without executing JavaScript or re-rendering React**.

All multi-byte integers and IEEE-754 floats are **little-endian**.

---

## 1. Compatibility with Welt Commit Protocol v1

Every style declaration inside a `CWHT` bundle is a verbatim **8-byte Welt Protocol v1 `StyleRecord`** (`welt/docs/protocol.md` Section 5):

| Bytes | Field | Type | Constraints |
| --- | --- | --- | --- |
| `0..2` | `propId` | `uint16` | `1..69` (`StylePropId` in `@welt/protocol`). |
| `2` | `tag` | `uint8` | `0`=Auto, `1`=Px (`f32`), `2`=Percent (`f32`), `3`=Enum (`u32`), `4`=ColorRgba32 (`u32`), `5`=Float (`f32`), `6`=Int (`i32`), `7`=SemanticColor (`u32`). |
| `3` | `flags` | `uint8` | Must be `0` in v1. |
| `4..8` | `value` | `u32 / i32 / f32` | Non-finite floats (`NaN`, `Infinity`) rejected; must be `0` when `tag == 0`. |

A table's `baseRecords` byte slice is byte-for-byte valid as the payload of Welt Commit Protocol v1 `OP_STYLE_TABLE` (`opcode = 7`, `targetSlot = 0`, `targetGen = 0`, `argA = tableId`, `argB = 0`).

---

## 2. Bundle Layout (`CWHT` v1)

```
+------------------------------------------+ offset 0
| Header (24 bytes)                        |
+------------------------------------------+ offset 24
| Theme Directory (themeCount entries)     |
+------------------------------------------+
| Style Tables (tableCount entries)        |
+------------------------------------------+ offset totalBytes
```

### Header (24 bytes)

| Offset | Field | Type | Constraints |
| --- | --- | --- | --- |
| `0..4` | `magic` | `uint32` | Must equal `0x54485743` (`"CWHT"`). |
| `4..8` | `version` | `uint32` | Must equal `1`. |
| `8..12` | `flags` | `uint32` | Must be `0` in v1. |
| `12..16` | `themeCount` | `uint32` | `>= 2` (`0` = `light`, `1` = `dark`, `2..N` = named themes). |
| `16..20` | `tableCount` | `uint32` | `0..65535`. |
| `20..24` | `totalBytes` | `uint32` | Must equal `buffer.byteLength`. |

### Theme Directory Entry (4-byte aligned)

| Offset | Field | Type | Meaning |
| --- | --- | --- | --- |
| `0..2` | `themeId` | `uint16` | Sequential theme ID (`0` = default light, `1` = default dark, `2..N` = named theme). |
| `2` | `scheme` | `uint8` | `0` = light, `1` = dark. |
| `3` | `nameLen` | `uint8` | UTF-8 byte length of theme name. |
| `4..` | `name` | `uint8[nameLen]` | Valid UTF-8 theme name, zero-padded to a 4-byte boundary. |

### Table Entry

Each table starts with a **16-byte header**:

| Offset | Field | Type | Meaning |
| --- | --- | --- | --- |
| `0..2` | `tableId` | `uint16` | `1..65535`. Bound by a view's `styleId` in `CREATE` / `UPDATE_PROPS`. |
| `2..4` | `variantCount` | `uint16` | Number of conditional/theme delta variants following `baseRecords`. |
| `4..6` | `baseRecordCount` | `uint16` | Number of 8-byte base `StyleRecord`s. |
| `6..8` | `flags` | `uint16` | Bit `0`: `minHeight` scales with `max(1, fontScale)`. Bit `1`: native state transition enabled. |
| `8..12` | `depsMask` | `uint32` | Reactive dependency bitmask (same bits as Cordwain native runtime). |
| `12..14` | `motionDurationMs` | `uint16` | Native transition duration in milliseconds (`0` = immediate). |
| `14..16` | `motionBounceQ8` | `int16` | Fixed-point spring bounce (`bounce * 256`), or `-32768` (`0x8000`) for standard ease-out curve. |

Followed by:
1. `baseRecords`: `baseRecordCount x 8` bytes (LTR, default light theme).
2. `variants`: `variantCount` variant entries sorted **ascending by `rank`** (weakest first, strongest last).

### Variant Entry

Each variant starts with a **20-byte header**:

| Offset | Field | Type | Meaning |
| --- | --- | --- | --- |
| `0..2` | `stateMask` | `uint16` | Required view/group/peer state bits (all set bits must be active). |
| `2..4` | `envMask` | `uint16` | Required environment bits (all set bits must be active). |
| `4..6` | `minWidth` | `uint16` | Inclusive minimum width in points (`0` = no lower bound). |
| `6..8` | `maxWidth` | `uint16` | Exclusive maximum width in points (`0` = no upper bound). |
| `8..10` | `themeId` | `uint16` | Required theme ID, or `0xFFFF` (`THEME_ANY`) to match any theme. |
| `10..12` | `variantFlags` | `uint16` | Bit `0`: width query measures enclosing container width instead of viewport width. |
| `12..16` | `rank` | `uint32` | Canonical IR precedence rank (same ordering as `docs/ir.md`). |
| `16..18` | `recordCount` | `uint16` | Number of 8-byte delta `StyleRecord`s. |
| `18..20` | `reserved` | `uint16` | Must be `0`. |

Followed by `recordCount x 8` bytes of `StyleRecord`s.

---

## 3. State and Environment Bitmasks

### `stateMask` (`uint16`)

| Bit | Mask | Condition | Native Host Source |
| --- | --- | --- | --- |
| 0 | `0x0001` | `hover` | `UIHoverGestureRecognizer` (iPadOS/macOS) / Android `MotionEvent.ACTION_HOVER_*` |
| 1 | `0x0002` | `press` | Touch tracking / `UIControl.isHighlighted` / `WeltPressableView` |
| 2 | `0x0004` | `focus` | First responder / `UIFocusSystem` / Android view focus |
| 3 | `0x0008` | `disabled` | `isUserInteractionEnabled == false` / `disabled` prop |
| 4 | `0x0010` | `selected` | `selected` / `aria-selected` prop |
| 5 | `0x0020` | `checked` | `checked` / `value` on toggle controls |
| 6 | `0x0040` | `open` | `open` / `expanded` state |
| 7 | `0x0080` | `invalid` | `invalid` prop |
| 8 | `0x0100` | `within` | Descendant holds focus |
| 9 | `0x0200` | `groupHover` | Enclosing group container is hovered/focused |
| 10 | `0x0400` | `peerHover` | Preceding peer sibling is hovered |
| 11 | `0x0800` | `peerFocus` | Preceding peer sibling is focused |
| 12 | `0x1000` | `peerChecked` | Preceding peer sibling is checked |
| 13 | `0x2000` | `enter` | First frame after mount (clears after mount transaction) |

### `envMask` (`uint16`)

| Bit | Mask | Condition |
| --- | --- | --- |
| 0 | `0x0001` | `light` |
| 1 | `0x0002` | `dark` |
| 2 | `0x0004` | `rtl` |
| 3 | `0x0008` | `portrait` |
| 4 | `0x0010` | `landscape` |
| 5 | `0x0020` | `contrast` |
| 6 | `0x0040` | `reduced` |
| 7 | `0x0080` | `touch` |
| 8 | `0x0100` | `ios` |
| 9 | `0x0200` | `android` |

---

## 4. Native Evaluation Algorithm (Zero JS)

Given a view bound to `tableId` with effective `themeId` (inheriting from the nearest ancestor with a subtree theme override, or the root host theme), `stateBits`, `envBits`, `viewportWidth`, `containerWidth`, and `fontScale`:

1. Start with a map initialized from `table.baseRecords`.
2. For each `variant` in `table.variants` (already sorted ascending by `rank`):
   - Check `(stateBits & variant.stateMask) == variant.stateMask`.
   - Check `(envBits & variant.envMask) == variant.envMask`.
   - Check `variant.themeId == 0xFFFF || variant.themeId == themeId`.
   - Let `w = (variant.variantFlags & 1) != 0 ? containerWidth : viewportWidth`.
   - Check `variant.minWidth == 0 || w >= variant.minWidth`.
   - Check `variant.maxWidth == 0 || w < variant.maxWidth`.
   - If all checks pass, write each `StyleRecord` in `variant.records` into the map by `propId` (overwriting earlier records).
3. If `(table.flags & 1) != 0` and `fontScale > 1.0`, scale `StylePropId.minHeight` (`15`, `TAG_PX`) by `fontScale`.
4. If `(table.flags & 2) != 0` and `(envBits & HOST_ENV_REDUCED) == 0`, animate visual record changes using native CoreAnimation / spring physics (`motionDurationMs`, `motionBounceQ8`) off the JS thread.
5. Apply the resolved records directly to the layout node and platform view.

---

## 5. Theme Changes Without Re-Rendering

- **Root theme switch**: host updates `rootThemeId` (and updates `HOST_ENV_LIGHT` / `HOST_ENV_DARK` from the Theme Directory entry) and re-evaluates views whose table has `depsMask & (DEP_THEME | DEP_SCHEME) != 0`. Zero JS calls, zero React renders.
- **Nested subtree theme**: `<Theme name="brand">` sets a single integer prop `themeId` on its host `View` container. Descendant views resolve their effective `themeId` by walking up to the nearest ancestor with a non-default `themeId` — to arbitrary nesting depth — with zero JS style recomputation.
