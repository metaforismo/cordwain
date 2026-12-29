/** Moving through a list by keys. Plain functions, so every list, menu and tree moves the same way. */

export interface Collection {
  readonly count: number;
  readonly isDisabled?: (index: number) => boolean;
}

/** The nearest item that can be used, looking in one direction. -1 when there is none. */
export function nearest({ count, isDisabled }: Collection, from: number, step: 1 | -1): number {
  for (let i = from; i >= 0 && i < count; i += step) if (!isDisabled?.(i)) return i;
  return -1;
}

export interface MoveOptions {
  /** Past the end comes the start. Menus do this, lists do not. */
  readonly loop?: boolean;
  /** How many items a page holds. */
  readonly page?: number;
}

/** Where a key leads from `current` (-1 for nowhere), or null when it is not a key for moving. */
export function moveTo(items: Collection, current: number, key: string, { loop = false, page = 10 }: MoveOptions = {}): number | null {
  const last = items.count - 1;
  const go = (from: number, step: 1 | -1, otherwise: number) => {
    const found = nearest(items, from, step);
    return found < 0 ? otherwise : found;
  };
  switch (key) {
    case "ArrowDown": return go(current + 1, 1, loop ? nearest(items, 0, 1) : current);
    case "ArrowUp": return current < 0 ? nearest(items, last, -1) : go(current - 1, -1, loop ? nearest(items, last, -1) : current);
    case "Home": return nearest(items, 0, 1);
    case "End": return nearest(items, last, -1);
    case "PageDown": {
      const to = Math.min(last, Math.max(0, current) + page);
      return go(to, -1, nearest(items, to, 1));
    }
    case "PageUp": {
      const to = Math.max(0, current - page);
      return go(to, 1, nearest(items, to, -1));
    }
    default: return null;
  }
}

/** Without accents and capitals, so that "e" finds "Élan". */
export const plain = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * Typing to find. Letters typed within `pause` of each other make a word.
 * The same letter again goes to the next match.
 */
export function createTypeahead(pause = 700) {
  let typed = "";
  let last = 0;
  return {
    /** Whether a word is being typed, so that a space belongs to it. */
    active: (now = Date.now()) => typed !== "" && now - last < pause,
    find(key: string, items: Collection & { readonly labelOf: (index: number) => string }, current: number, now = Date.now()): number {
      typed = now - last < pause ? typed + plain(key) : plain(key);
      last = now;
      const repeated = [...typed].every((c) => c === typed[0]);
      const word = repeated ? typed[0]! : typed;
      const start = repeated ? current + 1 : Math.max(0, current);
      for (let i = 0; i < items.count; i++) {
        const index = (start + i) % items.count;
        if (!items.isDisabled?.(index) && plain(items.labelOf(index)).startsWith(word)) return index;
      }
      return -1;
    },
    reset() {
      typed = "";
    },
  };
}

/** A letter, digit or sign typed by itself, and not part of a shortcut or of a word being composed. */
export const isTyping = (e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; nativeEvent?: { isComposing?: boolean } }): boolean =>
  e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !e.nativeEvent?.isComposing;
