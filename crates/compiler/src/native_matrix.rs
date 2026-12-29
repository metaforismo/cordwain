//! Single source of truth for property, condition, and pseudo-element support across
//! `web`, `native` (React Native 0.8x New Architecture), `ios`, `android`, and `host` (Welt phone host).
//! Generates the shipped `platform-matrix.json` directly from the compiler.

use crate::json::write_str;
use crate::properties::{all_property_names, PSEUDO_ELEMENTS};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Support {
    /// Supported directly with full fidelity.
    Supported,
    /// Filled by Cordwain's compiler/runtime (e.g. `boxShadow`, `mix`, `alpha`, `fluid`, `minH` scaling, `truncate`).
    Filled,
    /// Supported for a subset of values (unsupported values fail the build with reason + workaround).
    Partial,
    /// Not supported on this target; fails the build with file, line, reason, and workaround.
    Unsupported,
}

impl Support {
    pub fn as_str(self) -> &'static str {
        match self {
            Support::Supported => "supported",
            Support::Filled => "filled",
            Support::Partial => "partial",
            Support::Unsupported => "unsupported",
        }
    }
}

#[derive(Debug, Clone, Copy)]
pub struct PropertySupport {
    pub name: &'static str,
    pub web: Support,
    pub native: Support,
    pub ios: Support,
    pub android: Support,
    pub host: Support,
    /// Native RN StyleSheet mapping note (empty when unsupported).
    pub native_mapping: &'static str,
    /// Host Protocol v1 propId(s) note (empty when unsupported).
    pub host_mapping: &'static str,
    /// Build error explanation when unsupported on native.
    pub native_reason: &'static str,
    /// Concrete workaround when unsupported on native.
    pub native_workaround: &'static str,
    /// Build error explanation when unsupported on host (falls back to native_reason if empty).
    pub host_reason: &'static str,
    /// Concrete workaround when unsupported on host (falls back to native_workaround if empty).
    pub host_workaround: &'static str,
}

const fn full(name: &'static str, native_mapping: &'static str, host_mapping: &'static str) -> PropertySupport {
    PropertySupport {
        name,
        web: Support::Supported,
        native: Support::Supported,
        ios: Support::Supported,
        android: Support::Supported,
        host: Support::Supported,
        native_mapping,
        host_mapping,
        native_reason: "",
        native_workaround: "",
        host_reason: "",
        host_workaround: "",
    }
}

const fn filled_both(name: &'static str, native_mapping: &'static str, host_mapping: &'static str) -> PropertySupport {
    PropertySupport {
        name,
        web: Support::Supported,
        native: Support::Filled,
        ios: Support::Filled,
        android: Support::Filled,
        host: Support::Filled,
        native_mapping,
        host_mapping,
        native_reason: "",
        native_workaround: "",
        host_reason: "",
        host_workaround: "",
    }
}

const fn native_only(
    name: &'static str,
    native: Support,
    native_mapping: &'static str,
    host_reason: &'static str,
    host_workaround: &'static str,
) -> PropertySupport {
    PropertySupport {
        name,
        web: Support::Supported,
        native,
        ios: native,
        android: native,
        host: Support::Unsupported,
        native_mapping,
        host_mapping: "",
        native_reason: "",
        native_workaround: "",
        host_reason,
        host_workaround,
    }
}

const fn partial_both(
    name: &'static str,
    native_mapping: &'static str,
    host_mapping: &'static str,
    reason: &'static str,
    workaround: &'static str,
) -> PropertySupport {
    PropertySupport {
        name,
        web: Support::Supported,
        native: Support::Partial,
        ios: Support::Partial,
        android: Support::Partial,
        host: Support::Partial,
        native_mapping,
        host_mapping,
        native_reason: reason,
        native_workaround: workaround,
        host_reason: reason,
        host_workaround: workaround,
    }
}

const fn unsupported(
    name: &'static str,
    reason: &'static str,
    workaround: &'static str,
) -> PropertySupport {
    PropertySupport {
        name,
        web: Support::Supported,
        native: Support::Unsupported,
        ios: Support::Unsupported,
        android: Support::Unsupported,
        host: Support::Unsupported,
        native_mapping: "",
        host_mapping: "",
        native_reason: reason,
        native_workaround: workaround,
        host_reason: reason,
        host_workaround: workaround,
    }
}

pub fn property_support(name: &str) -> PropertySupport {
    match name {
        // Logical & physical spacing
        "p" => full("p", "paddingTop/paddingBottom/paddingStart/paddingEnd", "paddingTop/Right/Bottom/Left"),
        "px" => full("px", "paddingStart/paddingEnd", "paddingLeft/paddingRight (RTL-aware)"),
        "py" => full("py", "paddingTop/paddingBottom", "paddingTop/paddingBottom"),
        "ps" => full("ps", "paddingStart", "paddingLeft (flips on RTL)"),
        "pe" => full("pe", "paddingEnd", "paddingRight (flips on RTL)"),
        "pt" => full("pt", "paddingTop", "paddingTop"),
        "pb" => full("pb", "paddingBottom", "paddingBottom"),
        "m" => full("m", "marginTop/marginBottom/marginStart/marginEnd", "marginTop/Right/Bottom/Left"),
        "mx" => full("mx", "marginStart/marginEnd", "marginLeft/marginRight (RTL-aware)"),
        "my" => full("my", "marginTop/marginBottom", "marginTop/marginBottom"),
        "ms" => full("ms", "marginStart", "marginLeft (flips on RTL)"),
        "me" => full("me", "marginEnd", "marginRight (flips on RTL)"),
        "mt" => full("mt", "marginTop", "marginTop"),
        "mb" => full("mb", "marginBottom", "marginBottom"),
        "inset" => full("inset", "top/bottom/start/end", "top/right/bottom/left"),
        "insetX" => full("insetX", "start/end", "left/right (RTL-aware)"),
        "insetY" => full("insetY", "top/bottom", "top/bottom"),
        "start" => full("start", "start", "left (flips on RTL)"),
        "end" => full("end", "end", "right (flips on RTL)"),
        "top" => full("top", "top", "top"),
        "bottom" => full("bottom", "bottom", "bottom"),
        "left" => full("left", "left", "left"),
        "right" => full("right", "right", "right"),
        "gap" => full("gap", "rowGap/columnGap", "rowGap/columnGap"),
        "gapX" => full("gapX", "columnGap", "columnGap"),
        "gapY" => full("gapY", "rowGap", "rowGap"),

        // Sizing
        "w" => full("w", "width", "width"),
        "h" => full("h", "height", "height"),
        "size" => full("size", "width/height", "width/height"),
        "minW" => full("minW", "minWidth", "minWidth"),
        "maxW" => full("maxW", "maxWidth", "maxWidth"),
        "minH" => filled_both("minH", "minHeight (scales with text size)", "minHeight (scales with text size)"),
        "maxH" => full("maxH", "maxHeight", "maxHeight"),
        "aspect" | "aspectRatio" => filled_both("aspectRatio", "aspectRatio (numeric or W/H)", "aspectRatio"),

        // Colors (with mix, alpha, OKLCH, scheme/theme resolution)
        "bg" => filled_both("bg", "backgroundColor", "backgroundColor"),
        "color" => filled_both("color", "color", "color"),

        // Borders & radius & outline
        "border" => full("border", "borderWidth/borderStyle/borderColor", "border*Width/borderColor"),
        "borderX" => full("borderX", "borderStartWidth/borderEndWidth/borderStartColor/borderEndColor", "borderLeftWidth/borderRightWidth/borderColor"),
        "borderY" => full("borderY", "borderTopWidth/borderBottomWidth/borderTopColor/borderBottomColor", "borderTopWidth/borderBottomWidth/borderColor"),
        "borderT" => full("borderT", "borderTopWidth/borderTopColor", "borderTopWidth/borderColor"),
        "borderB" => full("borderB", "borderBottomWidth/borderBottomColor", "borderBottomWidth/borderColor"),
        "borderS" => full("borderS", "borderStartWidth/borderStartColor", "borderLeftWidth/borderColor (RTL-aware)"),
        "borderE" => full("borderE", "borderEndWidth/borderEndColor", "borderRightWidth/borderColor (RTL-aware)"),
        "r" => filled_both("r", "borderRadius / logical corner radii", "borderRadius / corner radii"),
        "outline" => native_only(
            "outline",
            Support::Supported,
            "outlineWidth/outlineStyle/outlineColor",
            "Welt host protocol v1 does not define an outline record.",
            "Use border or a wrapping View with padding and borderColor.",
        ),
        "outlineOffset" => native_only(
            "outlineOffset",
            Support::Supported,
            "outlineOffset",
            "Welt host protocol v1 does not define outlineOffset.",
            "Use a wrapping View with padding for an offset focus ring.",
        ),

        // Layout & flex
        "display" => partial_both(
            "display",
            "display (flex | none | contents)",
            "display (flex | block | none)",
            "Phones use flexbox layout and do not support CSS grid, table, or inline display modes.",
            "Use display: \"flex\" with flexDirection and flexWrap, or nest <Text> for inline text.",
        ),
        "position" => partial_both(
            "position",
            "position (relative | absolute | static)",
            "position (relative | absolute)",
            "Phones do not support CSS fixed or sticky positioning in plain views.",
            "Use position: \"absolute\" inside a root overlay/Portal for fixed, or ScrollView stickyHeaderIndices for sticky.",
        ),
        "flex" => full("flex", "flexGrow/flexShrink/flexBasis", "flexGrow/flexShrink/flexBasis"),
        "grow" => full("grow", "flexGrow", "flexGrow"),
        "shrink" => full("shrink", "flexShrink", "flexShrink"),
        "basis" => full("basis", "flexBasis", "flexBasis"),
        "flexDirection" => full("flexDirection", "flexDirection", "flexDirection"),
        "flexWrap" => full("flexWrap", "flexWrap", "flexWrap"),
        "alignItems" => full("alignItems", "alignItems", "alignItems"),
        "alignSelf" => full("alignSelf", "alignSelf", "alignSelf"),
        "alignContent" => full("alignContent", "alignContent", "alignContent"),
        "justifyContent" => full("justifyContent", "justifyContent", "justifyContent"),
        "order" => native_only(
            "order",
            Support::Unsupported,
            "",
            "Host supports order (propId 40), whereas Yoga in React Native does not support CSS flex order.",
            "Reorder children in JSX instead of using CSS order.",
        ),
        "boxSizing" => full("boxSizing", "boxSizing", "boxSizing"),
        "overflow" => partial_both(
            "overflow",
            "overflow (visible | hidden | scroll)",
            "overflow (visible | hidden | scroll)",
            "React Native does not support overflow: \"auto\" or \"clip\" on plain views.",
            "Use overflow: \"hidden\" to clip, or wrap content in a <ScrollView>.",
        ),
        "overflowX" | "overflowY" => unsupported(
            "overflowX",
            "React Native views only support a single overflow property, not independent overflowX/overflowY.",
            "Use overflow: \"hidden\" to clip both axes, or <ScrollView horizontal> for axis scrolling.",
        ),
        "z" => full("z", "zIndex", "zIndex"),

        // Typography
        "text" => filled_both("text", "fontSize/lineHeight/fontWeight (scales with text size)", "fontSize/lineHeight/fontWeight"),
        "font" => full("font", "fontFamily", "fontFamily"),
        "fontSize" => full("fontSize", "fontSize", "fontSize"),
        "lineHeight" => filled_both("lineHeight", "lineHeight (resolves unitless ratios)", "lineHeight"),
        "fontWeight" | "fw" => full("fontWeight", "fontWeight", "fontWeight"),
        "fontStyle" => full("fontStyle", "fontStyle", "fontStyle"),
        "letterSpacing" => full("letterSpacing", "letterSpacing", "letterSpacing"),
        "textAlign" => filled_both("textAlign", "textAlign (start/end follow RTL)", "textAlign"),
        "textTransform" => native_only(
            "textTransform",
            Support::Supported,
            "textTransform",
            "Welt host protocol v1 does not have a textTransform style record.",
            "Transform the string before passing it to <Text>.",
        ),
        "textDecoration" => full("textDecoration", "textDecorationLine", "textDecoration"),
        "fontVariantNumeric" => native_only(
            "fontVariantNumeric",
            Support::Filled,
            "fontVariant",
            "Welt host protocol v1 does not have a fontVariant record.",
            "Use a monospaced font family or numeric text formatting.",
        ),
        "textShadow" => native_only(
            "textShadow",
            Support::Filled,
            "textShadowOffset/textShadowRadius/textShadowColor",
            "Welt host protocol v1 does not have textShadow records.",
            "Use a plain shadow or contrast surface behind the text.",
        ),
        "truncate" => native_only(
            "truncate",
            Support::Filled,
            "overflow: hidden + numberOfLines: 1, ellipsizeMode: tail",
            "Set numberOfLines={1} on <Text> directly for host truncation.",
            "Pass numberOfLines={1} on <Text>.",
        ),
        "userSelect" => native_only(
            "userSelect",
            Support::Supported,
            "userSelect",
            "Use the selectable prop on Welt <Text> (TEXT_FLAG_SELECTABLE).",
            "Set selectable on <Text>.",
        ),
        "verticalAlign" => native_only(
            "verticalAlign",
            Support::Supported,
            "verticalAlign",
            "Welt host protocol v1 uses flexbox alignItems instead of verticalAlign.",
            "Use alignItems: \"center\" on the parent container.",
        ),

        // Shadows, gradients, visuals, transforms, motion
        "shadow" => filled_both("shadow", "boxShadow (RN 0.8x New Architecture)", "shadowColor/Opacity/Radius/OffsetX/OffsetY"),
        "backgroundImage" => native_only(
            "backgroundImage",
            Support::Partial,
            "backgroundImage (linear-gradient / radial-gradient)",
            "Welt host protocol v1 does not carry CSS gradient strings in style records.",
            "Use a native gradient view or Image component for host backgrounds.",
        ),
        "opacity" => full("opacity", "opacity", "opacity"),
        "pointerEvents" => native_only(
            "pointerEvents",
            Support::Supported,
            "pointerEvents",
            "Set pointerEvents as a view prop on Welt host.",
            "Pass pointerEvents as a prop on the host view.",
        ),
        "cursor" => native_only(
            "cursor",
            Support::Partial,
            "cursor (auto | pointer for iPad/Mac)",
            "Welt phone host uses touch/pointer interaction styles without CSS cursor.",
            "Gate custom web cursors inside a web platform key: { web: { cursor: ... } }.",
        ),
        "objectFit" => native_only(
            "objectFit",
            Support::Supported,
            "objectFit",
            "Pass resizeMode prop on Welt <Image>.",
            "Use resizeMode on <Image>.",
        ),
        "transform" => filled_both("transform", "transform", "scaleX/scaleY/translateX/translateY/rotateDeg"),
        "translate" => filled_both("translate", "transform: [{ translateX }, { translateY }]", "translateX/translateY"),
        "scale" => filled_both("scale", "transform: [{ scale }]", "scaleX/scaleY"),
        "rotate" => filled_both("rotate", "transform: [{ rotate }]", "rotateDeg"),
        "transformOrigin" => native_only(
            "transformOrigin",
            Support::Supported,
            "transformOrigin",
            "Welt host protocol v1 pivots transforms around the layer center.",
            "Wrap the element or apply a translate before and after rotation/scale.",
        ),
        "backfaceVisibility" => native_only(
            "backfaceVisibility",
            Support::Supported,
            "backfaceVisibility",
            "Welt host protocol v1 does not define backfaceVisibility.",
            "Hide flipped faces by toggling opacity or mounting the active face.",
        ),
        "isolation" => native_only(
            "isolation",
            Support::Supported,
            "isolation",
            "Welt host protocol v1 does not define isolation.",
            "Group blended layers inside a dedicated container View.",
        ),
        "mixBlendMode" => native_only(
            "mixBlendMode",
            Support::Supported,
            "mixBlendMode",
            "Welt host protocol v1 does not define mixBlendMode.",
            "Pre-blend colors with mix() or alpha().",
        ),
        "filter" => native_only(
            "filter",
            Support::Partial,
            "filter (RN 0.8x New Architecture)",
            "Welt host protocol v1 does not define CSS filter strings.",
            "Use opacity or pre-computed color tokens with mix()/alpha().",
        ),
        "transition" | "duration" | "ease" | "delay" => filled_both(
            "transition",
            "Animated native driver / spring metadata",
            "Host table native transition descriptor",
        ),

        // Grid properties -> unsupported on phones
        "columns" | "rows" | "gridTemplateAreas" | "gridAutoFlow" | "gridAutoRows"
        | "gridAutoColumns" | "gridColumn" | "gridRow" | "justifyItems" | "placeItems"
        | "placeContent" => unsupported(
            "columns",
            "React Native and phone hosts use flexbox layout and do not support CSS Grid.",
            "Use flexDirection: \"row\" with flexWrap: \"wrap\" and gap, or a multi-column List.",
        ),

        // Web-only CSS properties with clear reasons and workarounds
        "backdropFilter" => unsupported(
            "backdropFilter",
            "React Native core views do not implement CSS backdrop-filter blur.",
            "Render a native blur view (such as expo-blur BlurView) behind the content, or gate under { web: ... }.",
        ),
        "clipPath" | "maskImage" => unsupported(
            "clipPath",
            "React Native core views do not implement arbitrary CSS clip-path or mask-image.",
            "Use overflow: \"hidden\" with border radius (r), or use a masked/SVG view.",
        ),
        "float" | "clear" => unsupported(
            "float",
            "Phones use flexbox layout and do not support CSS float or clear.",
            "Use flexDirection: \"row\" and justifyContent / alignSelf.",
        ),
        "visibility" => unsupported(
            "visibility",
            "React Native does not support CSS visibility: \"hidden\".",
            "Use opacity: 0 with pointerEvents: \"none\" to keep layout space, or display: \"none\" to collapse.",
        ),
        "backgroundSize" | "backgroundPosition" | "backgroundRepeat" | "backgroundClip" => unsupported(
            "backgroundSize",
            "React Native views do not support CSS background image positioning or tiling.",
            "Use an <Image> or <ImageBackground> with objectFit / resizeMode.",
        ),
        "objectPosition" => unsupported(
            "objectPosition",
            "React Native Image does not support CSS object-position.",
            "Position the <Image> inside an overflow: \"hidden\" container.",
        ),
        "fill" | "stroke" | "strokeWidth" | "strokeLinecap" | "strokeLinejoin"
        | "strokeDasharray" | "strokeDashoffset" | "vectorEffect" => unsupported(
            "fill",
            "SVG stroke and fill styles do not apply to React Native View styles.",
            "Pass fill and stroke props directly to your SVG element.",
        ),
        "caretColor" => unsupported(
            "caretColor",
            "React Native does not support CSS caret-color in StyleSheet.",
            "Pass selectionColor on <TextInput>.",
        ),
        "accentColor" => unsupported(
            "accentColor",
            "React Native does not support CSS accent-color in StyleSheet.",
            "Pass trackColor/thumbColor on <Switch> or tint props on native controls.",
        ),
        "content" => unsupported(
            "content",
            "React Native does not support CSS generated content.",
            "Render the text inside a <Text> child element.",
        ),
        "animation" => unsupported(
            "animation",
            "CSS @keyframes animation strings do not run on React Native StyleSheet.",
            "Use transition with Cordwain's native Animated / Spring helpers from cordwain/native.",
        ),
        "resize" | "appearance" | "touchAction" | "overscrollBehavior" | "scrollBehavior"
        | "scrollSnapType" | "scrollSnapAlign" | "scrollbarWidth" | "scrollbarColor"
        | "scrollbarGutter" | "overflowAnchor" | "scrollMarginBlock" | "scrollMarginInline"
        | "scrollPaddingBlock" | "scrollPaddingInline" => unsupported(
            "scrollBehavior",
            "CSS scrolling and browser form-control chrome properties do not apply to React Native StyleSheet.",
            "Configure scrolling via <ScrollView> props (bounces, pagingEnabled, snapToInterval, showsVerticalScrollIndicator).",
        ),
        "textOverflow" | "whiteSpace" | "wordBreak" | "overflowWrap" | "hyphens"
        | "writingMode" | "unicodeBidi" | "textWrap" | "textIndent" | "textUnderlineOffset"
        | "fontStretch" | "fontFeatureSettings" | "tabSize" | "orphans" | "widows" => unsupported(
            "whiteSpace",
            "This CSS text layout property is not supported by React Native StyleSheet.",
            "Use truncate: true or <Text numberOfLines={...} ellipsizeMode=\"tail\">, and I18nManager for RTL.",
        ),
        "listStyle" => unsupported(
            "listStyle",
            "React Native has no HTML list markers.",
            "Render bullet or number markers as explicit <Text> children.",
        ),
        "borderCollapse" | "tableLayout" | "borderSpacing" => unsupported(
            "borderCollapse",
            "React Native has no CSS table layout engine.",
            "Build tables with flexbox rows/columns or a virtualized list.",
        ),
        "contain" | "contentVisibility" | "containIntrinsicSize" | "container"
        | "containerType" | "containerName" => unsupported(
            "container",
            "CSS containment and container-type declarations do not apply to React Native StyleSheet.",
            "Wrap the container in <Container> from cordwain/native to drive @sm / @<N container queries via onLayout.",
        ),
        "willChange" | "transitionBehavior" | "transformStyle" | "perspective" | "colorScheme" => unsupported(
            "willChange",
            "This CSS rendering hint is not part of React Native StyleSheet.",
            "For 3D perspective add { perspective: n } inside transform; for color scheme use <Theme> from cordwain/native; otherwise gate under { web: ... }.",
        ),
        _ => unsupported(
            "unknown",
            "This CSS property is not supported on native targets.",
            "Gate web-only styling under a `web` condition key, or use a React Native component prop.",
        ),
    }
}

#[derive(Debug, Clone, Copy)]
pub struct ConditionSupport {
    pub name: &'static str,
    pub web: Support,
    pub native: Support,
    pub host: Support,
    pub reason: &'static str,
    pub workaround: &'static str,
}

pub fn condition_support(name: &str) -> ConditionSupport {
    if name.starts_with("supports(") {
        return ConditionSupport {
            name: "supports(...)",
            web: Support::Supported,
            native: Support::Unsupported,
            host: Support::Unsupported,
            reason: "CSS @supports queries do not exist on native platforms.",
            workaround: "Use platform keys (`web`, `native`, `ios`, `android`) instead.",
        };
    }
    if name.starts_with("groupHover/") || name.starts_with("groupFocus/") {
        return ConditionSupport {
            name: "group*",
            web: Support::Supported,
            native: Support::Filled,
            host: Support::Filled,
            reason: "",
            workaround: "",
        };
    }
    if name.starts_with("peerHover/") || name.starts_with("peerChecked/") {
        return ConditionSupport {
            name: "peer*",
            web: Support::Supported,
            native: Support::Filled,
            host: Support::Filled,
            reason: "",
            workaround: "",
        };
    }
    if name.starts_with('@') || name.starts_with('<') || name.starts_with(">=") {
        return ConditionSupport {
            name: "width-query",
            web: Support::Supported,
            native: Support::Filled,
            host: Support::Filled,
            reason: "",
            workaround: "",
        };
    }
    match name {
        "print" => ConditionSupport {
            name: "print",
            web: Support::Supported,
            native: Support::Unsupported,
            host: Support::Unsupported,
            reason: "Phones do not evaluate CSS @media print rules on live views.",
            workaround: "Gate print styles under `web` or pass a print mode prop when rendering PDF/print views.",
        },
        "forcedColors" => ConditionSupport {
            name: "forcedColors",
            web: Support::Supported,
            native: Support::Unsupported,
            host: Support::Unsupported,
            reason: "Windows Forced Colors mode does not exist on iOS or Android.",
            workaround: "Use the `contrast` condition for iOS Increase Contrast / high-contrast mode, or gate under `web`.",
        },
        "rtl" | "light" | "dark" | "portrait" | "landscape" | "contrast" | "touch"
        | "hover" | "within" | "focus" | "open" | "selected" | "checked" | "press"
        | "invalid" | "disabled" | "enter" | "reduced" | "groupHover" | "peerHover"
        | "peerFocus" | "peerChecked" | "web" | "native" | "ios" | "android" => ConditionSupport {
            name: "named",
            web: Support::Supported,
            native: Support::Filled,
            host: Support::Filled,
            reason: "",
            workaround: "",
        },
        // Screen names (sm, md, lg, xl, custom)
        _ => ConditionSupport {
            name: "screen",
            web: Support::Supported,
            native: Support::Filled,
            host: Support::Filled,
            reason: "",
            workaround: "",
        },
    }
}

pub fn pseudo_element_workaround(pseudo: &str) -> (&'static str, &'static str) {
    match pseudo {
        "::placeholder" => (
            "React Native does not support CSS ::placeholder pseudo-elements.",
            "Pass the placeholderTextColor prop on <TextInput>.",
        ),
        "::selection" => (
            "React Native does not support CSS ::selection pseudo-elements.",
            "Pass the selectionColor prop on <TextInput> or <Text>.",
        ),
        "::before" | "::after" => (
            "React Native views cannot generate CSS ::before or ::after pseudo-elements.",
            "Render an explicit child <View> or <Text> element instead.",
        ),
        "::backdrop" => (
            "React Native does not support CSS ::backdrop pseudo-elements.",
            "Render an absolute-positioned backdrop <View> with bg: \"scrim\" behind the modal.",
        ),
        _ => (
            "React Native views do not support CSS pseudo-elements.",
            "Render an explicit child element or use the matching React Native component prop.",
        ),
    }
}

/// Generates the deterministic platform capability matrix JSON straight from the compiler.
pub fn platform_matrix_json() -> String {
    let mut names = all_property_names();
    names.sort_unstable();
    names.dedup();

    let mut out = String::with_capacity(16_384);
    out.push_str("{\"version\":1,\"targets\":[\"web\",\"native\",\"ios\",\"android\",\"host\"],\"properties\":{");
    for (i, prop) in names.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let info = property_support(prop);
        write_str(&mut out, prop);
        out.push_str(":{\"web\":");
        write_str(&mut out, info.web.as_str());
        out.push_str(",\"native\":");
        write_str(&mut out, info.native.as_str());
        out.push_str(",\"ios\":");
        write_str(&mut out, info.ios.as_str());
        out.push_str(",\"android\":");
        write_str(&mut out, info.android.as_str());
        out.push_str(",\"host\":");
        write_str(&mut out, info.host.as_str());
        if !info.native_mapping.is_empty() {
            out.push_str(",\"nativeMapping\":");
            write_str(&mut out, info.native_mapping);
        }
        if !info.host_mapping.is_empty() {
            out.push_str(",\"hostMapping\":");
            write_str(&mut out, info.host_mapping);
        }
        if !info.native_reason.is_empty() {
            out.push_str(",\"reason\":");
            write_str(&mut out, info.native_reason);
            out.push_str(",\"workaround\":");
            write_str(&mut out, info.native_workaround);
        } else if !info.host_reason.is_empty() {
            out.push_str(",\"hostReason\":");
            write_str(&mut out, info.host_reason);
            out.push_str(",\"hostWorkaround\":");
            write_str(&mut out, info.host_workaround);
        }
        out.push('}');
    }
    out.push_str("},\"conditions\":{");
    let conds = [
        "rtl", "light", "dark", "sm", "md", "lg", "xl", "@sm", "@md", "<N", ">=N", "@<N", "@>=N",
        "portrait", "landscape", "contrast", "forcedColors", "supports(...)",
        "touch", "groupHover", "groupHover/<name>", "groupFocus/<name>",
        "peerHover", "peerHover/<name>", "peerFocus", "peerChecked", "peerChecked/<name>",
        "hover", "within", "focus", "open", "selected", "checked", "press", "invalid", "disabled",
        "enter", "reduced", "print", "web", "native", "ios", "android",
    ];
    for (i, c) in conds.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let key = if *c == "supports(...)" { "supports(x)" } else { *c };
        let cs = condition_support(key);
        write_str(&mut out, c);
        out.push_str(":{\"web\":");
        write_str(&mut out, cs.web.as_str());
        out.push_str(",\"native\":");
        write_str(&mut out, cs.native.as_str());
        out.push_str(",\"host\":");
        write_str(&mut out, cs.host.as_str());
        if !cs.reason.is_empty() {
            out.push_str(",\"reason\":");
            write_str(&mut out, cs.reason);
            out.push_str(",\"workaround\":");
            write_str(&mut out, cs.workaround);
        }
        out.push('}');
    }
    out.push_str("},\"pseudoElements\":{");
    for (i, p) in PSEUDO_ELEMENTS.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let (reason, workaround) = pseudo_element_workaround(p);
        write_str(&mut out, p);
        out.push_str(":{\"web\":\"supported\",\"native\":\"unsupported\",\"host\":\"unsupported\",\"reason\":");
        write_str(&mut out, reason);
        out.push_str(",\"workaround\":");
        write_str(&mut out, workaround);
        out.push('}');
    }
    out.push_str("}}");
    out
}
