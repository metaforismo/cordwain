import { createContext, use, type AnchorHTMLAttributes, type ComponentType, type ReactNode, type Ref } from "react";
import { baseStyle } from "../style";
import { LinkOutIcon } from "./icons";
import { focusRing, hidden } from "./look";

export interface AnchorProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  readonly ref?: Ref<HTMLAnchorElement> | undefined;
  /** Where it goes. */
  readonly href?: string;
}
const Router = createContext<ComponentType<AnchorProps> | "a">("a");

/** Gives every link of the kit the router of the app: `<LinkProvider component={NextLink}>`. */
export const LinkProvider = ({ component, children }: { /** The link of your router. It gets the same props as an `a`. */ readonly component: ComponentType<AnchorProps>; readonly children: ReactNode }) => <Router value={component}>{children}</Router>;

/** A link without a look, drawn by the router of the app where there is one. */
export function Anchor(props: AnchorProps) {
  const Draw = use(Router);
  // Another page is the browser's business.
  const away = props.target === "_blank" || /^([a-z][a-z\d+.-]*:|\/\/)/i.test(props.href ?? "");
  return away ? <a {...props} /> : <Draw {...props} />;
}

export interface LinkProps extends AnchorProps {
  /** Without the line, for a list of links where everything is one. */
  readonly quiet?: boolean;
  /** Opens beside the app, and says so. */
  readonly external?: boolean;
}

/** To somewhere else. For something that happens here, use a `Button`. */
export function Link({ quiet = false, external = false, children, className, style, ...rest }: LinkProps) {
  return (
    <Anchor
      {...rest}
      {...(external && { target: "_blank", rel: "noopener noreferrer" })}
      {...baseStyle(focusRing, {
        color: quiet ? { default: "ink-secondary", hover: "ink", selected: "ink" } : "accent-ink", r: "xs", textDecoration: quiet ? { default: "none", hover: "underline" } : { default: "underline $line-control 1px", hover: "underline currentColor 1px" },
        textUnderlineOffset: "3px", overflowWrap: "anywhere", transition: "color, text-decoration-color", duration: "fast",
      }, { className, style })}
    >
      {children}
      {external && <span {...baseStyle({ display: "inline-block", verticalAlign: "-.1em", ms: 2 })}><LinkOutIcon size={12} /><span {...hidden}>, opens in a new tab</span></span>}
    </Anchor>
  );
}
