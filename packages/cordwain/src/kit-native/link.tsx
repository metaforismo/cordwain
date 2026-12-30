import { createContext, useContext, type ComponentType, type ReactNode } from "react";
import { Linking, Text } from "#platform";
import { baseStyle } from "../style";
import { Pressable, type PressableProps } from "./pressable";
import { LinkOutIcon, Ink } from "./icons";
import { announce, FOCUS, paint, useKit } from "./kit";
import { rtl } from "./button";
import type { StyleInput } from "./host";

export interface AnchorProps extends Omit<PressableProps, "style" | "children"> {
  /** The route or URL to open. */
  readonly href?: string;
  /** Open outside the app with _blank. */
  readonly target?: "_blank" | "_self";
  /** The visible name. */
  readonly children?: ReactNode;
  /** Native overrides for the target. */
  readonly style?: StyleInput;
  /** Suppress activation during navigation. */
  readonly busy?: boolean;
}
export interface LinkProps extends AnchorProps {
  /** Leave off the underline. */
  readonly quiet?: boolean;
  /** Announce that navigation leaves the app. */
  readonly external?: boolean;
}
const Router = createContext<ComponentType<AnchorProps> | null>(null);
export function LinkProvider({ component, children }: {
  /** The app's route component. */
  component: ComponentType<AnchorProps>;
  /** Links using this router. */
  children: ReactNode;
}) {
  return <Router.Provider value={component}>{children}</Router.Provider>;
}

const targetStyle = baseStyle({ minH: 44, minW: 44, flexDirection: "row", alignItems: "center", gap: 2, r: "xs", outline: { focus: "ring focus" }, outlineOffset: { focus: 2 } });
const normal = baseStyle({ text: "body", shrink: 1, color: "accent-ink", textDecoration: "underline" });
const subtle = baseStyle({ text: "body", shrink: 1, color: "ink-secondary" });
const failed = () => announce("CWK004: The link could not open. Check the address or install an app for it.");

export function Anchor(props: AnchorProps) {
  const Route = useContext(Router);
  const env = useKit();
  const { href, target, onClick, onPress, children, disabled = false, busy = false, style, ...rest } = props;
  const away = target === "_blank" || /^([a-z][a-z\d+.-]*:|\/\/)/i.test(href ?? "");
  if (!away && Route) return <Route {...props} />;
  return <Pressable {...rest} role="link" disabled={disabled} accessibilityState={{ ...rest.accessibilityState, disabled, busy }}
    style={({ focused }) => [paint(env, focused ? FOCUS : 0, targetStyle), env.rtl && rtl, style]}
    onPress={busy ? undefined : onPress} onClick={busy ? undefined : event => {
      onClick?.(event);
      if (event.defaultPrevented || !href) return;
      if (!away) return announce("CWK005: Wrap internal links in a LinkProvider.");
      void Linking.openURL(href).catch(failed);
    }}>
    {typeof children === "string" ? <Text>{children}</Text> : children}
  </Pressable>;
}

export function Link({ quiet, external, children, target, ...rest }: LinkProps) {
  const text = paint(useKit(), 0, quiet ? subtle : normal);
  return <Anchor accessibilityHint={external ? "Opens outside the app" : undefined} {...rest} target={external ? "_blank" : target}>
    <Ink.Provider value={typeof text.color === "string" ? text.color : undefined}>
      {typeof children === "string" || typeof children === "number" ? <Text style={text}>{children}</Text> : children}
      {external && <LinkOutIcon size={12} />}
    </Ink.Provider>
  </Anchor>;
}
