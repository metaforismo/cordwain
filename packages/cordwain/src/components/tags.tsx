import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { baseStyle } from "../style";
import { isRtl } from "../logic/dom";
import { CrossIcon } from "./icons";
import { focusRing } from "./look";

export interface Tag {
  readonly key: string;
  readonly label: string;
  readonly icon?: ReactNode;
}
interface TagsProps {
  readonly tags: readonly Tag[];
  readonly onRemove: (index: number) => void;
  readonly disabled: boolean;
  /** The field after the tags. */
  readonly children: ReactNode;
}

/**
 * Chosen things in front of the place where the next one is typed. From an empty field the arrow key goes back into them,
 * and Delete or Backspace takes one out.
 */
export function Tags({ tags, onRemove, disabled, children }: TagsProps) {
  const box = useRef<HTMLSpanElement>(null);
  const buttons = () => [...(box.current?.querySelectorAll<HTMLElement>("[data-tag]") ?? [])];
  const field = () => box.current?.querySelector("input");
  const take = (index: number) => {
    onRemove(index);
    // The next one takes its place, and with it the focus.
    requestAnimationFrame(() => (buttons()[Math.min(index, buttons().length - 1)] ?? field())?.focus());
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const el = e.target as HTMLElement;
    const [back, on] = isRtl(e.currentTarget) ? ["ArrowRight", "ArrowLeft"] : ["ArrowLeft", "ArrowRight"];
    const all = buttons();
    if (el instanceof HTMLInputElement) {
      if (e.key !== back || el.selectionStart !== 0 || el.selectionEnd !== 0 || !all.length) return;
      e.preventDefault();
      all.at(-1)!.focus();
      return;
    }
    const at = all.indexOf(el);
    if (at < 0) return;
    if (e.key === back) all[Math.max(0, at - 1)]!.focus();
    else if (e.key === on) (all[at + 1] ?? field())?.focus();
    else if (e.key === "Home") all[0]!.focus();
    else if (e.key === "End") field()?.focus();
    else if (e.key === "Delete" || e.key === "Backspace") take(at);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <span ref={box} onKeyDown={onKeyDown} {...baseStyle({ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4, grow: 1, minW: 0, py: 4 })}>
      {tags.map((t, i) => (
        <button
          key={t.key}
          type="button"
          data-tag=""
          tabIndex={-1}
          disabled={disabled}
          aria-label={`${t.label}, remove`}
          // A press on the word only goes there. The cross takes it out, and so does Enter.
          onClick={(e) => (e.detail === 0 || (e.target as Element).closest("[data-cross]")) && take(i)}
          {...baseStyle(focusRing, {
            display: "inline-flex", alignItems: "center", gap: 5, minW: 0, maxW: "100%", h: { default: 24, touch: 34 }, m: 0, ps: 8, pe: 4, py: 0, r: "calc($radius-md * .67)", border: "edge line", bg: { default: "control", hover: "control-hover" }, color: "ink", font: "inherit", text: "label",
            cursor: { default: "pointer", disabled: "not-allowed" }, outlineOffset: { focus: 0 },
          })}
        >
          {t.icon}
          <span {...baseStyle({ truncate: true })}>{t.label}</span>
          <span data-cross="" {...baseStyle({ display: "grid", placeItems: "center", alignSelf: "stretch", w: { default: 18, touch: 28 }, me: -3, color: { default: "ink-tertiary", hover: "ink" }, shrink: 0 })}><CrossIcon size={12} /></span>
        </button>
      ))}
      {children}
    </span>
  );
}
