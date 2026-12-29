import { useRef, type ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { sizeOf, useFiles, type FilesOptions } from "../logic/files";
import { Button } from "./button";
import { useField } from "./field-context";
import { IconButton } from "./icon-button";
import { CrossIcon, FileIcon, UploadIcon, WarnIcon } from "./icons";
import { hidden, pricked, sewn } from "./look";

export interface DropFile {
  readonly id: string;
  readonly name: string;
  readonly size?: number;
  /** How far it has got, 0 to 1. Without it the file is there. */
  readonly progress?: number;
  readonly error?: string;
}
export interface DropZoneProps extends FilesOptions, Classes {
  /** The name, when no `Field` around it gives one. */
  readonly label?: string;
  /** What to do, in a few words. */
  readonly children?: ReactNode;
  /** The words on the button. */
  readonly button?: string;
  /** Kinds and sizes, in words. */
  readonly hint?: ReactNode;
  /** Files that are there or on their way. */
  readonly files?: readonly DropFile[];
  /** Gives each file a button that takes it away. */
  readonly onRemove?: (id: string) => void;
}

/** A place to put files. They can be dropped, pasted, or chosen with the button. */
export function DropZone({ label, children, button, hint, files = [], onRemove, className, style, ...options }: DropZoneProps) {
  const { many = false, accept, disabled = false } = options;
  const input = useRef<HTMLInputElement>(null);
  const field = useField({ "aria-label": label });
  const drop = useFiles(options);
  const invalid = field["aria-invalid"];
  return (
    <div {...baseStyle({ display: "grid", gap: 8, minW: 0 }, { className, style })}>
      <div
        role="group"
        aria-label={label}
        aria-labelledby={field["aria-labelledby"]}
        {...drop.zoneProps}
        {...baseStyle({
          position: "relative", display: "grid", justifyItems: "center", gap: 6, px: 24, py: 26, r: "lg", bg: drop.over ? "selected" : "well", shadow: "groove", border: invalid ? "edge danger" : "edge transparent", textAlign: "center", color: "ink-secondary", opacity: disabled ? 0.5 : undefined, transition: "background-color", duration: "fast",
          // The holes are pricked already. A file above them brings the thread.
          "::before": { content: '""', position: "absolute", inset: 6, r: "calc($radius-lg - 6px)", border: drop.over ? "seam dashed thread" : "1.5px dotted line-control", pointerEvents: "none" },
        })}
      >
        <span {...baseStyle({ color: drop.over ? "thread" : "ink-tertiary", translate: drop.over ? { default: "0 -3px", reduced: "0 0" } : "0 0", transition: "translate", duration: "base", ease: "spring" })}><UploadIcon size={24} /></span>
        <span {...baseStyle({ text: "strong", color: "ink", overflowWrap: "anywhere" })}>{drop.over ? "Let go to add" : (children ?? (many ? "Drop files here" : "Drop a file here"))}</span>
        {hint && <span {...baseStyle({ text: "caption", color: "ink-secondary" })}>{hint}</span>}
        <Button id={field.id} aria-describedby={field["aria-describedby"]} disabled={disabled} onClick={() => input.current?.click()} {...baseStyle({ mt: 8 })}>{button ?? (many ? "Choose files" : "Choose a file")}</Button>
        <input ref={input} type="file" tabIndex={-1} aria-hidden="true" accept={accept} multiple={many} disabled={disabled} onChange={(e) => (drop.take(e.target.files), (e.target.value = ""))} {...hidden} />
      </div>
      <div role="alert" {...baseStyle({ display: drop.refused.length ? "grid" : "none", gap: 4, text: "caption", color: "danger" })}>
        {drop.refused.map(({ file, why }, i) => (
          <span key={i} {...baseStyle({ display: "flex", gap: 5, minW: 0 })}><WarnIcon /><span {...baseStyle({ minW: 0, overflowWrap: "anywhere" })}>{file.name}: {why}</span></span>
        ))}
      </div>
      {files.length > 0 && (
        <ul {...baseStyle({ display: "grid", gap: 6, m: 0, p: 0, listStyle: "none" })}>
          {files.map((f) => <Line key={f.id} file={f} onRemove={onRemove} disabled={disabled} />)}
        </ul>
      )}
    </div>
  );
}

function Line({ file, onRemove, disabled }: { readonly file: DropFile; readonly onRemove: ((id: string) => void) | undefined; readonly disabled: boolean }) {
  const { id, name, size, progress, error } = file;
  const going = progress !== undefined && progress < 1 && !error;
  return (
    <li {...baseStyle({ position: "relative", display: "flex", alignItems: "center", gap: 10, minH: 44, minW: 0, ps: 12, pe: 6, py: 4, r: "md", bg: "raised", border: error ? "edge danger" : "edge line" })}>
      <span {...baseStyle({ color: error ? "danger" : "ink-tertiary" })}>{error ? <WarnIcon /> : <FileIcon />}</span>
      <span {...baseStyle({ grow: 1, minW: 0 })}>
        <span {...baseStyle({ display: "block", truncate: true })} title={name}>{name}</span>
        {going ? (
          <span role="progressbar" aria-label={name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} {...baseStyle(pricked, { display: "block", h: "$width-seam", my: 7 })}>
            <span {...baseStyle(sewn, { display: "block", h: "100%", w: `${Math.round(progress * 100)}%`, bg: "raised" })} />
          </span>
        ) : (
          <span {...baseStyle({ display: "block", text: "caption", color: error ? "danger" : "ink-tertiary", overflowWrap: "anywhere" })}>{error ?? (size === undefined ? "Added" : sizeOf(size))}</span>
        )}
      </span>
      {onRemove && <IconButton size="sm" label={going ? `Stop ${name}` : `Remove ${name}`} tooltip={false} disabled={disabled} onClick={() => onRemove(id)}><CrossIcon /></IconButton>}
    </li>
  );
}
