import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { View, ScrollView, useKeyboardHeight } from "#platform";
import { KeyboardContext } from "./input-context";
import { useKit } from "./kit";
import type { HostHandle, HostProps } from "./host";

export interface KeyboardAreaProps extends HostProps {
  /** Scroll the content. Set false to lift the surrounding view instead. */
  readonly scroll?: boolean;
}

export function KeyboardArea({ scroll = true, children, ref, style, ...rest }: KeyboardAreaProps) {
  const { height, reducedMotion } = useKit();
  const keyboard = useKeyboardHeight();
  const host = useRef<HostHandle | null>(null);
  const offset = useRef(0);
  const [measurement, request] = useState<{ target: HostHandle } | null>(null);
  const reveal = useCallback((target: HostHandle | null, layout = false) => {
    request(previous => {
      if (layout && previous?.target !== target) return previous;
      return target ? { target } : null;
    });
  }, []);
  const [lift, move] = useState(0);
  const connect = useCallback((node: HostHandle | null) => {
    host.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  }, [ref]);

  useLayoutEffect(() => {
    const target = measurement?.target;
    if (!keyboard || !target) { move(0); return; }
    let current = true;
    target.measureInWindow?.((_, y, __, size) => {
      if (!current) return;
      const delta = y + size + 12 - (height - keyboard);
      if (!scroll) move(previous => Math.max(0, previous + delta));
      else if (delta > 0) host.current?.scrollTo?.({ y: offset.current + delta, animated: !reducedMotion });
    });
    return () => { current = false; };
  }, [measurement, keyboard, height, scroll, reducedMotion]);

  const content = <KeyboardContext.Provider value={reveal}>{children}</KeyboardContext.Provider>;
  return scroll ? <ScrollView {...rest} ref={connect} style={style} keyboardShouldPersistTaps="handled"
    contentContainerStyle={{ paddingBottom: keyboard ? keyboard + 12 : 0 }}
    scrollEventThrottle={16} onScroll={event => { offset.current = event.nativeEvent.contentOffset.y; }}>
    {content}
  </ScrollView> : <View {...rest} ref={connect} style={[style, { transform: [{ translateY: lift ? -lift : 0 }] }]}>{content}</View>;
}
