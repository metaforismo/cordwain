import { useState } from "react";
import { baseStyle, type Classes } from "../style";
import { useField } from "./field-context";
import { hidden, well } from "./look";
import { Tags } from "./tags";

export interface TagFieldProps extends Classes {
  /** The name, when no `Field` around it gives one. */
  readonly label?: string;
  readonly value: readonly string[];
  readonly onChange: (value: readonly string[]) => void;
  /** Says what is wrong with a new one, or nothing. */
  readonly check?: (tag: string) => string | null | undefined;
  readonly max?: number;
  readonly placeholder?: string;
  readonly disabled?: boolean;
  /** Sends the value with a form, once for each. */
  readonly name?: string;
}

/** Any words, one after the other. Enter or a comma ends one, and a pasted list becomes several. */
export function TagField({ label, value, onChange, check, max = Infinity, placeholder, disabled = false, name, className, style }: TagFieldProps) {
  const field = useField({ "aria-label": label });
  const [text, setText] = useState("");
  const [said, setSaid] = useState("");
  const [wrong, setWrong] = useState<string | null>(null);
  const add = (parts: readonly string[]) => {
    const next = [...value];
    const left: string[] = [];
    let problem: string | null = null;
    for (const part of parts.map((p) => p.trim()).filter(Boolean)) {
      if (next.some((t) => t.toLowerCase() === part.toLowerCase())) problem = `${part} is there already.`;
      else if (next.length >= max) problem = `No more than ${max}.`;
      else {
        const no = check?.(part);
        if (!no) {
          next.push(part);
          continue;
        }
        problem = no;
      }
      left.push(part);
    }
    // What could not be added stays in the field, to be put right.
    setText(left.join(", "));
    setWrong(problem);
    if (next.length > value.length) {
      onChange(next);
      setSaid(`${next.slice(value.length).join(", ")} added`);
    }
  };
  return (
    <span {...baseStyle({ display: "grid", gap: 5, minW: 0 }, { className, style })}>
      <span
        role="presentation"
        aria-invalid={wrong ? true : field["aria-invalid"]}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button,input")) return;
          e.preventDefault();
          e.currentTarget.querySelector("input")?.focus();
        }}
        {...baseStyle(well, { display: "flex", minH: "md", w: "100%", ps: value.length ? 4 : 7, pe: 4, cursor: disabled ? "not-allowed" : "text", opacity: disabled ? 0.5 : undefined })}
      >
        <Tags
          tags={value.map((t) => ({ key: t, label: t }))}
          disabled={disabled}
          onRemove={(i) => {
            onChange(value.filter((_, n) => n !== i));
            setSaid(`${value[i]} removed`);
          }}
        >
          <input
            type="text"
            {...field}
            aria-label={label}
            autoComplete="off"
            disabled={disabled}
            placeholder={value.length ? undefined : placeholder}
            value={text}
            onChange={(e) => {
              setWrong(null);
              const next = e.target.value;
              if (/[,;\n\t]/.test(next)) add(next.split(/[,;\n\t]/));
              else setText(next);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter" && text.trim()) {
                e.preventDefault();
                add([text]);
              } else if (e.key === "Backspace" && !text && value.length) {
                onChange(value.slice(0, -1));
                setSaid(`${value.at(-1)} removed`);
              }
            }}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData("text");
              if (!/[,;\n\t]/.test(pasted)) return;
              e.preventDefault();
              add((text + pasted).split(/[,;\n\t]/));
            }}
            onBlur={() => text.trim() && add([text])}
            {...baseStyle({ grow: 1, basis: `calc(${Math.max(value.length ? 1 : 12, text.length)}ch + 16px)`, w: 24, minW: 0, h: { default: 24, touch: 34 }, m: 0, py: 0, px: 4, border: 0, bg: "transparent", color: "ink", font: "inherit", text: "input", outline: "none", cursor: { disabled: "not-allowed" }, "::placeholder": { color: "ink-tertiary", opacity: 1 } })}
          />
        </Tags>
      </span>
      {name && value.map((v) => <input key={v} type="hidden" name={name} value={v} />)}
      <span role="alert" {...baseStyle({ display: wrong ? "block" : "none", text: "caption", color: "danger" })}>{wrong}</span>
      <span role="status" {...hidden}>{said}</span>
    </span>
  );
}
