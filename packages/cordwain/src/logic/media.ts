import { useCallback, useSyncExternalStore } from "react";

/** Whether a media query holds, for the few things CSS cannot do. */
export function useMedia(query: string): boolean {
  const subscribe = useCallback((tell: () => void) => {
    const list = matchMedia(query);
    list.addEventListener("change", tell);
    return () => list.removeEventListener("change", tell);
  }, [query]);
  return useSyncExternalStore(subscribe, () => matchMedia(query).matches, () => false);
}
/** Fingers need larger rows. */
export const useCoarse = (): boolean => useMedia("(pointer: coarse)");
