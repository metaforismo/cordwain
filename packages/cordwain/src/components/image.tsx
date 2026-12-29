import { useState, type ImgHTMLAttributes, type ReactNode } from "react";
import { baseStyle } from "../style";
import { ImageIcon } from "./icons";

export interface ImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "alt" | "width" | "height" | "placeholder"> {
  /** The address of the picture. */
  readonly src: string;
  /** What is to be seen. Empty for a picture that only decorates. */
  readonly alt: string;
  /** Width by height, as in `3 / 2`. Its place is kept until it is there. */
  readonly ratio?: number;
  /** Fill the place and lose the edges, or show all of it. */
  readonly fit?: "cover" | "contain";
  /** A colour or a tiny picture (`data:`) to see until then. */
  readonly until?: string;
  /** Seen at once when the page opens: loaded first instead of when it comes near. */
  readonly first?: boolean;
  /** Instead of the picture when it cannot be had. */
  readonly instead?: ReactNode;
}

/** A picture that keeps its place, and says what it was when it does not come. */
export function Image({ src, alt, ratio, fit = "cover", until, first = false, instead, onLoad, onError, className, style, ...rest }: ImageProps) {
  const [state, setState] = useState<{ readonly src: string; readonly is: "there" | "broken" } | null>(null);
  const is = state?.src === src ? state.is : "coming";
  const picture = until !== undefined && /^data:image\//.test(until);
  return (
    <span {...baseStyle({ position: "relative", display: "block", container: true, w: "100%", minW: 0, overflow: "hidden", bg: "well", r: "md", aspectRatio: ratio ?? "auto" }, until !== undefined && !picture && is !== "broken" && { style: { backgroundColor: until } }, { className, style })}>
      {picture && is === "coming" && <img src={until} alt="" aria-hidden="true" {...baseStyle({ position: "absolute", inset: 0, size: "100%", objectFit: fit, filter: "blur(12px)", scale: 1.08 })} />}
      {is === "broken" ? (
        <span role={alt ? "img" : undefined} aria-label={alt || undefined} {...baseStyle({ display: "grid", placeItems: "center", alignContent: "center", gap: 8, minH: ratio ? "100%" : 120, h: ratio ? "100%" : "auto", p: 12, color: "ink-tertiary", text: "caption", textAlign: "center", overflowWrap: "anywhere" })}>
          {instead ?? <><ImageIcon size={20} /><span {...baseStyle({ display: { default: "none", "@>=150": "block" }, maxH: "calc($text-caption-line * 3)", overflow: "hidden" })}>{alt}</span></>}
        </span>
      ) : (
        <img
          {...rest} src={src} alt={alt} loading={first ? "eager" : "lazy"} decoding="async" fetchPriority={first ? "high" : undefined} draggable={false}
          ref={(el) => {
            // Already in the cache: it was there before anyone listened.
            if (el?.complete && el.naturalWidth && is === "coming") setState({ src, is: "there" });
          }}
          onLoad={(e) => { setState({ src, is: "there" }); onLoad?.(e); }}
          onError={(e) => { setState({ src, is: "broken" }); onError?.(e); }}
          {...baseStyle({ position: "relative", display: "block", w: "100%", h: ratio ? "100%" : "auto", objectFit: fit, opacity: is === "there" ? 1 : 0, transition: "opacity", duration: "slow" })}
        />
      )}
    </span>
  );
}
