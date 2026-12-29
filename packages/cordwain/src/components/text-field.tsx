import { useState, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import { baseStyle } from "../style";
import { Field, type FieldBase } from "./field";
import { IconButton } from "./icon-button";
import { CrossIcon, EyeIcon, EyeOffIcon, SearchIcon } from "./icons";
import { Area, Input, InputGroup, type AreaProps, type InputProps } from "./input";
import { hidden } from "./look";

type Native = Omit<InputProps, "className" | "style">;

export interface TextFieldProps extends FieldBase, Native {
  /** Before the text: an icon, "https://". */
  readonly start?: ReactNode;
  /** After it: a unit, a button. */
  readonly end?: ReactNode;
  /** How many characters there may be. More can be typed, and the counter says how many too many. */
  readonly limit?: number;
}

/** A counter that a screen reader hears only when it matters. */
function counted(length: number, limit: number | undefined, error: string | null | undefined) {
  if (limit === undefined) return { error, count: undefined };
  const over = length - limit;
  return {
    error: error ?? (over > 0 ? `${over} ${over === 1 ? "character" : "characters"} too many.` : undefined),
    count: <span {...baseStyle({ fontVariantNumeric: "tabular-nums", color: over > 0 ? "danger" : "ink-tertiary" })}><bdi>{length} of {limit}</bdi></span>,
  };
}

/** One line of text with its name. */
export function TextField({ label, hideLabel, hint, error, optional, aside, className, style, start, end, limit, ...rest }: TextFieldProps) {
  const count = counted([...rest.value].length, limit, error);
  const input = <Input {...rest} />;
  return (
    <Field {...{ label, hideLabel, hint, optional, className, style }} error={count.error} aside={aside ?? count.count} required={rest.required}>
      {start === undefined && end === undefined ? input : <InputGroup start={start} end={end} disabled={rest.disabled}>{input}</InputGroup>}
    </Field>
  );
}

export interface TextAreaProps extends FieldBase, Omit<AreaProps, "className" | "style"> {
  /** The most letters. It is said how many are left. */
  readonly limit?: number;
}

/** Several lines of text with their name. It grows while someone writes. */
export function TextArea({ label, hideLabel, hint, error, optional, aside, className, style, limit, ...rest }: TextAreaProps) {
  const count = counted([...rest.value].length, limit, error);
  return (
    <Field {...{ label, hideLabel, hint, optional, className, style }} error={count.error} aside={aside ?? count.count} required={rest.required}>
      <Area {...rest} />
    </Field>
  );
}

export interface PasswordFieldProps extends FieldBase, Omit<Native, "type"> {
  /** A new password, so that a password manager offers to make one. */
  readonly fresh?: boolean;
}

/** A password. It can be looked at, and it says when Caps Lock is on. */
export function PasswordField({ label, hideLabel, hint, error, optional, aside, className, style, fresh = false, onKeyDown, onKeyUp, onBlur, ...rest }: PasswordFieldProps) {
  const [seen, setSeen] = useState(false);
  const [caps, setCaps] = useState(false);
  const look = (e: KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState("CapsLock"));
  return (
    <Field {...{ label, hideLabel, error, optional, aside, className, style }} hint={caps ? "Caps Lock is on." : hint} required={rest.required}>
      <InputGroup
        disabled={rest.disabled}
        end={
          <IconButton size="sm" label={seen ? "Hide password" : "Show password"} tooltip={false} disabled={rest.disabled} onClick={() => setSeen(!seen)}>
            {seen ? <EyeOffIcon /> : <EyeIcon />}
          </IconButton>
        }
      >
        <Input
          autoComplete={fresh ? "new-password" : "current-password"}
          autoCapitalize="off"
          spellCheck={false}
          {...rest}
          type={seen ? "text" : "password"}
          onKeyDown={(e) => {
            look(e);
            // A browser remembers what a text field is sent with.
            if (e.key === "Enter") setSeen(false);
            onKeyDown?.(e);
          }}
          onKeyUp={(e) => (look(e), onKeyUp?.(e))}
          onBlur={(e: FocusEvent<HTMLInputElement>) => (setCaps(false), onBlur?.(e))}
        />
      </InputGroup>
    </Field>
  );
}

export interface SearchFieldProps extends Omit<FieldBase, "error" | "optional">, Omit<Native, "type"> {
  /** On Enter. */
  readonly onSearch?: (value: string) => void;
  /** How many were found: read out once the typing stops. */
  readonly found?: number;
}

/** Text to look for. Escape empties it first, and only then does what Escape does around it. */
export function SearchField({ label, hideLabel = true, hint, aside, className, style, onSearch, found, onKeyDown, ...rest }: SearchFieldProps) {
  const { value, onChange } = rest;
  return (
    <Field {...{ label, hideLabel, hint, aside, className, style }}>
      <InputGroup
        disabled={rest.disabled}
        start={<SearchIcon />}
        end={value && !rest.disabled ? (
          <IconButton size="sm" label="Clear" tooltip={false} tabIndex={-1} onClick={(e) => {
            onChange("");
            e.currentTarget.closest("[role=presentation]")?.querySelector("input")?.focus();
          }}>
            <CrossIcon />
          </IconButton>
        ) : undefined}
      >
        <Input
          role="searchbox"
          enterKeyHint="search"
          autoComplete="off"
          placeholder={label}
          {...rest}
          data-takes-escape={value ? "" : undefined}
          onKeyDown={(e) => {
            onKeyDown?.(e);
            if (e.defaultPrevented || e.nativeEvent.isComposing) return;
            if (e.key === "Escape" && value) {
              e.preventDefault();
              e.stopPropagation();
              onChange("");
            } else if (e.key === "Enter" && onSearch) {
              e.preventDefault();
              onSearch(value);
            }
          }}
        />
      </InputGroup>
      {found !== undefined && <span role="status" {...hidden}>{value ? `${found} found` : ""}</span>}
    </Field>
  );
}
