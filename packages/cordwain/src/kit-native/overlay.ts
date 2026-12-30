import { NoticeSlot, moveNotices } from "./notices";
import { createContext, useContext, createElement as h, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { AccessibilityInfo, Animated, focusedField, Keyboard, listenBack, Modal, needsPortalRoot, Pressable, View } from "#platform";
import { InterruptibleMotionValue } from "../native";
import type { FingerEvent, HostHandle, OverlayEvents } from "./host";
import { paint, useKit } from "./kit";
import { fill } from "./look";
import { QUICK } from "./motion";
import { Portal, PortalHost, usePortalHost } from "./portal";

interface Options {
  open: boolean;
  onClose(): void;
  modal?: boolean;
  dismissable?: boolean;
  duration?: number | undefined;
  escape?: boolean;
  initialFocus?: RefObject<HostHandle | null> | undefined;
  trigger?: RefObject<HostHandle | null>;
}

const ParentLayer = createContext<object | null>(null);
const stack: { id: object; parent: object | null }[] = [];

export function useOverlay({ open, onClose, modal = true, dismissable = true, trigger, initialFocus, duration, escape = true }: Options) {
  const env = useKit();
  const host = usePortalHost();
  const parent = useContext(ParentLayer);
  const [present, setPresent] = useState(open);
  const mounted = open || present;
  const [progress] = useState(() => new InterruptibleMotionValue(0));
  const title = useRef<HostHandle>(null);
  const body = useRef<HostHandle>(null);
  const requested = useRef(false);
  const focused = useRef(false);
  const finger = useRef<FingerEvent["nativeEvent"] | null>(null);
  const latest = useRef({ open, onClose });
  const top = () => stack.at(-1)?.id === progress;
  function close() {
    if (!top() || requested.current || !latest.current.open) return;
    requested.current = true;
    latest.current.onClose();
  }

  useLayoutEffect(() => {
    latest.current = { open, onClose };
  });
  useLayoutEffect(() => {
    if (open) requested.current = false;
  }, [open]);
  useLayoutEffect(() => {
    if (!mounted) return;
    // A nested modal runs its layout effect before its parent on the first commit.
    const child = stack.findIndex(entry => entry.parent === progress);
    stack.splice(child < 0 ? stack.length : child, 0, { id: progress, parent });
    moveNotices(stack.at(-1)?.id);
    const field = focusedField();
    const previous = trigger?.current;
    Keyboard.dismiss();
    const listener = host && listenBack(() => {
      if (!top()) return false;
      if (escape) close();
      return true;
    });
    return () => {
      listener?.remove();
      const restore = top();
      const index = stack.findIndex(entry => entry.id === progress);
      if (index >= 0) stack.splice(index, 1);
      moveNotices(stack.at(-1)?.id);
      focused.current = false;
      if (restore) {
        field?.focus?.();
        if (previous) AccessibilityInfo.sendAccessibilityEvent(previous, "focus");
      }
    };
  }, [mounted, host, progress, trigger, parent, escape]);

  useLayoutEffect(() => () => progress.set(0), [progress]);
  useLayoutEffect(() => {
    if (!mounted) return;
    let active = true;
    if (open) setPresent(true);
    progress.to(open ? 1 : 0, {
      transition: duration ? { duration: env.reducedMotion ? 0.12 : open ? duration : 0.15, bounce: 0 } : QUICK,
      reducedMotion: needsPortalRoot || (!duration && env.reducedMotion),
      onComplete(finished) {
        if (active && finished && !open) setPresent(false);
      },
    });
    return () => { active = false; };
  }, [open, mounted, progress, env.reducedMotion, duration]);

  const layerProps = {
    ref: body,
    accessibilityViewIsModal: !host && modal || undefined,
    onAccessibilityEscape: escape ? close : () => {},
    onLayout() {
      const first = initialFocus?.current ?? title.current ?? body.current;
      if (first && top() && open && !focused.current) {
        focused.current = true;
        AccessibilityInfo.sendAccessibilityEvent(first, "focus");
      }
    },
  };
  function draw(children: ReactNode, backdrop?: object): ReactNode {
    if (!mounted) return null;
    const cover = paint(env, 0, fill);
    const touches: OverlayEvents = {
      onTouchStart(e: FingerEvent) { finger.current = e.nativeEvent; },
      onTouchMove({ nativeEvent: at }: FingerEvent) {
        const start = finger.current;
        if (start && Math.hypot(at.pageX - start.pageX, at.pageY - start.pageY) > 8) finger.current = null;
      },
      onTouchCancel() { finger.current = null; },
    };
    const outside = h(Pressable, {
      ...touches, style: [cover, backdrop], accessible: false,
      onPress() {
        if (dismissable && (finger.current || needsPortalRoot)) close();
        finger.current = null;
      },
    });
    const layer = h(needsPortalRoot ? View : Animated.View, {
      ...layerProps, style: needsPortalRoot ? cover : [cover, { opacity: progress.animated }],
      pointerEvents: modal ? "auto" : "box-none",
    }, modal || dismissable ? outside : null, h(ParentLayer.Provider, { value: progress }, children), h(NoticeSlot, { id: progress }));
    if (host) return h(Portal, { modal, children: layer });
    return h(Modal, { visible: true, transparent: true, statusBarTranslucent: true, onRequestClose: escape ? close : () => {} },
      needsPortalRoot ? h(PortalHost, { children: h(Portal, { modal, children: layer }) }) : layer);
  }
  return { mounted, progress, layerProps, title, draw, close };
}
