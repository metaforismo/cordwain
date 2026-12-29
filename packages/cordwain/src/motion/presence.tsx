import { cloneElement, useRef, type ReactElement, type Ref } from "react";
import { joinRefs, useLatest } from "../logic/dom";
import { usePresence } from "../logic/overlay";

export interface PresenceProps {
  readonly present: boolean;
  readonly onExitComplete?: () => void;
  /** One element. It has `data-open` while it is present, so its styles say `open`, and `enter` for where it comes from. */
  readonly children: ReactElement<{ readonly ref?: Ref<HTMLElement>; readonly "data-open"?: true | undefined }> | null;
}

/** Keeps its child in the page until the transitions of its leaving are over. Coming back on the way turns it round. */
export function Presence({ present, onExitComplete, children }: PresenceProps) {
  const element = useRef<HTMLElement>(null);
  const last = useRef(children);
  if (children) last.current = children;
  const gone = useLatest(() => onExitComplete?.());
  const mounted = usePresence(present, element, () => undefined, () => undefined, gone);
  const child = last.current;
  if (!mounted || !child) return null;
  return cloneElement(child, { ref: joinRefs(element, child.props.ref), "data-open": present || undefined });
}
