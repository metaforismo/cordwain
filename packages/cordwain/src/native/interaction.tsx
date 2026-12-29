/**
 * Native interaction primitives filling web CSS gaps on phones, iPadOS, and macOS:
 * - `Group` (`groupHover`, `groupHover/<name>`, `groupFocus/<name>`)
 * - `PeerScope` / `usePeerProps` (`peerHover`, `peerFocus`, `peerChecked`, named peers)
 * - `Container` (`@sm`, `@md`, `@<N`, `@>=N` container queries via `onLayout`)
 * - Pointer hover (iPadOS/macOS trackpad/mouse), keyboard focus, and press bindings.
 */
import { createElement, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import {
  ContainerWidthContext,
  GroupContext,
  PeerContext,
  type GroupState,
  type PeerState,
} from "./env";
import type { InteractionState } from "./table";

export interface InteractiveEventHandlers {
  readonly onPressIn?: () => void;
  readonly onPressOut?: () => void;
  readonly onHoverIn?: () => void;
  readonly onHoverOut?: () => void;
  readonly onPointerEnter?: () => void;
  readonly onPointerLeave?: () => void;
  readonly onFocus?: () => void;
  readonly onBlur?: () => void;
  readonly focusable?: boolean;
}

/**
 * Tracks hover (iPad/Mac pointers), focus (hardware keyboard / TV / accessibility),
 * and press state for a view and returns RN 0.8x compatible event props.
 */
export function useInteractiveState(options?: {
  readonly disabled?: boolean;
  readonly selected?: boolean;
  readonly checked?: boolean;
  readonly open?: boolean;
  readonly invalid?: boolean;
}): { readonly state: InteractionState; readonly handlers: InteractiveEventHandlers } {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);

  const disabled = Boolean(options?.disabled);

  const handlers: InteractiveEventHandlers = useMemo(
    () => ({
      focusable: !disabled,
      onPressIn: () => {
        if (!disabled) setPressed(true);
      },
      onPressOut: () => setPressed(false),
      onHoverIn: () => {
        if (!disabled) setHovered(true);
      },
      onHoverOut: () => setHovered(false),
      onPointerEnter: () => {
        if (!disabled) setHovered(true);
      },
      onPointerLeave: () => setHovered(false),
      onFocus: () => {
        if (!disabled) setFocused(true);
      },
      onBlur: () => setFocused(false),
    }),
    [disabled],
  );

  const state: InteractionState = useMemo(
    () => ({
      pressed: disabled ? false : pressed,
      hovered: disabled ? false : hovered,
      focused: disabled ? false : focused,
      disabled,
      selected: options?.selected,
      checked: options?.checked,
      open: options?.open,
      invalid: options?.invalid,
    }),
    [disabled, pressed, hovered, focused, options?.selected, options?.checked, options?.open, options?.invalid],
  );

  return { state, handlers };
}

export interface GroupProps {
  /** Optional group name for `groupHover/<name>` and `groupFocus/<name>`. Defaults to `"default"`. */
  readonly name?: string;
  readonly hovered?: boolean;
  readonly focused?: boolean;
  readonly children: ReactNode | ((handlers: InteractiveEventHandlers) => ReactNode);
}

/**
 * Provides `groupHover` / `groupFocus` (default or named) to descendant Cordwain styles.
 */
export function Group({ name = "default", hovered: controlledHover, focused: controlledFocus, children }: GroupProps): ReactNode {
  const parent = useContext(GroupContext);
  const [localHover, setLocalHover] = useState(false);
  const [localFocus, setLocalFocus] = useState(false);

  const hover = controlledHover ?? localHover;
  const focus = controlledFocus ?? localFocus;

  const value = useMemo<Readonly<Record<string, GroupState>>>(() => {
    const prev = parent[name];
    if (prev && prev.hover === hover && prev.focus === focus) return parent;
    return Object.freeze({ ...parent, [name]: Object.freeze({ hover, focus }) });
  }, [parent, name, hover, focus]);

  const handlers = useMemo<InteractiveEventHandlers>(
    () => ({
      onHoverIn: () => setLocalHover(true),
      onHoverOut: () => setLocalHover(false),
      onPointerEnter: () => setLocalHover(true),
      onPointerLeave: () => setLocalHover(false),
      onFocus: () => setLocalFocus(true),
      onBlur: () => setLocalFocus(false),
    }),
    [],
  );

  const rendered = typeof children === "function" ? children(handlers) : children;
  return createElement(GroupContext.Provider, { value }, rendered);
}

export interface PeerController {
  readonly peers: Readonly<Record<string, PeerState>>;
  setPeer(name: string, patch: Partial<PeerState>): void;
  bindPeer(name?: string, checked?: boolean): InteractiveEventHandlers;
}

export interface PeerScopeProps {
  readonly children: ReactNode | ((ctrl: PeerController) => ReactNode);
}

/**
 * Sibling state scope driving `peerHover`, `peerFocus`, `peerChecked`, and named peers
 * (`peerHover/<name>`, `peerChecked/<name>`) on phones.
 */
export function PeerScope({ children }: PeerScopeProps): ReactNode {
  const parent = useContext(PeerContext);
  const [local, setLocal] = useState<Readonly<Record<string, PeerState>>>({});

  const setPeer = useCallback((name: string, patch: Partial<PeerState>) => {
    setLocal((prev) => {
      const cur = prev[name] ?? { hover: false, focus: false, checked: false };
      const next: PeerState = {
        hover: patch.hover ?? cur.hover,
        focus: patch.focus ?? cur.focus,
        checked: patch.checked ?? cur.checked,
      };
      if (cur.hover === next.hover && cur.focus === next.focus && cur.checked === next.checked) {
        return prev;
      }
      return Object.freeze({ ...prev, [name]: Object.freeze(next) });
    });
  }, []);

  const peers = useMemo<Readonly<Record<string, PeerState>>>(
    () => Object.freeze({ ...parent, ...local }),
    [parent, local],
  );

  const bindPeer = useCallback(
    (name = "default", checked?: boolean): InteractiveEventHandlers => {
      if (checked !== undefined && (local[name]?.checked ?? false) !== checked) {
        setPeer(name, { checked });
      }
      return {
        focusable: true,
        onHoverIn: () => setPeer(name, { hover: true }),
        onHoverOut: () => setPeer(name, { hover: false }),
        onPointerEnter: () => setPeer(name, { hover: true }),
        onPointerLeave: () => setPeer(name, { hover: false }),
        onFocus: () => setPeer(name, { focus: true }),
        onBlur: () => setPeer(name, { focus: false }),
      };
    },
    [local, setPeer],
  );

  const ctrl = useMemo<PeerController>(() => ({ peers, setPeer, bindPeer }), [peers, setPeer, bindPeer]);
  const rendered = typeof children === "function" ? children(ctrl) : children;
  return createElement(PeerContext.Provider, { value: peers }, rendered);
}

export interface ContainerProps {
  /** Initial/controlled container width (optional; updated automatically via `onLayout`). */
  readonly width?: number;
  readonly children:
    | ReactNode
    | ((bind: { readonly onLayout: (e: { readonly nativeEvent: { readonly layout: { readonly width: number } } }) => void }) => ReactNode);
}

/**
 * Container-query boundary driving `@sm`, `@md`, `@<N`, `@>=N` styles via React Native `onLayout`.
 */
export function Container({ width: controlledWidth, children }: ContainerProps): ReactNode {
  const [measured, setMeasured] = useState<number | undefined>(controlledWidth);
  const width = controlledWidth ?? measured;

  const onLayout = useCallback((e: { readonly nativeEvent: { readonly layout: { readonly width: number } } }) => {
    const next = e.nativeEvent.layout.width;
    if (Number.isFinite(next)) {
      setMeasured((prev) => (prev === next ? prev : next));
    }
  }, []);

  const rendered = typeof children === "function" ? children({ onLayout }) : children;
  return createElement(ContainerWidthContext.Provider, { value: width }, rendered);
}
