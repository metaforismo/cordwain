import { useContext, useRef, useState, createContext, type ReactNode } from "react";
import { baseStyle } from "../style";
import { nativeSafeArea, SafeAreaView, useHostInsets, View } from "#platform";
import type { Insets, LayoutEvent, StyleInput } from "./host";
import { paint, useKit } from "./kit";
import { fill, flex } from "./look";

export type Edge = keyof Insets;
const ALL: readonly Edge[] = ["top", "right", "bottom", "left"];
const NONE: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
const unseen = baseStyle({ opacity: 0, pointerEvents: "none" });
const Measured = createContext<Insets>(NONE);

export interface SafeAreaProps {
  /** Which edges keep clear of the notch, the clock and the home bar. Default all four. */
  readonly edges?: readonly Edge[];
  readonly children?: ReactNode;
  readonly style?: StyleInput;
  readonly testID?: string;
}

const pad = (insets: Insets, edges: readonly Edge[]) => ({
  paddingTop: edges.includes("top") ? insets.top : 0,
  paddingRight: edges.includes("right") ? insets.right : 0,
  paddingBottom: edges.includes("bottom") ? insets.bottom : 0,
  paddingLeft: edges.includes("left") ? insets.left : 0,
});

function Padded({ insets, edges, children, style, testID }: SafeAreaProps & { readonly insets: Insets; readonly edges: readonly Edge[] }): ReactNode {
  const env = useKit();
  return (
    <View testID={testID} style={[paint(env, 0, flex), pad(insets, edges), style]}>
      <Measured.Provider value={insets}>{children}</Measured.Provider>
    </View>
  );
}

function FromHost({ useInsets, edges = ALL, ...rest }: SafeAreaProps & { readonly useInsets: () => Insets }): ReactNode {
  return <Padded insets={useInsets()} edges={edges} {...rest} />;
}

/** React Native tells no numbers. Its own `SafeAreaView`, laid over the whole place and measured, does. */
function ByMeasure({ edges = ALL, style, ...rest }: SafeAreaProps): ReactNode {
  const env = useKit();
  const [insets, setInsets] = useState(NONE);
  const sizes = useRef<{ outer?: { width: number; height: number }; inner?: LayoutEvent["nativeEvent"]["layout"] }>({});
  const measure = () => {
    const { outer, inner } = sizes.current;
    if (!outer || !inner) return;
    const next = { top: inner.y, left: inner.x, right: Math.max(0, outer.width - inner.x - inner.width), bottom: Math.max(0, outer.height - inner.y - inner.height) };
    setInsets((old) => (ALL.every((edge) => old[edge] === next[edge]) ? old : next));
  };
  return (
    <View style={[paint(env, 0, flex), style]}>
      <SafeAreaView style={paint(env, 0, fill, unseen)} onLayout={(e) => ((sizes.current.outer = e.nativeEvent.layout), measure())}>
        <View style={paint(env, 0, flex)} onLayout={(e) => ((sizes.current.inner = e.nativeEvent.layout), measure())} />
      </SafeAreaView>
      <Padded insets={insets} edges={edges} {...rest} />
    </View>
  );
}

/**
 * Keeps what is in it clear of the edges of the screen. It uses `react-native-safe-area-context` where the app has it;
 * without, it measures React Native's own, which is right for an area that fills the screen.
 */
export function SafeArea(props: SafeAreaProps): ReactNode {
  const env = useKit();
  if (useHostInsets) return <FromHost useInsets={useHostInsets} {...props} />;
  const Native = nativeSafeArea;
  if (Native) return <Native testID={props.testID} edges={props.edges ?? ALL} style={[paint(env, 0, flex), props.style]}>{props.children}</Native>;
  return <ByMeasure {...props} />;
}

/** The insets of the `SafeArea` around, or of the host where it knows them. Zero outside one. */
export function useSafeInsets(): Insets {
  const measured = useContext(Measured);
  return useHostInsets ? useHostInsets() : measured;
}
