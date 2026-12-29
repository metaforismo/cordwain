import { useRef, useState, type ClipboardEvent, type DragEvent } from "react";

export interface Refused {
  readonly file: File;
  readonly why: string;
}
export interface FilesOptions {
  /** As in HTML: "image/*,.pdf". */
  readonly accept?: string | undefined;
  /** In bytes, for each file. */
  readonly maxSize?: number | undefined;
  readonly many?: boolean;
  readonly disabled?: boolean;
  /** Told the files that were accepted. */
  readonly onFiles: (files: readonly File[]) => void;
}

/** "3.4 MB". */
export function sizeOf(bytes: number): string {
  const units = ["B", "kB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit++;
  }
  return `${unit === 0 || value >= 100 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

/** Whether a file is one of the kinds. The browser asks this only of the ones that are chosen, not of the ones dropped. */
export function accepts(file: { readonly name: string; readonly type: string }, accept: string | undefined): boolean {
  const kinds = (accept ?? "").split(",").map((k) => k.trim().toLowerCase()).filter(Boolean);
  const [name, type] = [file.name.toLowerCase(), file.type.toLowerCase()];
  return !kinds.length || kinds.some((k) => (k.startsWith(".") ? name.endsWith(k) : k.endsWith("/*") ? type.startsWith(k.slice(0, -1)) : type === k));
}

/** Files that are dropped, pasted or chosen, and why some of them were not taken. */
export function useFiles({ accept, maxSize = Infinity, many = false, disabled = false, onFiles }: FilesOptions) {
  const [over, setOver] = useState(false);
  const [refused, setRefused] = useState<readonly Refused[]>([]);
  const inside = useRef(0);
  const take = (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (disabled || !files.length) return;
    const no: Refused[] = [];
    const yes = files.filter((file) => {
      const why = !accepts(file, accept) ? "This kind of file is not taken here." : file.size > maxSize ? `${sizeOf(file.size)} is too large. The most is ${sizeOf(maxSize)}.` : null;
      if (why) no.push({ file, why });
      return !why;
    });
    if (!many) no.push(...yes.splice(1).map((file) => ({ file, why: "Only one file can be added." })));
    setRefused(no);
    if (yes.length) onFiles(yes);
  };
  const hasFiles = (e: DragEvent) => !disabled && e.dataTransfer.types.includes("Files");
  return {
    over, refused, take,
    zoneProps: {
      // Leaving a child counts as leaving, so the ones that came in are counted.
      onDragEnter: (e: DragEvent) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        inside.current++;
        setOver(true);
      },
      onDragOver: (e: DragEvent) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      },
      onDragLeave: (e: DragEvent) => {
        if (hasFiles(e) && --inside.current <= 0) {
          inside.current = 0;
          setOver(false);
        }
      },
      onDrop: (e: DragEvent) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        inside.current = 0;
        setOver(false);
        take(e.dataTransfer.files);
      },
      onPaste: (e: ClipboardEvent) => {
        if (e.clipboardData.files.length) {
          e.preventDefault();
          take(e.clipboardData.files);
        }
      },
    },
  };
}
