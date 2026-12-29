//! Property table: every longhand, shorthand, specificity level, special handler and hint.

use std::borrow::Cow;
use crate::config::ScaleName;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Color,
    Length,
    Number,
    Raw,
    Content,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CssProps {
    Static(&'static [&'static str]),
    Owned(String),
}

impl CssProps {
    pub fn as_strs(&self) -> Vec<&str> {
        match self {
            CssProps::Static(s) => s.to_vec(),
            CssProps::Owned(s) => vec![s.as_str()],
        }
    }

    pub fn to_strings(&self) -> Vec<String> {
        match self {
            CssProps::Static(s) => s.iter().map(|p| (*p).to_string()).collect(),
            CssProps::Owned(s) => vec![s.clone()],
        }
    }

    #[inline]
    pub fn for_each(&self, mut f: impl FnMut(usize, &str)) {
        match self {
            CssProps::Static(s) => {
                for (i, p) in s.iter().enumerate() {
                    f(i, p);
                }
            }
            CssProps::Owned(s) => f(0, s.as_str()),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Longhand {
    pub key: Cow<'static, str>,
    pub css: CssProps,
    pub kind: Kind,
    pub scale: Option<ScaleName>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Special {
    Text,
    Flex,
    Border,
    Animation,
    Truncate,
    Container,
    Columns,
}

#[derive(Debug, Clone)]
pub struct Property {
    pub longhands: Vec<Longhand>,
    pub level: i8,
    pub special: Option<Special>,
}

pub const PSEUDO_ELEMENTS: [&str; 7] = [
    "::before",
    "::after",
    "::placeholder",
    "::backdrop",
    "::marker",
    "::selection",
    "::file-selector-button",
];

pub fn is_pseudo_element(name: &str) -> bool {
    PSEUDO_ELEMENTS.contains(&name)
}

pub const RAW_PROPS: &[&str] = &[
    "display", "position", "visibility", "isolation", "boxSizing", "float", "clear",
    "flexDirection", "flexWrap", "alignSelf", "alignContent", "justifyContent", "justifySelf",
    "gridTemplateAreas", "gridAutoFlow", "gridAutoRows", "gridAutoColumns", "gridColumn", "gridRow",
    "cursor", "pointerEvents", "touchAction", "resize", "appearance",
    "overscrollBehavior", "scrollBehavior", "scrollSnapType", "scrollSnapAlign", "scrollbarWidth",
    "scrollbarColor", "scrollbarGutter", "overflowAnchor",
    "textAlign", "textTransform", "textDecoration", "textUnderlineOffset", "wordBreak",
    "overflowWrap", "hyphens",
    "fontStyle", "fontStretch", "fontVariantNumeric", "fontFeatureSettings", "writingMode",
    "unicodeBidi", "verticalAlign",
    "listStyle", "objectFit", "objectPosition", "backgroundImage", "backgroundSize",
    "backgroundPosition", "backgroundRepeat", "backgroundClip",
    "filter", "backdropFilter", "mixBlendMode", "clipPath", "maskImage", "textShadow",
    "transitionBehavior", "transform", "transformOrigin", "transformStyle", "transformBox",
    "perspective", "rotate", "backfaceVisibility", "willChange",
    "contain", "contentVisibility", "containIntrinsicSize", "containerName",
    "borderCollapse", "tableLayout", "colorScheme", "strokeLinecap", "strokeLinejoin",
    "strokeDasharray", "vectorEffect",
];

pub fn hint_for(name: &str) -> Option<&'static str> {
    match name {
        "padding" => Some("p"),
        "paddingLeft" | "pl" => Some("ps"),
        "paddingRight" | "pr" => Some("pe"),
        "paddingTop" => Some("pt"),
        "paddingBottom" => Some("pb"),
        "paddingInline" => Some("px"),
        "paddingBlock" => Some("py"),
        "margin" => Some("m"),
        "marginLeft" | "ml" => Some("ms"),
        "marginRight" | "mr" => Some("me"),
        "marginTop" => Some("mt"),
        "marginBottom" => Some("mb"),
        "marginInline" => Some("mx"),
        "marginBlock" => Some("my"),
        "width" => Some("w"),
        "height" => Some("h"),
        "minWidth" => Some("minW"),
        "maxWidth" => Some("maxW"),
        "minHeight" => Some("minH"),
        "maxHeight" => Some("maxH"),
        "background" | "backgroundColor" => Some("bg"),
        "borderRadius" | "radius" => Some("r"),
        "boxShadow" => Some("shadow"),
        "zIndex" => Some("z"),
        "flexGrow" => Some("grow"),
        "flexShrink" => Some("shrink"),
        "flexBasis" => Some("basis"),
        "fontFamily" => Some("font"),
        "rowGap" => Some("gapY"),
        "columnGap" => Some("gapX"),
        "gridTemplateColumns" => Some("columns"),
        "gridTemplateRows" => Some("rows"),
        "borderTop" => Some("borderT"),
        "borderBottom" => Some("borderB"),
        "borderLeft" => Some("borderS"),
        "borderRight" => Some("borderE"),
        "borderColor" => Some("border"),
        "insetInlineStart" => Some("start"),
        "insetInlineEnd" => Some("end"),
        "transitionProperty" => Some("transition"),
        "transitionDuration" => Some("duration"),
        "transitionTimingFunction" => Some("ease"),
        "transitionDelay" => Some("delay"),
        _ => None,
    }
}

fn kebab(name: &str) -> String {
    let mut out = String::with_capacity(name.len() + 4);
    for ch in name.chars() {
        if ch.is_ascii_uppercase() {
            out.push('-');
            out.push(ch.to_ascii_lowercase());
        } else {
            out.push(ch);
        }
    }
    out
}

const fn lh(key: &'static str, css: &'static [&'static str], kind: Kind, scale: Option<ScaleName>) -> Longhand {
    Longhand {
        key: Cow::Borrowed(key),
        css: CssProps::Static(css),
        kind,
        scale,
    }
}

pub fn lookup_longhand(key: &str) -> Option<Longhand> {
    match key {
        "ps" => Some(lh("ps", &["padding-inline-start"], Kind::Length, Some(ScaleName::Space))),
        "pe" => Some(lh("pe", &["padding-inline-end"], Kind::Length, Some(ScaleName::Space))),
        "pt" => Some(lh("pt", &["padding-top"], Kind::Length, Some(ScaleName::Space))),
        "pb" => Some(lh("pb", &["padding-bottom"], Kind::Length, Some(ScaleName::Space))),
        "ms" => Some(lh("ms", &["margin-inline-start"], Kind::Length, Some(ScaleName::Space))),
        "me" => Some(lh("me", &["margin-inline-end"], Kind::Length, Some(ScaleName::Space))),
        "mt" => Some(lh("mt", &["margin-top"], Kind::Length, Some(ScaleName::Space))),
        "mb" => Some(lh("mb", &["margin-bottom"], Kind::Length, Some(ScaleName::Space))),
        "start" => Some(lh("start", &["inset-inline-start"], Kind::Length, Some(ScaleName::Space))),
        "end" => Some(lh("end", &["inset-inline-end"], Kind::Length, Some(ScaleName::Space))),
        "top" => Some(lh("top", &["top"], Kind::Length, Some(ScaleName::Space))),
        "bottom" => Some(lh("bottom", &["bottom"], Kind::Length, Some(ScaleName::Space))),
        "left" => Some(lh("left", &["left"], Kind::Length, Some(ScaleName::Space))),
        "right" => Some(lh("right", &["right"], Kind::Length, Some(ScaleName::Space))),
        "w" => Some(lh("w", &["width"], Kind::Length, Some(ScaleName::Control))),
        "h" => Some(lh("h", &["height"], Kind::Length, Some(ScaleName::Control))),
        "minW" => Some(lh("minW", &["min-width"], Kind::Length, Some(ScaleName::Control))),
        "maxW" => Some(lh("maxW", &["max-width"], Kind::Length, Some(ScaleName::Control))),
        "minH" => Some(lh("minH", &["min-height"], Kind::Length, Some(ScaleName::Control))),
        "maxH" => Some(lh("maxH", &["max-height"], Kind::Length, Some(ScaleName::Control))),
        "gapX" => Some(lh("gapX", &["column-gap"], Kind::Length, Some(ScaleName::Space))),
        "gapY" => Some(lh("gapY", &["row-gap"], Kind::Length, Some(ScaleName::Space))),
        "bg" => Some(lh("bg", &["background-color"], Kind::Color, None)),
        "color" => Some(lh("color", &["color"], Kind::Color, None)),
        "fill" => Some(lh("fill", &["fill"], Kind::Color, None)),
        "stroke" => Some(lh("stroke", &["stroke"], Kind::Color, None)),
        "caretColor" => Some(lh("caretColor", &["caret-color"], Kind::Color, None)),
        "accentColor" => Some(lh("accentColor", &["accent-color"], Kind::Color, None)),
        "borderT" => Some(lh("borderT", &["border-top"], Kind::Raw, None)),
        "borderB" => Some(lh("borderB", &["border-bottom"], Kind::Raw, None)),
        "borderS" => Some(lh("borderS", &["border-inline-start"], Kind::Raw, None)),
        "borderE" => Some(lh("borderE", &["border-inline-end"], Kind::Raw, None)),
        "outline" => Some(lh("outline", &["outline"], Kind::Raw, None)),
        "outlineOffset" => Some(lh("outlineOffset", &["outline-offset"], Kind::Length, None)),
        "r" => Some(lh("r", &["border-radius"], Kind::Length, Some(ScaleName::Radius))),
        "overflowX" => Some(lh("overflowX", &["overflow-x"], Kind::Raw, None)),
        "overflowY" => Some(lh("overflowY", &["overflow-y"], Kind::Raw, None)),
        "grow" => Some(lh("grow", &["flex-grow"], Kind::Number, None)),
        "shrink" => Some(lh("shrink", &["flex-shrink"], Kind::Number, None)),
        "basis" => Some(lh("basis", &["flex-basis"], Kind::Length, None)),
        "font" => Some(lh("font", &["font-family"], Kind::Raw, Some(ScaleName::Font))),
        "fontSize" => Some(lh("fontSize", &["font-size"], Kind::Length, None)),
        "lineHeight" => Some(lh("lineHeight", &["line-height"], Kind::Length, None)),
        "fontWeight" => Some(lh("fontWeight", &["font-weight"], Kind::Number, None)),
        "letterSpacing" => Some(lh("letterSpacing", &["letter-spacing"], Kind::Length, None)),
        "textOverflow" => Some(lh("textOverflow", &["text-overflow"], Kind::Raw, None)),
        "whiteSpace" => Some(lh("whiteSpace", &["white-space"], Kind::Raw, None)),
        "containerType" => Some(lh("containerType", &["container-type"], Kind::Raw, None)),
        "columns" => Some(lh("columns", &["grid-template-columns"], Kind::Raw, None)),
        "alignItems" => Some(lh("alignItems", &["align-items"], Kind::Raw, None)),
        "justifyItems" => Some(lh("justifyItems", &["justify-items"], Kind::Raw, None)),
        "rows" => Some(lh("rows", &["grid-template-rows"], Kind::Raw, None)),
        "shadow" => Some(lh("shadow", &["box-shadow"], Kind::Raw, Some(ScaleName::Shadow))),
        "z" => Some(lh("z", &["z-index"], Kind::Number, Some(ScaleName::Z))),
        "transition" => Some(lh("transition", &["transition-property"], Kind::Raw, None)),
        "duration" => Some(lh("duration", &["transition-duration"], Kind::Raw, Some(ScaleName::Dur))),
        "ease" => Some(lh("ease", &["transition-timing-function"], Kind::Raw, Some(ScaleName::Ease))),
        "delay" => Some(lh("delay", &["transition-delay"], Kind::Raw, Some(ScaleName::Dur))),
        "animation" => Some(lh("animation", &["animation"], Kind::Raw, None)),
        "content" => Some(lh("content", &["content"], Kind::Content, None)),
        "userSelect" => Some(lh("userSelect", &["-webkit-user-select", "user-select"], Kind::Raw, None)),
        "translate" => Some(lh("translate", &["translate"], Kind::Length, None)),
        "textWrap" => Some(lh("textWrap", &["text-wrap-style"], Kind::Raw, None)),
        "textIndent" => Some(lh("textIndent", &["text-indent"], Kind::Length, None)),
        "strokeWidth" => Some(lh("strokeWidth", &["stroke-width"], Kind::Number, None)),
        "opacity" | "order" | "scale" | "aspectRatio" | "tabSize" | "orphans" | "widows" | "strokeDashoffset" => {
            Some(Longhand { key: Cow::Owned(key.to_string()), css: CssProps::Owned(kebab(key)), kind: Kind::Number, scale: None })
        }
        "scrollMarginBlock" | "scrollMarginInline" | "scrollPaddingBlock" | "scrollPaddingInline" | "borderSpacing" => {
            Some(Longhand { key: Cow::Owned(key.to_string()), css: CssProps::Owned(kebab(key)), kind: Kind::Length, scale: Some(ScaleName::Space) })
        }
        _ => {
            if RAW_PROPS.contains(&key) {
                Some(Longhand { key: Cow::Owned(key.to_string()), css: CssProps::Owned(kebab(key)), kind: Kind::Raw, scale: None })
            } else {
                None
            }
        }
    }
}

fn sh(keys: &[&str], level: i8, special: Option<Special>) -> Property {
    Property {
        longhands: keys.iter().filter_map(|k| lookup_longhand(k)).collect(),
        level,
        special,
    }
}

pub fn property(name: &str) -> Option<Property> {
    match name {
        "px" => Some(sh(&["ps", "pe"], 1, None)),
        "py" => Some(sh(&["pt", "pb"], 1, None)),
        "p" => Some(sh(&["pt", "pb", "ps", "pe"], 0, None)),
        "mx" => Some(sh(&["ms", "me"], 1, None)),
        "my" => Some(sh(&["mt", "mb"], 1, None)),
        "m" => Some(sh(&["mt", "mb", "ms", "me"], 0, None)),
        "insetX" => Some(sh(&["start", "end"], 1, None)),
        "insetY" => Some(sh(&["top", "bottom"], 1, None)),
        "inset" => Some(sh(&["top", "bottom", "start", "end"], 0, None)),
        "size" => Some(sh(&["w", "h"], 0, None)),
        "gap" => Some(sh(&["gapY", "gapX"], 0, None)),
        "borderT" => Some(sh(&["borderT"], 2, Some(Special::Border))),
        "borderB" => Some(sh(&["borderB"], 2, Some(Special::Border))),
        "borderS" => Some(sh(&["borderS"], 2, Some(Special::Border))),
        "borderE" => Some(sh(&["borderE"], 2, Some(Special::Border))),
        "borderX" => Some(sh(&["borderS", "borderE"], 1, Some(Special::Border))),
        "borderY" => Some(sh(&["borderT", "borderB"], 1, Some(Special::Border))),
        "border" => Some(sh(&["borderT", "borderB", "borderS", "borderE"], 0, Some(Special::Border))),
        "outline" => Some(sh(&["outline"], 0, Some(Special::Border))),
        "overflow" => Some(sh(&["overflowX", "overflowY"], 0, None)),
        "flex" => Some(sh(&["grow", "shrink", "basis"], 0, Some(Special::Flex))),
        "text" => Some(sh(&["fontSize", "lineHeight", "fontWeight"], 0, Some(Special::Text))),
        "fw" => Some(sh(&["fontWeight"], 9, None)),
        "truncate" => Some(sh(&["overflowX", "overflowY", "textOverflow", "whiteSpace"], -1, Some(Special::Truncate))),
        "container" => Some(sh(&["containerType"], 0, Some(Special::Container))),
        "columns" => Some(sh(&["columns"], 0, Some(Special::Columns))),
        "rows" => Some(sh(&["rows"], 0, Some(Special::Columns))),
        "placeItems" => Some(sh(&["alignItems", "justifyItems"], 0, None)),
        "placeContent" => Some(sh(&["alignContent", "justifyContent"], 0, None)),
        "aspect" => Some(sh(&["aspectRatio"], 9, None)),
        "animation" => Some(sh(&["animation"], 0, Some(Special::Animation))),
        _ => lookup_longhand(name).map(|l| Property { longhands: vec![l], level: 9, special: None }),
    }
}

pub fn all_property_names() -> Vec<&'static str> {
    let mut names = vec![
        "p", "px", "py", "ps", "pe", "pt", "pb",
        "m", "mx", "my", "ms", "me", "mt", "mb",
        "inset", "insetX", "insetY", "start", "end", "top", "bottom", "left", "right",
        "w", "h", "minW", "maxW", "minH", "maxH", "size",
        "gap", "gapX", "gapY",
        "bg", "color", "fill", "stroke", "caretColor", "accentColor",
        "border", "borderX", "borderY", "borderT", "borderB", "borderS", "borderE",
        "outline", "outlineOffset", "r",
        "overflow", "overflowX", "overflowY",
        "flex", "grow", "shrink", "basis",
        "font", "fontSize", "lineHeight", "fontWeight", "fw", "text", "letterSpacing",
        "textOverflow", "whiteSpace", "truncate",
        "containerType", "container",
        "columns", "rows", "alignItems", "justifyItems", "placeItems", "placeContent",
        "shadow", "z", "transition", "duration", "ease", "delay", "animation",
        "content", "userSelect", "translate", "textWrap", "textIndent", "strokeWidth",
        "opacity", "order", "scale", "aspect", "aspectRatio", "tabSize", "orphans", "widows", "strokeDashoffset",
        "scrollMarginBlock", "scrollMarginInline", "scrollPaddingBlock", "scrollPaddingInline", "borderSpacing",
    ];
    names.extend_from_slice(RAW_PROPS);
    names
}
