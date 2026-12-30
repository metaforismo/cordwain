import { createContext, useContext, type ReactNode } from "react";
import { baseStyle } from "../style";
import { View } from "#platform";
import type { StyleInput } from "./host";
import { colorOf, useKit } from "./kit";
import { pieces } from "./path";

/** The ink of what an icon stands in, as `currentColor` is on the web. */
export const Ink = createContext<string | undefined>(undefined);
const ink = baseStyle({ color: "ink" });

export interface IconProps {
  readonly size?: number;
  /** A name, when the icon stands alone and says something. Without one it is hidden from screen readers. */
  readonly label?: string;
  /** Default: the ink of the text around it. */
  readonly color?: string;
  readonly style?: StyleInput;
  readonly testID?: string;
}

/** An icon of your own on a grid of 16. For more than one, use `makeIcon`. */
export function Icon({ path, flip = false, size = 16, label, color, style, testID }: IconProps & { /** The `d` of a path on a grid of 16. */ readonly path: string; /** Turns it round where people read from right to left. */ readonly flip?: boolean }): ReactNode {
  const env = useKit();
  const around = useContext(Ink);
  size *= Math.min(2, env.fontScale);
  const unit = size / 16;
  const width = 1.5 * unit;
  const stroke = color ?? around ?? colorOf(env, ink);
  return (
    <View
      testID={testID}
      pointerEvents="none"
      accessible={label !== undefined}
      role={label === undefined ? undefined : "img"}
      aria-label={label}
      aria-hidden={label === undefined ? true : undefined}
      style={[{ width: size, height: size }, flip && env.rtl ? { transform: [{ scaleX: -1 }] } : null, style]}
    >
      {pieces(path).map((p, i) => (
        <View
          key={i}
          style={{
            position: "absolute",
            // Not `start`: a path is not turned round by the direction of the text, except as a whole.
            left: p.x * unit - (p.length * unit + width * 0.7) / 2,
            top: p.y * unit - width / 2,
            width: p.length * unit + width * 0.7,
            height: width,
            borderRadius: width / 2,
            backgroundColor: stroke,
            transform: [{ rotate: `${p.angle}rad` }],
          }}
        />
      ))}
    </View>
  );
}

/** Makes an icon of the kit's own kind from a path on the 16 unit grid. `flip` turns it round where text runs from right to left. */
export function makeIcon(path: string, flip = false) {
  return function Drawn(props: IconProps) {
    return <Icon path={path} flip={flip} {...props} />;
  };
}

export const CheckIcon = /* @__PURE__ */ makeIcon("M3 8.4l3.4 3.4L13 4.6");
export const CrossIcon = /* @__PURE__ */ makeIcon("M4 4l8 8M12 4l-8 8");
export const MinusIcon = /* @__PURE__ */ makeIcon("M3.5 8h9");
export const PlusIcon = /* @__PURE__ */ makeIcon("M3 8h10M8 3v10");
export const DownIcon = /* @__PURE__ */ makeIcon("M4 6.2l4 4 4-4");
export const UpIcon = /* @__PURE__ */ makeIcon("M4 9.8l4-4 4 4");
export const UpDownIcon = /* @__PURE__ */ makeIcon("M4.9 6.1L8 3l3.1 3.1M4.9 9.9L8 13l3.1-3.1");
export const EndIcon = /* @__PURE__ */ makeIcon("M6.2 4l4 4-4 4", true);
export const StartIcon = /* @__PURE__ */ makeIcon("M9.8 4l-4 4 4 4", true);
export const SearchIcon = /* @__PURE__ */ makeIcon("M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM10.2 10.2l3.5 3.5");
export const WarnIcon = /* @__PURE__ */ makeIcon("M8 2.6l5.9 10.6H2.1zM8 6.4v3.3M8 10.8v1.4");
export const StopIcon = /* @__PURE__ */ makeIcon("M5.6 2.4h4.8l3.2 3.2v4.8l-3.2 3.2H5.6l-3.2-3.2V5.6zM8 4.9v3.7M8 9.9v1.4");
export const InfoIcon = /* @__PURE__ */ makeIcon("M8 13.7A5.7 5.7 0 1 0 8 2.3a5.7 5.7 0 0 0 0 11.4zM8 7.2v3.9M8 4.8v1.4");
export const SpinnerIcon = /* @__PURE__ */ makeIcon("M13.5 8A5.5 5.5 0 1 1 8 2.5");
export const CalendarIcon = /* @__PURE__ */ makeIcon("M2.7 4h10.6v9.3H2.7zM2.7 7h10.6M5.5 2v3.2M10.5 2v3.2");
export const ClockIcon = /* @__PURE__ */ makeIcon("M8 13.7A5.7 5.7 0 1 0 8 2.3a5.7 5.7 0 0 0 0 11.4zM8 4.7V8l2.4 1.7");
export const EyeIcon = /* @__PURE__ */ makeIcon("M1.8 8S4 3.8 8 3.8 14.2 8 14.2 8 12 12.2 8 12.2 1.8 8 1.8 8zM8 9.9a1.9 1.9 0 1 0 0-3.8 1.9 1.9 0 0 0 0 3.8z");
export const EyeOffIcon = /* @__PURE__ */ makeIcon("M6 4.1A6 6 0 0 1 8 3.8c4 0 6.2 4.2 6.2 4.2a10 10 0 0 1-1.9 2.4M10 11.9a6 6 0 0 1-2 .3C4 12.2 1.8 8 1.8 8a10 10 0 0 1 2-2.5M2.6 2.6l10.8 10.8");
export const MoreIcon = /* @__PURE__ */ makeIcon("M2.4 7.6h1.6v.8H2.4zM7.2 7.6h1.6v.8H7.2zM12 7.6h1.6v.8H12z");
export const MenuIcon = /* @__PURE__ */ makeIcon("M2.5 4.5h11M2.5 8h11M2.5 11.5h11");
export const UploadIcon = /* @__PURE__ */ makeIcon("M8 10.5V2.8M4.8 5.7L8 2.5l3.2 3.2M2.7 10v3.3h10.6V10");
export const FileIcon = /* @__PURE__ */ makeIcon("M3.7 2.2h5.4l3.2 3.2v8.4H3.7zM9 2.2v3.3h3.3");
export const FolderIcon = /* @__PURE__ */ makeIcon("M2.2 3.7h4.2l1.4 1.8h6v7.3H2.2z");
export const SettingsIcon = /* @__PURE__ */ makeIcon("M2.5 4.7h5M11 4.7h2.5M2.5 11.3H5M8.5 11.3h5M9.2 2.9v3.6M6.8 9.5v3.6");
export const HomeIcon = /* @__PURE__ */ makeIcon("M2.5 7.3L8 2.6l5.5 4.7v6h-4V9.4h-3v3.9h-4z");
export const PersonIcon = /* @__PURE__ */ makeIcon("M8 7.6A2.6 2.6 0 1 0 8 2.4a2.6 2.6 0 0 0 0 5.2zM2.8 13.7c.3-2.6 2.4-3.9 5.2-3.9s4.9 1.3 5.2 3.9");
export const BellIcon = /* @__PURE__ */ makeIcon("M4 11V6.7a4 4 0 0 1 8 0V11l1.2 1.1H2.8zM6.4 14h3.2");
export const FilterIcon = /* @__PURE__ */ makeIcon("M2.5 4h11M4.7 8h6.6M6.8 12h2.4");
export const PinIcon = /* @__PURE__ */ makeIcon("M5.3 2.7h5.4M6.3 2.7v4L4.2 9.3h7.6L9.7 6.7v-4M8 9.3v4.4");
export const LinkOutIcon = /* @__PURE__ */ makeIcon("M6.5 3.5H3v9.5h9.5V9.5M9 2.8h4.2V7M13 3L7.3 8.7", true);
export const ArrowUpIcon = /* @__PURE__ */ makeIcon("M8 13.3V3M4 7l4-4 4 4");
export const ArrowDownIcon = /* @__PURE__ */ makeIcon("M8 2.7V13M4 9l4 4 4-4");
export const ImageIcon = /* @__PURE__ */ makeIcon("M2.5 3h11v10h-11zM2.5 11l3.3-3.4 2.6 2.6 1.6-1.6 3.5 3.4M10.6 6.3h.1");
export const CopyIcon = /* @__PURE__ */ makeIcon("M5.5 5.5h8v8h-8zM10.5 5.5v-3h-8v8h3");
