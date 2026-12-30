import { Viewport } from "./visibility";
import { Children, useState, type ReactNode } from "react";
import { baseStyle } from "../style";
import { ScrollView, View } from "#platform";
import { Box, type BoxProps } from "./box";
import type { LayoutEvent, ScrollEvent, ScrollHostProps, StyleInput } from "./host";
import { paint, useKit } from "./kit";
import { flex } from "./look";

const ALIGN = {
  start: baseStyle({ alignItems: "flex-start" }), center: baseStyle({ alignItems: "center" }), end: baseStyle({ alignItems: "flex-end" }),
  stretch: baseStyle({ alignItems: "stretch" }), baseline: baseStyle({ alignItems: "baseline" }),
};
const JUSTIFY = {
  start: baseStyle({ justifyContent: "flex-start" }), center: baseStyle({ justifyContent: "center" }),
  end: baseStyle({ justifyContent: "flex-end" }), between: baseStyle({ justifyContent: "space-between" }),
};
const column = baseStyle({ flexDirection: "column", minW: 0 });
const row = baseStyle({ flexDirection: "row", minW: 0 });
const wraps = baseStyle({ flexWrap: "wrap" });

export interface StackProps extends BoxProps {
  /** Beside each other instead of below. */
  readonly row?: boolean;
  /** Where they stand across the direction. */
  readonly align?: keyof typeof ALIGN;
  /** Where they stand along the direction. */
  readonly justify?: keyof typeof JUSTIFY;
  /** What does not fit goes to the next line. */
  readonly wrap?: boolean;
  /** Space between two of them, in points. */
  readonly gap?: number;
}

/** One after the other, with the same space between. */
export function Stack({ row: beside = false, gap = 12, align = beside ? "center" : "stretch", justify = "start", wrap = false, style, ...rest }: StackProps): ReactNode {
  const env = useKit();
  return <Box {...rest} style={[paint(env, 0, beside ? row : column, wrap && wraps, ALIGN[align], JUSTIFY[justify]), { gap }, style]} />;
}

/** Side by side: a `Stack` that lies down. */
export function Row(props: StackProps): ReactNode {
  return <Stack row {...props} />;
}

export interface SpacerProps {
  /** So many points. Without it, all the room there is. */
  readonly size?: number;
}

/** Empty room between two things. */
export function Spacer({ size }: SpacerProps): ReactNode {
  const env = useKit();
  return <View style={size === undefined ? paint(env, 0, flex) : { width: size, height: size }} />;
}

export interface GridProps extends BoxProps {
  /** As many as fit, none narrower than this. */
  readonly min?: number;
  /** Always so many. */
  readonly columns?: number;
  readonly gap?: number;
}
const grid = baseStyle({ flexDirection: "row", flexWrap: "wrap", minW: 0, alignSelf: "stretch" });

/** Columns of the same width. With `min` they follow the width of the place they are in, not of the screen. */
export function Grid({ min = 220, columns, gap = 16, children, style, onLayout, ...rest }: GridProps): ReactNode {
  const env = useKit();
  const [width, setWidth] = useState(0);
  const count = Math.max(1, Math.floor(columns ?? (width > 0 ? (width + gap) / (Math.max(1, min) + gap) : 1)));
  // Rounded down to a hundredth, so that the last one of a row never falls to the next.
  const each = width > 0 ? Math.floor(((width - gap * (count - 1)) / count) * 100) / 100 : undefined;
  return (
    <Box
      {...rest}
      onLayout={(e: LayoutEvent) => {
        setWidth(e.nativeEvent.layout.width);
        onLayout?.(e);
      }}
      style={[paint(env, 0, grid), { gap }, style]}
    >
      {Children.map(children, (child) => <View style={{ width: each ?? "100%" }}>{child}</View>)}
    </Box>
  );
}

export interface ScrollAreaProps extends Omit<ScrollHostProps, "horizontal" | "children" | "onScroll" | "style"> {
  /** What is in it. With a name it is a place of its own for a screen reader. */
  readonly label?: string;
  /** To the side instead of up and down. */
  readonly sideways?: boolean;
  readonly children: ReactNode;
  readonly style?: StyleInput;
  readonly onScroll?: ScrollHostProps["onScroll"];
}
const frame = baseStyle({ minW: 0, minH: 0, shrink: 1 });
const atTop = baseStyle({ position: "absolute", top: 0, start: 0, end: 0, h: 1, bg: "line-strong" });
const atBottom = baseStyle({ position: "absolute", bottom: 0, start: 0, end: 0, h: 1, bg: "line-strong" });
const atStart = baseStyle({ position: "absolute", top: 0, bottom: 0, start: 0, w: 1, bg: "line-strong" });
const atEnd = baseStyle({ position: "absolute", top: 0, bottom: 0, end: 0, w: 1, bg: "line-strong" });

/** Scrolls as the system does. A line at an edge says that there is more behind it. */
export function ScrollArea({ label, sideways = false, children, style, onScroll, ...rest }: ScrollAreaProps): ReactNode {
  const env = useKit();
  const [listeners] = useState(() => new Set<(event: ScrollEvent) => void>());
  const [more, setMore] = useState({ before: false, after: false });
  const look = (e: ScrollEvent) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const at = Math.abs(sideways ? contentOffset.x : contentOffset.y);
    const most = sideways ? contentSize.width - layoutMeasurement.width : contentSize.height - layoutMeasurement.height;
    const next = { before: at > 1, after: at < most - 1 };
    if (next.before !== more.before || next.after !== more.after) setMore(next);
    for (const listener of listeners) listener(e);
    onScroll?.(e);
  };
  return (
    <View style={[paint(env, 0, frame), style]} role={label ? "region" : undefined} aria-label={label}>
      <ScrollView {...rest} horizontal={sideways} keyboardShouldPersistTaps="handled" scrollEventThrottle={32} onScroll={look}>
        <Viewport.Provider value={listeners}>{children}</Viewport.Provider>
      </ScrollView>
      {more.before && <View pointerEvents="none" style={paint(env, 0, sideways ? atStart : atTop)} />}
      {more.after && <View pointerEvents="none" style={paint(env, 0, sideways ? atEnd : atBottom)} />}
    </View>
  );
}
