import { createContext, useContext, useLayoutEffect, useRef, useState } from "react";
import type { LayoutEvent, ScrollEvent } from "./host";

export const Viewport = createContext<Set<(event: ScrollEvent) => void> | null>(null);

export function useVisible(width: number, height: number) {
  const listeners = useContext(Viewport);
  const [visible, show] = useState(true);
  const bounds = useRef<LayoutEvent["nativeEvent"]["layout"] | null>(null);
  useLayoutEffect(() => {
    const check = ({ nativeEvent: { contentOffset, layoutMeasurement } }: ScrollEvent) => {
      const box = bounds.current;
      if (!box) return;
      const x = box.x - contentOffset.x, y = box.y - contentOffset.y;
      show(x < layoutMeasurement.width && y < layoutMeasurement.height && x + box.width > 0 && y + box.height > 0);
    };
    listeners?.add(check);
    return () => { listeners?.delete(check); };
  }, [listeners]);
  return { visible, onLayout(event: LayoutEvent) {
    const box = bounds.current = event.nativeEvent.layout;
    show(box.x < width && box.y < height && box.x + box.width > 0 && box.y + box.height > 0);
  }};
}
