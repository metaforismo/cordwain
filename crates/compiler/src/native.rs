//! Native back end for Cordwain: compiles resolved IR/slots into frozen React Native 0.8x
//! (New Architecture) StyleSheet-shaped style tables with runtime slots and minimal dependency masks.

use std::collections::{BTreeMap, BTreeSet};

use crate::atoms::{DynamicSpec, Origin, Target};
use crate::conditions::{condition_key, order_of, Condition};
use crate::config::{Config, ScaleName, TokenValue};
use crate::ir::ValueIr;
use crate::json::{self, write_str};
use crate::native_color::{parse_color, split_top_level};
use crate::native_matrix::{condition_support, property_support, pseudo_element_workaround, Support};
use crate::properties::Special;
use crate::tree::Test;
use crate::value::{format_js_number, StyleVal, ValueError};

// Reactive dependency bitmask (mirrored identically in packages/cordwain/src/native/env.ts).
pub const DEP_THEME: u32 = 1 << 0;
pub const DEP_SCHEME: u32 = 1 << 1;
pub const DEP_SIZE: u32 = 1 << 2;
pub const DEP_ORIENTATION: u32 = 1 << 3;
pub const DEP_TEXT_SIZE: u32 = 1 << 4;
pub const DEP_RTL: u32 = 1 << 5;
pub const DEP_REDUCED: u32 = 1 << 6;
pub const DEP_CONTRAST: u32 = 1 << 7;
pub const DEP_TOUCH: u32 = 1 << 8;
pub const DEP_CONTAINER: u32 = 1 << 9;
pub const DEP_GROUP: u32 = 1 << 10;
pub const DEP_PEER: u32 = 1 << 11;
pub const DEP_STATE: u32 = 1 << 12;

#[derive(Debug, Clone, PartialEq)]
pub struct BoxShadowLayer {
    pub offset_x: f64,
    pub offset_y: f64,
    pub blur_radius: f64,
    pub spread_distance: f64,
    pub color: String,
    pub inset: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub enum NativeVal {
    Num(f64),
    Str(String),
    Bool(bool),
    BoxShadow(Vec<BoxShadowLayer>),
    Transform(Vec<(String, TransformArg)>),
    FontVariant(Vec<String>),
    Offset(f64, f64),
    /// Dynamic numeric evaluated against current env (never stored directly in StyleSheet.create).
    Fluid {
        min: f64,
        max: f64,
        min_w: f64,
        max_w: f64,
    },
    /// Viewport-relative unit (`vw`/`dvw` or `vh`/`dvh`/`svh`/`lvh`).
    Viewport {
        value: f64,
        axis: char,
    },
    /// Font-size / rem / em / lh unit scaled by `fontScale`.
    FontUnit {
        px_at_1: f64,
    },
    /// `minH` scaled with `Math.max(1, fontScale)` so hit targets expand with Dynamic Type.
    ScaledMinH {
        px_at_1: f64,
    },
    /// Unitless line-height multiplier resolved against active `fontSize`.
    LineHeightFactor {
        factor: f64,
    },
    /// Logical textAlign `"start"` or `"end"` resolved against RTL.
    LogicalTextAlign {
        is_end: bool,
    },
}

#[derive(Debug, Clone, PartialEq)]
pub enum TransformArg {
    Num(f64),
    Str(String),
}

impl NativeVal {
    pub fn is_dynamic_env(&self) -> bool {
        matches!(
            self,
            NativeVal::Fluid { .. }
                | NativeVal::Viewport { .. }
                | NativeVal::FontUnit { .. }
                | NativeVal::ScaledMinH { .. }
                | NativeVal::LineHeightFactor { .. }
                | NativeVal::LogicalTextAlign { .. }
        )
    }

    pub fn write_static_json(&self, out: &mut String) {
        match self {
            NativeVal::Num(n) => out.push_str(&format_js_number(*n)),
            NativeVal::Str(s) => write_str(out, s),
            NativeVal::Bool(b) => out.push_str(if *b { "true" } else { "false" }),
            NativeVal::BoxShadow(layers) => {
                out.push('[');
                for (i, l) in layers.iter().enumerate() {
                    if i > 0 {
                        out.push(',');
                    }
                    out.push_str(&format!(
                        "{{\"offsetX\":{},\"offsetY\":{},\"blurRadius\":{},\"spreadDistance\":{},\"color\":",
                        format_js_number(l.offset_x),
                        format_js_number(l.offset_y),
                        format_js_number(l.blur_radius),
                        format_js_number(l.spread_distance),
                    ));
                    write_str(out, &l.color);
                    if l.inset {
                        out.push_str(",\"inset\":true");
                    }
                    out.push('}');
                }
                out.push(']');
            }
            NativeVal::Transform(items) => {
                out.push('[');
                for (i, (k, v)) in items.iter().enumerate() {
                    if i > 0 {
                        out.push(',');
                    }
                    out.push('{');
                    write_str(out, k);
                    out.push(':');
                    match v {
                        TransformArg::Num(n) => out.push_str(&format_js_number(*n)),
                        TransformArg::Str(s) => write_str(out, s),
                    }
                    out.push('}');
                }
                out.push(']');
            }
            NativeVal::FontVariant(list) => {
                out.push('[');
                for (i, item) in list.iter().enumerate() {
                    if i > 0 {
                        out.push(',');
                    }
                    write_str(out, item);
                }
                out.push(']');
            }
            NativeVal::Offset(w, h) => {
                out.push_str(&format!(
                    "{{\"width\":{},\"height\":{}}}",
                    format_js_number(*w),
                    format_js_number(*h)
                ));
            }
            NativeVal::ScaledMinH { px_at_1 } | NativeVal::FontUnit { px_at_1 } => {
                out.push_str(&format_js_number(*px_at_1));
            }
            NativeVal::Fluid { min, .. } => out.push_str(&format_js_number(*min)),
            NativeVal::Viewport { value, .. } => out.push_str(&format_js_number(*value)),
            NativeVal::LineHeightFactor { factor } => out.push_str(&format_js_number(factor * 16.0)),
            NativeVal::LogicalTextAlign { is_end } => {
                write_str(out, if *is_end { "right" } else { "left" });
            }
        }
    }

    pub fn write_dyn_json(&self, out: &mut String) {
        match self {
            NativeVal::Fluid { min, max, min_w, max_w } => {
                out.push_str(&format!(
                    "{{\"k\":\"fluid\",\"min\":{},\"max\":{},\"minW\":{},\"maxW\":{}}}",
                    format_js_number(*min),
                    format_js_number(*max),
                    format_js_number(*min_w),
                    format_js_number(*max_w),
                ));
            }
            NativeVal::Viewport { value, axis } => {
                out.push_str(&format!(
                    "{{\"k\":\"vp\",\"v\":{},\"a\":\"{axis}\"}}",
                    format_js_number(*value),
                ));
            }
            NativeVal::FontUnit { px_at_1 } => {
                out.push_str(&format!("{{\"k\":\"font\",\"v\":{}}}", format_js_number(*px_at_1)));
            }
            NativeVal::ScaledMinH { px_at_1 } => {
                out.push_str(&format!("{{\"k\":\"minH\",\"v\":{}}}", format_js_number(*px_at_1)));
            }
            NativeVal::LineHeightFactor { factor } => {
                out.push_str(&format!("{{\"k\":\"lh\",\"f\":{}}}", format_js_number(*factor)));
            }
            NativeVal::LogicalTextAlign { is_end } => {
                out.push_str(&format!(
                    "{{\"k\":\"align\",\"end\":{}}}",
                    if *is_end { "true" } else { "false" }
                ));
            }
            _ => self.write_static_json(out),
        }
    }
}

/// Token/color expression kept on a table entry so runtime `<Theme tokens={...}>` overrides can recompute it.
#[derive(Debug, Clone, PartialEq)]
pub struct TokenBinding {
    pub kind: &'static str, // "color" | "shadow" | "gradient" | "space" | "radius" | "control" | "width" | "font" | "z" | "text"
    pub expr: String,
    pub part: Option<&'static str>, // for text ("size" | "line" | "weight")
}

/// One resolved declaration produced for native (before merging into a table entry).
#[derive(Debug, Clone)]
pub struct NativeAtom {
    pub origin: Origin,
    pub longhand: String,
    pub prop_name: String,
    pub conditions: Vec<Condition>,
    pub cond_key: String,
    pub order: String,
    pub deps: u32,
    /// Per-scheme static RN properties (`"light"`, `"dark"`, plus configured themes).
    /// When `scheme_dependent == false`, `light` holds the single scheme-invariant map.
    pub scheme_dependent: bool,
    pub light: BTreeMap<String, NativeVal>,
    pub dark: BTreeMap<String, NativeVal>,
    pub themes: BTreeMap<String, BTreeMap<String, NativeVal>>,
    /// Runtime token bindings for ad-hoc `<Theme tokens={...}>` overrides.
    pub token_bindings: BTreeMap<String, TokenBinding>,
    /// Extra non-style props (e.g. `numberOfLines: 1, ellipsizeMode: "tail"` for `truncate: true`).
    pub extra_props: BTreeMap<String, NativeVal>,
    /// Motion metadata (`transition`, `duration`, `ease`, `delay`).
    pub motion: BTreeMap<String, String>,
    /// If dynamic runtime value (slot), describes how to convert the runtime value.
    pub slot: Option<NativeSlotSpec>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct NativeSlotSpec {
    pub rn_prop: String,
    pub longhand: String,
    pub prop_name: String,
    pub mode: u8, // 0 color, 1 length, 2 number/raw, 3 text, 4 minH, 5 aspect
    pub scale: String,
    pub expr: String,
    pub sure: bool,
}

/// A compiled native table entry ready to be emitted in module-level `__cw = __cwTable({...})`.
#[derive(Debug, Clone)]
pub struct NativeTableEntry {
    pub id: String,
    pub origin: Origin,
    pub deps: u32,
    pub scheme_dependent: bool,
    pub base_light: BTreeMap<String, NativeVal>,
    pub base_dark: BTreeMap<String, NativeVal>,
    pub base_themes: BTreeMap<String, BTreeMap<String, NativeVal>>,
    pub base_tokens: BTreeMap<String, TokenBinding>,
    pub base_dyn: BTreeMap<String, NativeVal>,
    pub rules: Vec<NativeCondRule>,
    pub extra_props: BTreeMap<String, NativeVal>,
    pub motion: BTreeMap<String, String>,
    pub base_longhands: BTreeSet<String>,
    pub cond_longhands: BTreeSet<String>,
    pub slots: Vec<NativeSlotRule>,
}

#[derive(Debug, Clone)]
pub struct NativeCondRule {
    pub conditions: Vec<String>,
    pub order: String,
    pub scheme_dependent: bool,
    pub light: BTreeMap<String, NativeVal>,
    pub dark: BTreeMap<String, NativeVal>,
    pub themes: BTreeMap<String, BTreeMap<String, NativeVal>>,
    pub tokens: BTreeMap<String, TokenBinding>,
    pub dyn_vals: BTreeMap<String, NativeVal>,
    pub extra_props: BTreeMap<String, NativeVal>,
    pub motion: BTreeMap<String, String>,
}

#[derive(Debug, Clone)]
pub struct NativeSlotRule {
    pub index: usize,
    pub conditions: Vec<String>,
    pub order: String,
    pub spec: NativeSlotSpec,
}

pub fn deps_for_conditions(conditions: &[Condition]) -> u32 {
    let mut deps = 0u32;
    for c in conditions {
        if c.platform.is_some() {
            continue;
        }
        let name = c.name.as_str();
        if name == "rtl" {
            deps |= DEP_RTL;
        } else if name == "light" || name == "dark" {
            deps |= DEP_SCHEME | DEP_THEME;
        } else if name == "portrait" || name == "landscape" {
            deps |= DEP_ORIENTATION;
        } else if name == "contrast" {
            deps |= DEP_CONTRAST;
        } else if name == "touch" {
            deps |= DEP_TOUCH;
        } else if name == "reduced" {
            deps |= DEP_REDUCED;
        } else if name.starts_with('@') {
            deps |= DEP_CONTAINER;
        } else if name.starts_with("groupHover") || name.starts_with("groupFocus") {
            deps |= DEP_GROUP;
        } else if name.starts_with("peer") {
            deps |= DEP_PEER;
        } else if matches!(
            name,
            "hover" | "within" | "focus" | "open" | "selected" | "checked" | "press" | "invalid" | "disabled" | "enter"
        ) {
            deps |= DEP_STATE;
        } else {
            // Screen width query (`sm`, `md`, `<500`, `>=800`, etc.)
            deps |= DEP_SIZE;
        }
    }
    deps
}

/// Validates property, pseudo-element, and conditions against the native/host platform matrix.
pub fn validate_target_for_platform(
    target: &Target,
    conditions: &[Condition],
    compile_target: &str,
) -> Result<(), ValueError> {
    if !target.pseudo.is_empty() {
        let (reason, workaround) = pseudo_element_workaround(&target.pseudo);
        return Err(ValueError::new(
            "CW031",
            format!("{}: {reason} Workaround: {workaround}", target.pseudo),
            None,
        ));
    }
    if target.name.starts_with("--") {
        return Err(ValueError::new(
            "CW032",
            format!(
                "{}: React Native and phone hosts do not support CSS custom properties. Workaround: define a Cordwain token or wrap the subtree in <Theme>.",
                target.name
            ),
            None,
        ));
    }
    let is_host = compile_target == "host";
    for c in conditions {
        let cs = condition_support(&c.name);
        let sup = if is_host { cs.host } else { cs.native };
        if sup == Support::Unsupported {
            return Err(ValueError::new(
                "CW034",
                format!("{}: {} Workaround: {}", c.name, cs.reason, cs.workaround),
                None,
            ));
        }
    }
    let ps = property_support(&target.name);
    let sup = match compile_target {
        "host" => ps.host,
        "ios" => ps.ios,
        "android" => ps.android,
        _ => ps.native,
    };
    if sup == Support::Unsupported {
        let (reason, workaround) = if is_host && !ps.host_reason.is_empty() {
            (ps.host_reason, ps.host_workaround)
        } else {
            (ps.native_reason, ps.native_workaround)
        };
        return Err(ValueError::new(
            "CW030",
            format!("{}: {reason} Workaround: {workaround}", target.name),
            None,
        ));
    }
    Ok(())
}

/// Compiles one static `(target, conditions, value)` into a `NativeAtom`.
pub fn make_native_atom(
    target: &Target,
    conditions: &[Condition],
    value: &StyleVal,
    origin: Origin,
    config: &Config,
    compile_target: &str,
) -> Result<NativeAtom, ValueError> {
    validate_target_for_platform(target, conditions, compile_target)?;

    let mut deps = deps_for_conditions(conditions);
    let mut light = BTreeMap::new();
    let mut dark = BTreeMap::new();
    let mut themes: BTreeMap<String, BTreeMap<String, NativeVal>> = BTreeMap::new();
    let mut token_bindings = BTreeMap::new();
    let mut extra_props = BTreeMap::new();
    let mut motion = BTreeMap::new();
    let mut scheme_dependent = false;

    let rn_key = rn_longhand_prop(target.long.key.as_ref());

    match target.special {
        Some(Special::Truncate) => {
            if *value != StyleVal::BoolTrue {
                return Err(ValueError::new(
                    "CW008",
                    "truncate: pass true.".to_string(),
                    None,
                ));
            }
            if target.long.key.as_ref() == "overflowX" {
                light.insert("overflow".to_string(), NativeVal::Str("hidden".to_string()));
                extra_props.insert("numberOfLines".to_string(), NativeVal::Num(1.0));
                extra_props.insert("ellipsizeMode".to_string(), NativeVal::Str("tail".to_string()));
            }
        }
        Some(Special::Text) => {
            let StyleVal::Str(token_name) = value else {
                return Err(ValueError::new(
                    "CW006",
                    format!("text: there is no text style \"{}\".", value.as_display()),
                    None,
                ));
            };
            let Some((_, ts)) = config.text.iter().find(|(k, _)| k == token_name) else {
                return Err(ValueError::new(
                    "CW006",
                    format!("text: there is no text style \"{token_name}\"."),
                    None,
                ));
            };
            deps |= DEP_TEXT_SIZE;
            if config.themes.iter().any(|(_, td)| td.overrides.text.contains_key(token_name)) {
                deps |= DEP_THEME;
                scheme_dependent = true;
            }
            let (part_name, raw_str) = match target.long.key.as_ref() {
                "fontSize" => ("size", ts.size.as_str()),
                "lineHeight" => ("line", ts.line.as_str()),
                _ => ("weight", ts.weight.as_str()),
            };
            let val = convert_text_part(target.long.key.as_ref(), raw_str)?;
            light.insert(rn_key.to_string(), val.clone());
            dark.insert(rn_key.to_string(), val);
            token_bindings.insert(
                rn_key.to_string(),
                TokenBinding {
                    kind: "text",
                    expr: token_name.clone(),
                    part: Some(part_name),
                },
            );
            for (tname, tdef) in &config.themes {
                if let Some((sz, ln, wt)) = tdef.overrides.text.get(token_name) {
                    let ov_str = match part_name {
                        "size" => sz.as_deref().unwrap_or(ts.size.as_str()),
                        "line" => ln.as_deref().unwrap_or(ts.line.as_str()),
                        _ => wt.as_deref().unwrap_or(ts.weight.as_str()),
                    };
                    let ov_val = convert_text_part(target.long.key.as_ref(), ov_str)?;
                    themes
                        .entry(tname.clone())
                        .or_default()
                        .insert(rn_key.to_string(), ov_val);
                }
            }
        }
        Some(Special::Flex) => {
            match value {
                StyleVal::Str(s) => {
                    if s != "none" && s != "auto" {
                        return Err(ValueError::new(
                            "CW008",
                            format!("flex takes a number, \"auto\" or \"none\". For \"{s}\" use grow, shrink and basis."),
                            None,
                        ));
                    }
                    let val = if target.long.key.as_ref() == "basis" {
                        NativeVal::Str("auto".to_string())
                    } else if s == "auto" {
                        NativeVal::Num(1.0)
                    } else {
                        NativeVal::Num(0.0)
                    };
                    light.insert(rn_key.to_string(), val);
                }
                StyleVal::Num(n) => {
                    let val = if target.long.key.as_ref() == "basis" {
                        NativeVal::Str("0%".to_string())
                    } else if target.long.key.as_ref() == "grow" {
                        NativeVal::Num(*n)
                    } else {
                        NativeVal::Num(1.0)
                    };
                    light.insert(rn_key.to_string(), val);
                }
                StyleVal::BoolTrue => {
                    return Err(ValueError::new("CW008", "flex: true is not a value.".to_string(), None));
                }
            }
        }
        Some(Special::Border) => {
            let parsed = parse_native_border(&target.name, target.long.key.as_ref(), value, config)?;
            deps |= parsed.deps;
            scheme_dependent |= parsed.scheme_dependent;
            light.extend(parsed.light);
            dark.extend(parsed.dark);
            for (tn, tm) in parsed.themes {
                themes.entry(tn).or_default().extend(tm);
            }
            token_bindings.extend(parsed.token_bindings);
        }
        Some(Special::Container | Special::Columns | Special::Animation) => {
            // Already blocked by validate_target_for_platform with CW030.
        }
        None => {
            convert_regular_prop(
                target,
                value,
                config,
                compile_target,
                &mut deps,
                &mut scheme_dependent,
                &mut light,
                &mut dark,
                &mut themes,
                &mut token_bindings,
                &mut motion,
            )?;
        }
    }

    if !scheme_dependent {
        dark = light.clone();
    } else {
        // Fill any missing theme entries from that theme's scheme default.
        for (tname, tdef) in &config.themes {
            let entry = themes.entry(tname.clone()).or_default();
            let fallback = if tdef.scheme == "dark" { &dark } else { &light };
            for (k, v) in fallback {
                entry.entry(k.clone()).or_insert_with(|| v.clone());
            }
        }
    }

    Ok(NativeAtom {
        origin,
        longhand: target.long.key.to_string(),
        prop_name: target.name.clone(),
        conditions: conditions.to_vec(),
        cond_key: condition_key(conditions),
        order: order_of(conditions),
        deps,
        scheme_dependent,
        light,
        dark,
        themes,
        token_bindings,
        extra_props,
        motion,
        slot: None,
    })
}

/// Compiles a dynamic runtime slot (`style({ w: width })`) for native.
pub fn make_native_dynamic_atom(
    target: &Target,
    conditions: &[Condition],
    expr: &str,
    sure: bool,
    origin: Origin,
    compile_target: &str,
) -> Result<NativeAtom, ValueError> {
    validate_target_for_platform(target, conditions, compile_target)?;
    if let DynamicSpec::Refuse(ref msg) = target.dynamic {
        return Err(ValueError::new(
            "CW012",
            format!("{} needs a value that is known when the app is built. {msg}", target.name),
            None,
        ));
    }
    let mut deps = deps_for_conditions(conditions);
    let (mode, scale) = match &target.dynamic {
        DynamicSpec::Allow { mode, path } => (*mode, path.trim_end_matches('-').to_string()),
        DynamicSpec::Refuse(_) => (2, String::new()),
    };
    let eff_mode = if target.long.key.as_ref() == "minH" {
        deps |= DEP_TEXT_SIZE;
        4
    } else if target.long.key.as_ref() == "aspectRatio" {
        5
    } else {
        if mode == 0 {
            deps |= DEP_THEME | DEP_SCHEME;
        }
        if mode == 3 {
            deps |= DEP_TEXT_SIZE | DEP_THEME;
        }
        mode
    };
    Ok(NativeAtom {
        origin,
        longhand: target.long.key.to_string(),
        prop_name: target.name.clone(),
        conditions: conditions.to_vec(),
        cond_key: condition_key(conditions),
        order: order_of(conditions),
        deps,
        scheme_dependent: false,
        light: BTreeMap::new(),
        dark: BTreeMap::new(),
        themes: BTreeMap::new(),
        token_bindings: BTreeMap::new(),
        extra_props: BTreeMap::new(),
        motion: BTreeMap::new(),
        slot: Some(NativeSlotSpec {
            rn_prop: rn_longhand_prop(target.long.key.as_ref()).to_string(),
            longhand: target.long.key.to_string(),
            prop_name: target.name.clone(),
            mode: eff_mode,
            scale,
            expr: expr.to_string(),
            sure,
        }),
    })
}

pub fn rn_longhand_prop(key: &str) -> &str {
    match key {
        "ps" => "paddingStart",
        "pe" => "paddingEnd",
        "pt" => "paddingTop",
        "pb" => "paddingBottom",
        "ms" => "marginStart",
        "me" => "marginEnd",
        "mt" => "marginTop",
        "mb" => "marginBottom",
        "start" => "start",
        "end" => "end",
        "top" => "top",
        "bottom" => "bottom",
        "left" => "left",
        "right" => "right",
        "w" => "width",
        "h" => "height",
        "minW" => "minWidth",
        "maxW" => "maxWidth",
        "minH" => "minHeight",
        "maxH" => "maxHeight",
        "gapX" => "columnGap",
        "gapY" => "rowGap",
        "bg" => "backgroundColor",
        "color" => "color",
        "r" => "borderRadius",
        "grow" => "flexGrow",
        "shrink" => "flexShrink",
        "basis" => "flexBasis",
        "font" => "fontFamily",
        "fontSize" => "fontSize",
        "lineHeight" => "lineHeight",
        "fontWeight" => "fontWeight",
        "letterSpacing" => "letterSpacing",
        "shadow" => "boxShadow",
        "z" => "zIndex",
        "overflowX" | "overflowY" => "overflow",
        "textDecoration" => "textDecorationLine",
        "fontVariantNumeric" => "fontVariant",
        other => other,
    }
}

fn convert_text_part(longhand: &str, raw: &str) -> Result<NativeVal, ValueError> {
    match longhand {
        "fontWeight" => Ok(NativeVal::Str(normalize_font_weight(raw)?)),
        _ => {
            let px = parse_px_plain(raw).ok_or_else(|| {
                ValueError::new("CW033", format!("text: cannot convert \"{raw}\" to points on native."), None)
            })?;
            Ok(NativeVal::FontUnit { px_at_1: px })
        }
    }
}

pub fn normalize_font_weight(raw: &str) -> Result<String, ValueError> {
    let t = raw.trim();
    match t {
        "normal" => Ok("400".to_string()),
        "bold" => Ok("700".to_string()),
        "100" | "200" | "300" | "400" | "500" | "600" | "700" | "800" | "900" => Ok(t.to_string()),
        _ => {
            if let Ok(n) = t.parse::<f64>() {
                if n.is_finite() && (1.0..=1000.0).contains(&n) {
                    // RN 0.8x accepts "100".."900"; round variable weights like 450 -> "500" deterministically.
                    let snapped = ((n / 100.0).round().clamp(1.0, 9.0) as u32) * 100;
                    return Ok(snapped.to_string());
                }
            }
            Err(ValueError::new(
                "CW033",
                format!("fontWeight: \"{raw}\" is not supported on native. Workaround: use 100..900, \"normal\", or \"bold\"."),
                None,
            ))
        }
    }
}

fn parse_px_plain(s: &str) -> Option<f64> {
    let t = s.trim();
    if t == "0" {
        return Some(0.0);
    }
    if let Some(num) = t.strip_suffix("px") {
        return num.parse::<f64>().ok().filter(|n| n.is_finite());
    }
    if let Some(num) = t.strip_suffix("rem") {
        return num.parse::<f64>().ok().filter(|n| n.is_finite()).map(|v| v * 16.0);
    }
    if let Some(num) = t.strip_suffix("em") {
        return num.parse::<f64>().ok().filter(|n| n.is_finite()).map(|v| v * 16.0);
    }
    t.parse::<f64>().ok().filter(|n| n.is_finite())
}

fn resolve_scale_token<'a>(
    scale: ScaleName,
    token: &str,
    config: &'a Config,
    scheme: &str,
    theme: Option<&str>,
) -> Option<&'a str> {
    if let Some(tn) = theme {
        if let Some((_, td)) = config.themes.iter().find(|(n, _)| n == tn) {
            if let Some(ov) = td.overrides.scales.get(&scale).and_then(|m| m.get(token)) {
                return Some(ov.as_str());
            }
        }
    }
    let list = config.scales.get(&scale)?;
    let (_, val) = list.iter().find(|(k, _)| k == token)?;
    match val {
        TokenValue::Single(s) => Some(s.as_str()),
        TokenValue::Pair(l, d) => Some(if scheme == "dark" { d.as_str() } else { l.as_str() }),
    }
}

fn color_references_token(raw: &str, config: &Config) -> bool {
    let s = raw.trim();
    if s.contains('$') || s.contains("var(") || s.to_ascii_lowercase().starts_with("light-dark(") {
        return true;
    }
    if !s.contains('(') {
        let base = s.split('/').next().unwrap_or(s).trim();
        return config.has_token(ScaleName::Color, base);
    }
    // Check arguments inside alpha(...) / mix(...) / color-mix(...)
    if let Some(idx) = s.find('(') {
        if s.ends_with(')') {
            let inner = &s[idx + 1..s.len() - 1];
            for part in split_top_level(inner, ',') {
                let first = part.split_whitespace().next().unwrap_or("");
                if color_references_token(first, config) || color_references_token(part, config) {
                    return true;
                }
            }
        }
    }
    false
}

#[allow(clippy::too_many_arguments)]
fn convert_regular_prop(
    target: &Target,
    value: &StyleVal,
    config: &Config,
    compile_target: &str,
    deps: &mut u32,
    scheme_dependent: &mut bool,
    light: &mut BTreeMap<String, NativeVal>,
    dark: &mut BTreeMap<String, NativeVal>,
    themes: &mut BTreeMap<String, BTreeMap<String, NativeVal>>,
    token_bindings: &mut BTreeMap<String, TokenBinding>,
    motion: &mut BTreeMap<String, String>,
) -> Result<(), ValueError> {
    let key = target.long.key.as_ref();
    let rn_key = rn_longhand_prop(key);

    // Motion props
    if matches!(key, "transition" | "duration" | "ease" | "delay") {
        let txt = match value {
            StyleVal::Num(n) => format!("{}ms", format_js_number(*n)),
            StyleVal::Str(s) => {
                if let Some(sc) = target.long.scale {
                    resolve_scale_token(sc, s.trim(), config, "light", None)
                        .unwrap_or(s.trim())
                        .to_string()
                } else {
                    s.trim().to_string()
                }
            }
            StyleVal::BoolTrue => {
                return Err(ValueError::new("CW008", format!("{}: true is not a value.", target.name), None));
            }
        };
        if matches!(key, "duration" | "delay") {
            *deps |= DEP_REDUCED;
        }
        motion.insert(key.to_string(), txt);
        return Ok(());
    }

    // Color properties
    if matches!(key, "bg" | "color") {
        let StyleVal::Str(raw) = value else {
            return Err(ValueError::new(
                "CW003",
                format!("{}: a colour cannot be {}.", target.name, value.as_display()),
                None,
            ));
        };
        let trimmed = raw.trim();
        if trimmed.eq_ignore_ascii_case("currentcolor") {
            return Err(ValueError::new(
                "CW033",
                format!(
                    "{}: React Native does not support currentColor. Workaround: pass an explicit color token such as \"ink\".",
                    target.name
                ),
                None,
            ));
        }
        if trimmed.to_ascii_lowercase().contains("gradient(") || trimmed.to_ascii_lowercase().starts_with("url(") {
            return Err(ValueError::new(
                "CW003",
                format!("{}: a gradient or an image goes in backgroundImage.", target.name),
                Some("backgroundImage".to_string()),
            ));
        }
        let l_rgba = parse_color(trimmed, config, "light", None)
            .map_err(|e| ValueError::new("CW003", format!("{}: {e}", target.name), None))?;
        let d_rgba = parse_color(trimmed, config, "dark", None)
            .map_err(|e| ValueError::new("CW003", format!("{}: {e}", target.name), None))?;
        let has_tok = color_references_token(trimmed, config);
        if has_tok || l_rgba != d_rgba {
            *deps |= DEP_THEME | DEP_SCHEME;
            *scheme_dependent = true;
            token_bindings.insert(
                rn_key.to_string(),
                TokenBinding { kind: "color", expr: trimmed.to_string(), part: None },
            );
            for (tname, _) in &config.themes {
                if let Ok(tr) = parse_color(trimmed, config, "light", Some(tname)) {
                    themes
                        .entry(tname.clone())
                        .or_default()
                        .insert(rn_key.to_string(), NativeVal::Str(tr.to_rn_string()));
                }
            }
        }
        light.insert(rn_key.to_string(), NativeVal::Str(l_rgba.to_rn_string()));
        dark.insert(rn_key.to_string(), NativeVal::Str(d_rgba.to_rn_string()));
        return Ok(());
    }

    // Shadow -> RN 0.8x boxShadow
    if key == "shadow" {
        let StyleVal::Str(raw) = value else {
            return Err(ValueError::new("CW008", "shadow: expects a shadow token or box-shadow string.".to_string(), None));
        };
        let trimmed = raw.trim();
        if trimmed == "none" {
            light.insert("boxShadow".to_string(), NativeVal::BoxShadow(Vec::new()));
            return Ok(());
        }
        let is_tok = config.has_token(ScaleName::Shadow, trimmed);
        let l_str = if is_tok {
            resolve_scale_token(ScaleName::Shadow, trimmed, config, "light", None).unwrap_or(trimmed)
        } else {
            trimmed
        };
        let d_str = if is_tok {
            resolve_scale_token(ScaleName::Shadow, trimmed, config, "dark", None).unwrap_or(trimmed)
        } else {
            trimmed
        };
        let l_layers = parse_box_shadow(l_str, config, "light", None)?;
        let d_layers = parse_box_shadow(d_str, config, "dark", None)?;
        if is_tok || l_layers != d_layers || trimmed.contains('$') {
            *deps |= DEP_THEME | DEP_SCHEME;
            *scheme_dependent = true;
            token_bindings.insert(
                "boxShadow".to_string(),
                TokenBinding { kind: "shadow", expr: trimmed.to_string(), part: None },
            );
            for (tname, tdef) in &config.themes {
                let ts = if is_tok {
                    resolve_scale_token(ScaleName::Shadow, trimmed, config, &tdef.scheme, Some(tname)).unwrap_or(l_str)
                } else {
                    trimmed
                };
                if let Ok(tl) = parse_box_shadow(ts, config, &tdef.scheme, Some(tname)) {
                    themes
                        .entry(tname.clone())
                        .or_default()
                        .insert("boxShadow".to_string(), NativeVal::BoxShadow(tl));
                }
            }
        }
        light.insert("boxShadow".to_string(), NativeVal::BoxShadow(l_layers));
        dark.insert("boxShadow".to_string(), NativeVal::BoxShadow(d_layers));
        return Ok(());
    }

    // backgroundImage -> RN 0.8x linear-gradient / radial-gradient
    if key == "backgroundImage" {
        let StyleVal::Str(raw) = value else {
            return Err(ValueError::new("CW033", "backgroundImage: expects a gradient string.".to_string(), None));
        };
        let trimmed = raw.trim();
        let lower = trimmed.to_ascii_lowercase();
        if trimmed == "none" {
            light.insert("backgroundImage".to_string(), NativeVal::Str("none".to_string()));
            return Ok(());
        }
        if lower.starts_with("url(") {
            return Err(ValueError::new(
                "CW033",
                "backgroundImage: React Native View does not support url() backgrounds. Workaround: render an <Image> or <ImageBackground> component.".to_string(),
                None,
            ));
        }
        if lower.contains("conic-gradient(") {
            return Err(ValueError::new(
                "CW033",
                "backgroundImage: React Native 0.8x supports linear-gradient() and radial-gradient(), not conic-gradient(). Workaround: use linear-gradient(), radial-gradient(), or react-native-svg.".to_string(),
                None,
            ));
        }
        if !lower.contains("linear-gradient(") && !lower.contains("radial-gradient(") {
            return Err(ValueError::new(
                "CW033",
                format!("backgroundImage: \"{trimmed}\" is not a supported React Native gradient. Workaround: use linear-gradient() or radial-gradient()."),
                None,
            ));
        }
        let (l_grad, uses_tok) = resolve_gradient(trimmed, config, "light", None)?;
        let (d_grad, _) = resolve_gradient(trimmed, config, "dark", None)?;
        if uses_tok || l_grad != d_grad {
            *deps |= DEP_THEME | DEP_SCHEME;
            *scheme_dependent = true;
            token_bindings.insert(
                "backgroundImage".to_string(),
                TokenBinding { kind: "gradient", expr: trimmed.to_string(), part: None },
            );
            for (tname, tdef) in &config.themes {
                if let Ok((tg, _)) = resolve_gradient(trimmed, config, &tdef.scheme, Some(tname)) {
                    themes
                        .entry(tname.clone())
                        .or_default()
                        .insert("backgroundImage".to_string(), NativeVal::Str(tg));
                }
            }
        }
        light.insert("backgroundImage".to_string(), NativeVal::Str(l_grad));
        dark.insert("backgroundImage".to_string(), NativeVal::Str(d_grad));
        return Ok(());
    }

    // Border radius `r`: 1, 2, or 4 values -> logical corner radii
    if key == "r" {
        match value {
            StyleVal::Num(n) => {
                light.insert("borderRadius".to_string(), NativeVal::Num(*n));
                return Ok(());
            }
            StyleVal::Str(raw) => {
                let parts: Vec<&str> = raw.split_whitespace().collect();
                if parts.len() == 1 {
                    let nv = convert_length_str(&target.name, parts[0], Some(ScaleName::Radius), config, deps)?;
                    light.insert("borderRadius".to_string(), nv);
                    return Ok(());
                }
                if parts.len() == 2 || parts.len() == 4 {
                    let vals: Result<Vec<NativeVal>, ValueError> = parts
                        .iter()
                        .map(|p| convert_length_str(&target.name, p, Some(ScaleName::Radius), config, deps))
                        .collect();
                    let vals = vals?;
                    let (ts, te, be, bs) = if vals.len() == 2 {
                        (vals[0].clone(), vals[1].clone(), vals[0].clone(), vals[1].clone())
                    } else {
                        (vals[0].clone(), vals[1].clone(), vals[2].clone(), vals[3].clone())
                    };
                    light.insert("borderTopStartRadius".to_string(), ts);
                    light.insert("borderTopEndRadius".to_string(), te);
                    light.insert("borderBottomEndRadius".to_string(), be);
                    light.insert("borderBottomStartRadius".to_string(), bs);
                    return Ok(());
                }
                return Err(ValueError::new(
                    "CW033",
                    format!("r: \"{raw}\" is not a valid border radius for native. Workaround: pass 1, 2, or 4 length/radius values."),
                    None,
                ));
            }
            StyleVal::BoolTrue => {
                return Err(ValueError::new("CW008", "r: true is not a value.".to_string(), None));
            }
        }
    }

    // aspect / aspectRatio
    if key == "aspectRatio" {
        let ratio = parse_aspect_ratio(value)?;
        light.insert("aspectRatio".to_string(), NativeVal::Num(ratio));
        return Ok(());
    }

    // minH with text size scaling
    if key == "minH" {
        let nv = convert_length_val(target, value, config, deps)?;
        match nv {
            NativeVal::Num(px) => {
                *deps |= DEP_TEXT_SIZE;
                light.insert("minHeight".to_string(), NativeVal::ScaledMinH { px_at_1: px });
            }
            NativeVal::FontUnit { px_at_1 } => {
                *deps |= DEP_TEXT_SIZE;
                light.insert("minHeight".to_string(), NativeVal::ScaledMinH { px_at_1 });
            }
            other => {
                light.insert("minHeight".to_string(), other);
            }
        }
        return Ok(());
    }

    // lineHeight (unitless factor vs length)
    if key == "lineHeight" {
        match value {
            StyleVal::Num(n) => {
                light.insert("lineHeight".to_string(), NativeVal::Num(*n));
            }
            StyleVal::Str(raw) => {
                let t = raw.trim();
                if t == "normal" {
                    return Ok(());
                }
                if t.bytes().all(|b| b.is_ascii_digit() || b == b'.') {
                    let f: f64 = t.parse().map_err(|_| ValueError::new("CW004", format!("lineHeight: invalid \"{raw}\"."), None))?;
                    light.insert("lineHeight".to_string(), NativeVal::LineHeightFactor { factor: f });
                } else {
                    let nv = convert_length_str(&target.name, t, None, config, deps)?;
                    light.insert("lineHeight".to_string(), nv);
                }
            }
            StyleVal::BoolTrue => return Err(ValueError::new("CW008", "lineHeight: true is not a value.".to_string(), None)),
        }
        return Ok(());
    }

    // fontWeight / fw
    if key == "fontWeight" {
        let s = match value {
            StyleVal::Num(n) => format_js_number(*n),
            StyleVal::Str(s) => s.clone(),
            StyleVal::BoolTrue => return Err(ValueError::new("CW008", "fontWeight: true is not a value.".to_string(), None)),
        };
        light.insert("fontWeight".to_string(), NativeVal::Str(normalize_font_weight(&s)?));
        return Ok(());
    }

    // fontFamily
    if key == "font" {
        let StyleVal::Str(raw) = value else {
            return Err(ValueError::new("CW008", "font: expects a font token or family string.".to_string(), None));
        };
        let resolved = resolve_scale_token(ScaleName::Font, raw.trim(), config, "light", None)
            .unwrap_or(raw.trim());
        let fam = pick_native_font_family(resolved, compile_target);
        if let Some(f) = fam {
            light.insert("fontFamily".to_string(), NativeVal::Str(f));
        }
        return Ok(());
    }

    // display
    if key == "display" {
        let StyleVal::Str(raw) = value else {
            return Err(ValueError::new("CW008", "display: expects a string.".to_string(), None));
        };
        let t = raw.trim();
        let ok = if compile_target == "host" {
            matches!(t, "flex" | "block" | "none")
        } else {
            matches!(t, "flex" | "none" | "contents")
        };
        if !ok {
            return Err(ValueError::new(
                "CW033",
                format!(
                    "display: \"{t}\" is not supported on {compile_target}. Workaround: use \"flex\" with flexDirection/flexWrap, or \"none\" to hide."
                ),
                None,
            ));
        }
        light.insert("display".to_string(), NativeVal::Str(t.to_string()));
        return Ok(());
    }

    // position
    if key == "position" {
        let StyleVal::Str(raw) = value else {
            return Err(ValueError::new("CW008", "position: expects a string.".to_string(), None));
        };
        let t = raw.trim();
        let ok = if compile_target == "host" {
            matches!(t, "relative" | "absolute")
        } else {
            matches!(t, "relative" | "absolute" | "static")
        };
        if !ok {
            let hint = if t == "fixed" {
                "render inside a root overlay/Portal with position: \"absolute\" and inset: 0"
            } else {
                "use <ScrollView stickyHeaderIndices={...}>"
            };
            return Err(ValueError::new(
                "CW033",
                format!("position: \"{t}\" is not supported on {compile_target}. Workaround: {hint}."),
                None,
            ));
        }
        light.insert("position".to_string(), NativeVal::Str(t.to_string()));
        return Ok(());
    }

    // overflow
    if key == "overflowX" || key == "overflowY" {
        let StyleVal::Str(raw) = value else {
            return Err(ValueError::new("CW008", "overflow: expects a string.".to_string(), None));
        };
        let t = raw.trim();
        if !matches!(t, "visible" | "hidden" | "scroll") {
            return Err(ValueError::new(
                "CW033",
                format!("overflow: \"{t}\" is not supported on native. Workaround: use \"visible\", \"hidden\", or wrap in a <ScrollView>."),
                None,
            ));
        }
        light.insert("overflow".to_string(), NativeVal::Str(t.to_string()));
        return Ok(());
    }

    // cursor (iPad / Mac pointer support: auto | pointer)
    if key == "cursor" {
        let StyleVal::Str(raw) = value else {
            return Err(ValueError::new("CW008", "cursor: expects a string.".to_string(), None));
        };
        let t = raw.trim();
        if !matches!(t, "auto" | "pointer") {
            return Err(ValueError::new(
                "CW033",
                format!("cursor: \"{t}\" is not supported on React Native (only \"auto\" and \"pointer\" work on iPad/Mac pointers). Workaround: use \"pointer\" or gate under {{ web: ... }}."),
                None,
            ));
        }
        light.insert("cursor".to_string(), NativeVal::Str(t.to_string()));
        return Ok(());
    }

    // textAlign (normalize logical start/end with RTL)
    if key == "textAlign" {
        let StyleVal::Str(raw) = value else {
            return Err(ValueError::new("CW008", "textAlign: expects a string.".to_string(), None));
        };
        let t = raw.trim();
        match t {
            "start" => {
                *deps |= DEP_RTL;
                light.insert("textAlign".to_string(), NativeVal::LogicalTextAlign { is_end: false });
            }
            "end" => {
                *deps |= DEP_RTL;
                light.insert("textAlign".to_string(), NativeVal::LogicalTextAlign { is_end: true });
            }
            "auto" | "left" | "right" | "center" | "justify" => {
                light.insert("textAlign".to_string(), NativeVal::Str(t.to_string()));
            }
            _ => {
                return Err(ValueError::new(
                    "CW033",
                    format!("textAlign: \"{t}\" is not supported on native. Workaround: use \"auto\", \"left\", \"right\", \"center\", \"justify\", \"start\", or \"end\"."),
                    None,
                ));
            }
        }
        return Ok(());
    }

    // alignItems / alignSelf / justifyContent / alignContent normalization
    if matches!(key, "alignItems" | "alignSelf" | "justifyContent" | "alignContent") {
        let StyleVal::Str(raw) = value else {
            return Err(ValueError::new("CW008", format!("{key}: expects a string."), None));
        };
        let norm = match raw.trim() {
            "start" => "flex-start",
            "end" => "flex-end",
            other => other,
        };
        light.insert(rn_key.to_string(), NativeVal::Str(norm.to_string()));
        return Ok(());
    }

    // textDecoration -> textDecorationLine
    if key == "textDecoration" {
        let StyleVal::Str(raw) = value else {
            return Err(ValueError::new("CW008", "textDecoration: expects a string.".to_string(), None));
        };
        let t = raw.trim();
        let mapped = match t {
            "none" | "underline" | "line-through" | "underline line-through" => t,
            _ => {
                return Err(ValueError::new(
                    "CW033",
                    format!("textDecoration: \"{t}\" is not supported on native. Workaround: use \"none\", \"underline\", or \"line-through\"."),
                    None,
                ));
            }
        };
        light.insert("textDecorationLine".to_string(), NativeVal::Str(mapped.to_string()));
        return Ok(());
    }

    // fontVariantNumeric -> fontVariant array
    if key == "fontVariantNumeric" {
        let StyleVal::Str(raw) = value else {
            return Err(ValueError::new("CW008", "fontVariantNumeric: expects a string.".to_string(), None));
        };
        let parts: Vec<String> = raw.split_whitespace().map(String::from).collect();
        light.insert("fontVariant".to_string(), NativeVal::FontVariant(parts));
        return Ok(());
    }

    // textShadow -> textShadowOffset / textShadowRadius / textShadowColor
    if key == "textShadow" {
        let StyleVal::Str(raw) = value else {
            return Err(ValueError::new("CW008", "textShadow: expects a string.".to_string(), None));
        };
        let t = raw.trim();
        if t == "none" {
            light.insert("textShadowRadius".to_string(), NativeVal::Num(0.0));
            return Ok(());
        }
        let layers = parse_box_shadow(t, config, "light", None)?;
        if let Some(first) = layers.first() {
            light.insert("textShadowOffset".to_string(), NativeVal::Offset(first.offset_x, first.offset_y));
            light.insert("textShadowRadius".to_string(), NativeVal::Num(first.blur_radius));
            light.insert("textShadowColor".to_string(), NativeVal::Str(first.color.clone()));
            if let Ok(d_layers) = parse_box_shadow(t, config, "dark", None) {
                if let Some(df) = d_layers.first() {
                    if df.color != first.color {
                        *deps |= DEP_THEME | DEP_SCHEME;
                        *scheme_dependent = true;
                        dark.insert("textShadowOffset".to_string(), NativeVal::Offset(df.offset_x, df.offset_y));
                        dark.insert("textShadowRadius".to_string(), NativeVal::Num(df.blur_radius));
                        dark.insert("textShadowColor".to_string(), NativeVal::Str(df.color.clone()));
                    }
                }
            }
        }
        return Ok(());
    }

    // Transforms: translate, scale, rotate, transform
    if matches!(key, "translate" | "scale" | "rotate" | "transform") {
        let items = parse_native_transform(key, value)?;
        light.insert("transform".to_string(), NativeVal::Transform(items));
        return Ok(());
    }

    // z -> zIndex
    if key == "z" {
        match value {
            StyleVal::Num(n) => {
                light.insert("zIndex".to_string(), NativeVal::Num(n.round()));
            }
            StyleVal::Str(raw) => {
                let t = raw.trim();
                if t == "auto" {
                    return Ok(());
                }
                let resolved = resolve_scale_token(ScaleName::Z, t, config, "light", None).unwrap_or(t);
                let n: f64 = resolved.parse().map_err(|_| {
                    ValueError::new("CW006", format!("z: there is no z token \"{t}\"."), None)
                })?;
                light.insert("zIndex".to_string(), NativeVal::Num(n.round()));
            }
            StyleVal::BoolTrue => return Err(ValueError::new("CW008", "z: true is not a value.".to_string(), None)),
        }
        return Ok(());
    }

    // Lengths (spacing, sizing, inset, gap, letterSpacing, outlineOffset, basis, fontSize)
    if target.long.kind == crate::properties::Kind::Length {
        let nv = convert_length_val(target, value, config, deps)?;
        if key == "fontSize" {
            if let NativeVal::Num(px) = nv {
                *deps |= DEP_TEXT_SIZE;
                light.insert("fontSize".to_string(), NativeVal::FontUnit { px_at_1: px });
            } else {
                light.insert("fontSize".to_string(), nv);
            }
        } else {
            light.insert(rn_key.to_string(), nv);
        }
        return Ok(());
    }

    // Numbers (opacity, grow, shrink, order)
    if target.long.kind == crate::properties::Kind::Number {
        match value {
            StyleVal::Num(n) => {
                if !n.is_finite() {
                    return Err(ValueError::new("CW005", format!("{}: non-finite number.", target.name), None));
                }
                light.insert(rn_key.to_string(), NativeVal::Num(*n));
            }
            StyleVal::Str(raw) => {
                let n: f64 = raw.trim().parse().map_err(|_| {
                    ValueError::new("CW005", format!("{}: \"{raw}\" is not a number.", target.name), None)
                })?;
                light.insert(rn_key.to_string(), NativeVal::Num(n));
            }
            StyleVal::BoolTrue => return Err(ValueError::new("CW008", format!("{}: true is not a value.", target.name), None)),
        }
        return Ok(());
    }

    // Remaining raw properties supported on native (flexDirection, flexWrap, fontStyle, textTransform,
    // pointerEvents, objectFit, userSelect, verticalAlign, boxSizing, transformOrigin, backfaceVisibility,
    // isolation, mixBlendMode, filter)
    match value {
        StyleVal::Str(s) => {
            light.insert(rn_key.to_string(), NativeVal::Str(s.trim().to_string()));
        }
        StyleVal::Num(n) => {
            light.insert(rn_key.to_string(), NativeVal::Num(*n));
        }
        StyleVal::BoolTrue => {
            return Err(ValueError::new("CW008", format!("{}: true is not a value.", target.name), None));
        }
    }
    Ok(())
}

fn convert_length_val(
    target: &Target,
    value: &StyleVal,
    config: &Config,
    deps: &mut u32,
) -> Result<NativeVal, ValueError> {
    match value {
        StyleVal::Num(n) => {
            if !n.is_finite() {
                return Err(ValueError::new("CW005", format!("{}: non-finite number.", target.name), None));
            }
            Ok(NativeVal::Num(*n))
        }
        StyleVal::BoolTrue => Err(ValueError::new("CW008", format!("{}: true is not a value.", target.name), None)),
        StyleVal::Str(raw) => convert_length_str(&target.name, raw.trim(), target.long.scale, config, deps),
    }
}

fn convert_length_str(
    prop_name: &str,
    raw: &str,
    scale: Option<ScaleName>,
    config: &Config,
    deps: &mut u32,
) -> Result<NativeVal, ValueError> {
    let s = raw.trim();
    if s == "0" {
        return Ok(NativeVal::Num(0.0));
    }
    if s == "auto" {
        return Ok(NativeVal::Str("auto".to_string()));
    }
    if s == "none" && matches!(prop_name, "maxW" | "maxH") {
        return Ok(NativeVal::Str("none".to_string()));
    }
    // Check fluid(min, max[, minW, maxW])
    if let Some(inner) = s.strip_prefix("fluid(").and_then(|v| v.strip_suffix(')')) {
        let parts = split_top_level(inner, ',');
        if parts.len() == 2 || parts.len() == 4 {
            let min_v = resolve_px_for_fluid(prop_name, parts[0], scale, config)?;
            let max_v = resolve_px_for_fluid(prop_name, parts[1], scale, config)?;
            let min_w = if parts.len() == 4 {
                resolve_px_for_fluid(prop_name, parts[2], None, config)?
            } else {
                375.0
            };
            let max_w = if parts.len() == 4 {
                resolve_px_for_fluid(prop_name, parts[3], None, config)?
            } else {
                1280.0
            };
            *deps |= DEP_SIZE;
            return Ok(NativeVal::Fluid { min: min_v, max: max_v, min_w, max_w });
        }
        return Err(ValueError::new(
            "CW033",
            format!("{prop_name}: fluid() takes 2 or 4 arguments (min, max[, minWidth, maxWidth])."),
            None,
        ));
    }
    // Check token / negative token
    let (neg, tok) = match s.strip_prefix('-') {
        Some(rest) => (true, rest),
        None => (false, s),
    };
    if let Some(sc) = scale {
        if let Some(resolved) = resolve_scale_token(sc, tok, config, "light", None) {
            if let Some(px) = parse_px_plain(resolved) {
                return Ok(NativeVal::Num(if neg { -px } else { px }));
            }
        }
    }
    // Check `$token`
    if let Some(tok_name) = s.strip_prefix('$') {
        for sc in [ScaleName::Space, ScaleName::Control, ScaleName::Radius, ScaleName::Width] {
            let pref = sc.path();
            if let Some(k) = tok_name.strip_prefix(pref) {
                if let Some(resolved) = resolve_scale_token(sc, k, config, "light", None) {
                    if let Some(px) = parse_px_plain(resolved) {
                        return Ok(NativeVal::Num(px));
                    }
                }
            }
        }
        return Err(ValueError::new("CW006", format!("{prop_name}: unknown token \"${tok_name}\"."), None));
    }
    // Percent
    if let Some(p) = s.strip_suffix('%') {
        if let Ok(n) = p.parse::<f64>() {
            if n.is_finite() {
                return Ok(NativeVal::Str(format!("{}%", format_js_number(n))));
            }
        }
    }
    // px
    if let Some(num) = s.strip_suffix("px") {
        if let Ok(n) = num.parse::<f64>() {
            if n.is_finite() {
                return Ok(NativeVal::Num(n));
            }
        }
    }
    // rem / em / lh -> scale with text size (fontScale)
    if let Some(num) = s.strip_suffix("rem").or_else(|| s.strip_suffix("em")) {
        if let Ok(n) = num.parse::<f64>() {
            if n.is_finite() {
                *deps |= DEP_TEXT_SIZE;
                return Ok(NativeVal::FontUnit { px_at_1: n * 16.0 });
            }
        }
    }
    if let Some(num) = s.strip_suffix("lh") {
        if let Ok(n) = num.parse::<f64>() {
            if n.is_finite() {
                *deps |= DEP_TEXT_SIZE;
                return Ok(NativeVal::FontUnit { px_at_1: n * 20.0 });
            }
        }
    }
    // Viewport units: vw / dvw / vh / dvh / svh / lvh
    if let Some(num) = s.strip_suffix("dvw").or_else(|| s.strip_suffix("vw")) {
        if let Ok(n) = num.parse::<f64>() {
            if n.is_finite() {
                *deps |= DEP_SIZE;
                return Ok(NativeVal::Viewport { value: n, axis: 'w' });
            }
        }
    }
    if let Some(num) = s
        .strip_suffix("dvh")
        .or_else(|| s.strip_suffix("svh"))
        .or_else(|| s.strip_suffix("lvh"))
        .or_else(|| s.strip_suffix("vh"))
    {
        if let Ok(n) = num.parse::<f64>() {
            if n.is_finite() {
                *deps |= DEP_SIZE;
                return Ok(NativeVal::Viewport { value: n, axis: 'h' });
            }
        }
    }
    // Unsupported CSS functions/units on native -> explicit build error with workaround
    let lower = s.to_ascii_lowercase();
    if lower.starts_with("env(") {
        return Err(ValueError::new(
            "CW033",
            format!("{prop_name}: \"{s}\" uses CSS env() which React Native does not evaluate. Workaround: read useSafeAreaInsets() and pass numeric padding/inset."),
            None,
        ));
    }
    if lower.starts_with("calc(") || lower.starts_with("min(") || lower.starts_with("max(") || lower.starts_with("clamp(") {
        return Err(ValueError::new(
            "CW033",
            format!("{prop_name}: \"{s}\" uses CSS math that React Native Yoga cannot evaluate directly. Workaround: use fluid(min, max), percentages, or compute numeric values in JS."),
            None,
        ));
    }
    if matches!(
        lower.as_str(),
        "min-content" | "max-content" | "fit-content" | "stretch" | "inherit" | "initial" | "unset" | "revert"
    ) {
        return Err(ValueError::new(
            "CW033",
            format!("{prop_name}: CSS keyword \"{s}\" is not supported on native. Workaround: use \"auto\", a percentage, or flex sizing."),
            None,
        ));
    }
    if s.parse::<f64>().is_ok() {
        return Err(ValueError::new(
            "CW004",
            format!("{prop_name}: \"{s}\" has no unit. Write the number {s} for points, or add a unit."),
            Some(s.to_string()),
        ));
    }
    Err(ValueError::new(
        "CW033",
        format!("{prop_name}: \"{s}\" is not a valid length or token on native. Workaround: use a number, percentage, fluid(min, max), or a token."),
        None,
    ))
}

fn resolve_px_for_fluid(
    prop_name: &str,
    part: &str,
    scale: Option<ScaleName>,
    config: &Config,
) -> Result<f64, ValueError> {
    let t = part.trim();
    if let Some(sc) = scale {
        if let Some(resolved) = resolve_scale_token(sc, t, config, "light", None) {
            if let Some(px) = parse_px_plain(resolved) {
                return Ok(px);
            }
        }
    }
    parse_px_plain(t).ok_or_else(|| {
        ValueError::new(
            "CW033",
            format!("{prop_name}: fluid() bound \"{t}\" must be a pixel/rem number or token."),
            None,
        )
    })
}

struct ParsedBorder {
    deps: u32,
    scheme_dependent: bool,
    light: BTreeMap<String, NativeVal>,
    dark: BTreeMap<String, NativeVal>,
    themes: BTreeMap<String, BTreeMap<String, NativeVal>>,
    token_bindings: BTreeMap<String, TokenBinding>,
}

fn parse_native_border(
    prop_name: &str,
    longhand: &str,
    value: &StyleVal,
    config: &Config,
) -> Result<ParsedBorder, ValueError> {
    let (w_prop, c_prop, s_prop) = match longhand {
        "borderT" => ("borderTopWidth", "borderTopColor", "borderStyle"),
        "borderB" => ("borderBottomWidth", "borderBottomColor", "borderStyle"),
        "borderS" => ("borderStartWidth", "borderStartColor", "borderStyle"),
        "borderE" => ("borderEndWidth", "borderEndColor", "borderStyle"),
        "outline" => ("outlineWidth", "outlineColor", "outlineStyle"),
        _ => ("borderWidth", "borderColor", "borderStyle"),
    };
    let mut light = BTreeMap::new();
    let mut dark = BTreeMap::new();
    let mut themes: BTreeMap<String, BTreeMap<String, NativeVal>> = BTreeMap::new();
    let mut token_bindings = BTreeMap::new();
    let mut deps = 0u32;
    let mut scheme_dependent = false;

    match value {
        StyleVal::Num(n) if *n == 0.0 => {
            light.insert(w_prop.to_string(), NativeVal::Num(0.0));
            return Ok(ParsedBorder { deps, scheme_dependent, light, dark, themes, token_bindings });
        }
        StyleVal::Num(n) => {
            return Err(ValueError::new(
                "CW007",
                format!("{prop_name}: write the colour too, for example \"{}px line\".", format_js_number(*n)),
                None,
            ));
        }
        StyleVal::BoolTrue => {
            return Err(ValueError::new("CW008", format!("{prop_name}: true is not a value."), None));
        }
        StyleVal::Str(raw) => {
            let trimmed = raw.trim();
            if trimmed == "none" || trimmed == "0" {
                light.insert(w_prop.to_string(), NativeVal::Num(0.0));
                return Ok(ParsedBorder { deps, scheme_dependent, light, dark, themes, token_bindings });
            }
            let parts = split_ws_outside_parens(trimmed);
            let mut width_px: Option<f64> = None;
            let mut style_str = "solid";
            let mut color_raw: Option<&str> = None;
            for part in parts {
                if matches!(part, "solid" | "dashed" | "dotted") {
                    style_str = part;
                } else if part == "double" {
                    return Err(ValueError::new(
                        "CW033",
                        format!("{prop_name}: React Native does not support borderStyle \"double\". Workaround: use \"solid\", \"dashed\", \"dotted\", or nest two Views."),
                        None,
                    ));
                } else if config.has_token(ScaleName::Width, part) && width_px.is_none() {
                    let w_str = resolve_scale_token(ScaleName::Width, part, config, "light", None).unwrap_or("1px");
                    width_px = parse_px_plain(w_str);
                } else if part.bytes().next().is_some_and(|b| b.is_ascii_digit() || b == b'.') && width_px.is_none() {
                    width_px = parse_px_plain(part);
                    if width_px.is_none() {
                        return Err(ValueError::new("CW007", format!("{prop_name}: invalid border width \"{part}\"."), None));
                    }
                } else if color_raw.is_none() {
                    color_raw = Some(part);
                } else {
                    return Err(ValueError::new(
                        "CW007",
                        format!("{prop_name}: \"{raw}\" is not a width, a style and a colour."),
                        None,
                    ));
                }
            }
            let Some(c_str) = color_raw else {
                return Err(ValueError::new(
                    "CW007",
                    format!("{prop_name}: \"{raw}\" has no colour. Write for example \"{raw} line\"."),
                    None,
                ));
            };
            let w = width_px.unwrap_or_else(|| {
                config
                    .first_width_token()
                    .and_then(|t| resolve_scale_token(ScaleName::Width, t, config, "light", None))
                    .and_then(parse_px_plain)
                    .unwrap_or(1.0)
            });
            let l_c = parse_color(c_str, config, "light", None)
                .map_err(|e| ValueError::new("CW003", format!("{prop_name}: {e}"), None))?;
            let d_c = parse_color(c_str, config, "dark", None)
                .map_err(|e| ValueError::new("CW003", format!("{prop_name}: {e}"), None))?;

            light.insert(w_prop.to_string(), NativeVal::Num(w));
            light.insert(s_prop.to_string(), NativeVal::Str(style_str.to_string()));
            light.insert(c_prop.to_string(), NativeVal::Str(l_c.to_rn_string()));
            dark.insert(w_prop.to_string(), NativeVal::Num(w));
            dark.insert(s_prop.to_string(), NativeVal::Str(style_str.to_string()));
            dark.insert(c_prop.to_string(), NativeVal::Str(d_c.to_rn_string()));

            if color_references_token(c_str, config) || l_c != d_c {
                deps |= DEP_THEME | DEP_SCHEME;
                scheme_dependent = true;
                token_bindings.insert(
                    c_prop.to_string(),
                    TokenBinding { kind: "color", expr: c_str.to_string(), part: None },
                );
                for (tname, tdef) in &config.themes {
                    if let Ok(tc) = parse_color(c_str, config, &tdef.scheme, Some(tname)) {
                        let tm = themes.entry(tname.clone()).or_default();
                        tm.insert(w_prop.to_string(), NativeVal::Num(w));
                        tm.insert(s_prop.to_string(), NativeVal::Str(style_str.to_string()));
                        tm.insert(c_prop.to_string(), NativeVal::Str(tc.to_rn_string()));
                    }
                }
            }
            Ok(ParsedBorder { deps, scheme_dependent, light, dark, themes, token_bindings })
        }
    }
}

pub fn parse_box_shadow(
    raw: &str,
    config: &Config,
    scheme: &str,
    theme: Option<&str>,
) -> Result<Vec<BoxShadowLayer>, ValueError> {
    let mut layers = Vec::new();
    for layer_raw in split_top_level(raw, ',') {
        let trimmed = layer_raw.trim();
        if trimmed.is_empty() || trimmed == "none" {
            continue;
        }
        let tokens = split_ws_outside_parens(trimmed);
        let mut inset = false;
        let mut nums: Vec<f64> = Vec::new();
        let mut color_str: Option<&str> = None;
        for tok in tokens {
            if tok.eq_ignore_ascii_case("inset") {
                inset = true;
            } else if is_length_like_token(tok) && nums.len() < 4 {
                let px = parse_px_plain(tok).ok_or_else(|| {
                    ValueError::new("CW033", format!("shadow: invalid length \"{tok}\" in \"{raw}\"."), None)
                })?;
                nums.push(px);
            } else if color_str.is_none() {
                color_str = Some(tok);
            } else {
                return Err(ValueError::new("CW033", format!("shadow: cannot parse \"{raw}\" for native boxShadow."), None));
            }
        }
        if nums.len() < 2 {
            return Err(ValueError::new("CW033", format!("shadow: \"{raw}\" needs at least offsetX and offsetY."), None));
        }
        let color_rn = match color_str {
            Some(c) => parse_color(c, config, scheme, theme)
                .map_err(|e| ValueError::new("CW003", format!("shadow: {e}"), None))?
                .to_rn_string(),
            None => "rgba(0, 0, 0, 1)".to_string(),
        };
        layers.push(BoxShadowLayer {
            offset_x: nums[0],
            offset_y: nums[1],
            blur_radius: nums.get(2).copied().unwrap_or(0.0).max(0.0),
            spread_distance: nums.get(3).copied().unwrap_or(0.0),
            color: color_rn,
            inset,
        });
    }
    Ok(layers)
}

fn resolve_gradient(
    raw: &str,
    config: &Config,
    scheme: &str,
    theme: Option<&str>,
) -> Result<(String, bool), ValueError> {
    let mut uses_token = false;
    let mut out = String::with_capacity(raw.len());
    let mut i = 0;
    let bytes = raw.as_bytes();
    while i < bytes.len() {
        // Detect linear-gradient(...) or radial-gradient(...)
        let rest = &raw[i..];
        let lower_rest = rest.to_ascii_lowercase();
        let fn_prefix = if lower_rest.starts_with("linear-gradient(") {
            Some("linear-gradient(")
        } else if lower_rest.starts_with("radial-gradient(") {
            Some("radial-gradient(")
        } else {
            None
        };
        if let Some(pref) = fn_prefix {
            out.push_str(pref);
            let start_inner = i + pref.len();
            let mut depth = 1usize;
            let mut end_inner = start_inner;
            while end_inner < bytes.len() && depth > 0 {
                if bytes[end_inner] == b'(' {
                    depth += 1;
                } else if bytes[end_inner] == b')' {
                    depth -= 1;
                    if depth == 0 {
                        break;
                    }
                }
                end_inner += 1;
            }
            if depth != 0 {
                return Err(ValueError::new("CW009", format!("backgroundImage: unclosed gradient in \"{raw}\"."), None));
            }
            let inner = &raw[start_inner..end_inner];
            let args = split_top_level(inner, ',');
            for (idx, arg) in args.iter().enumerate() {
                if idx > 0 {
                    out.push_str(", ");
                }
                let trimmed = arg.trim();
                // First argument may be direction (e.g. `to right`, `180deg`, `circle at center`)
                if idx == 0 && is_gradient_direction(trimmed) {
                    out.push_str(trimmed);
                    continue;
                }
                // Otherwise parse color stop: `<color> [<pos> [<pos2>]]`
                let stop_parts = split_ws_outside_parens(trimmed);
                if let Some((first, tail)) = stop_parts.split_first() {
                    if let Ok(rgba) = parse_color(first, config, scheme, theme) {
                        if color_references_token(first, config) {
                            uses_token = true;
                        }
                        out.push_str(&rgba.to_rn_string());
                        for p in tail {
                            out.push(' ');
                            out.push_str(p);
                        }
                    } else {
                        out.push_str(trimmed);
                    }
                }
            }
            out.push(')');
            i = end_inner + 1;
        } else {
            let ch = rest.chars().next().unwrap_or('\0');
            out.push(ch);
            i += ch.len_utf8();
        }
    }
    Ok((out, uses_token))
}

fn is_gradient_direction(s: &str) -> bool {
    let l = s.to_ascii_lowercase();
    l.starts_with("to ")
        || l.ends_with("deg")
        || l.ends_with("rad")
        || l.ends_with("turn")
        || l.ends_with("grad")
        || l.starts_with("circle")
        || l.starts_with("ellipse")
        || l.starts_with("closest-")
        || l.starts_with("farthest-")
        || l.starts_with("at ")
}

fn parse_aspect_ratio(value: &StyleVal) -> Result<f64, ValueError> {
    match value {
        StyleVal::Num(n) => {
            if !n.is_finite() || *n <= 0.0 {
                return Err(ValueError::new("CW005", "aspectRatio: must be a positive number.".to_string(), None));
            }
            Ok(*n)
        }
        StyleVal::Str(raw) => {
            let t = raw.trim();
            if let Some((a, b)) = t.split_once('/') {
                let num: f64 = a.trim().parse().map_err(|_| ValueError::new("CW005", format!("aspectRatio: invalid \"{raw}\"."), None))?;
                let den: f64 = b.trim().parse().map_err(|_| ValueError::new("CW005", format!("aspectRatio: invalid \"{raw}\"."), None))?;
                if !num.is_finite() || !den.is_finite() || num <= 0.0 || den <= 0.0 {
                    return Err(ValueError::new("CW005", format!("aspectRatio: invalid ratio \"{raw}\"."), None));
                }
                return Ok((num / den * 10_000.0).round() / 10_000.0);
            }
            let n: f64 = t.parse().map_err(|_| ValueError::new("CW005", format!("aspectRatio: invalid \"{raw}\"."), None))?;
            if !n.is_finite() || n <= 0.0 {
                return Err(ValueError::new("CW005", format!("aspectRatio: invalid \"{raw}\"."), None));
            }
            Ok(n)
        }
        StyleVal::BoolTrue => Err(ValueError::new("CW008", "aspectRatio: true is not a value.".to_string(), None)),
    }
}

fn parse_native_transform(key: &str, value: &StyleVal) -> Result<Vec<(String, TransformArg)>, ValueError> {
    match key {
        "scale" => match value {
            StyleVal::Num(n) => Ok(vec![("scale".to_string(), TransformArg::Num(*n))]),
            StyleVal::Str(s) => {
                let parts: Vec<&str> = s.split_whitespace().collect();
                if parts.len() == 1 {
                    let n: f64 = parts[0].parse().map_err(|_| ValueError::new("CW005", format!("scale: invalid \"{s}\"."), None))?;
                    Ok(vec![("scale".to_string(), TransformArg::Num(n))])
                } else if parts.len() == 2 {
                    let sx: f64 = parts[0].parse().map_err(|_| ValueError::new("CW005", format!("scale: invalid \"{s}\"."), None))?;
                    let sy: f64 = parts[1].parse().map_err(|_| ValueError::new("CW005", format!("scale: invalid \"{s}\"."), None))?;
                    Ok(vec![
                        ("scaleX".to_string(), TransformArg::Num(sx)),
                        ("scaleY".to_string(), TransformArg::Num(sy)),
                    ])
                } else {
                    Err(ValueError::new("CW033", format!("scale: \"{s}\" is not supported on native."), None))
                }
            }
            StyleVal::BoolTrue => Err(ValueError::new("CW008", "scale: true is not a value.".to_string(), None)),
        },
        "rotate" => {
            let StyleVal::Str(s) = value else {
                return Err(ValueError::new("CW008", "rotate: pass an angle such as \"45deg\".".to_string(), None));
            };
            Ok(vec![("rotate".to_string(), TransformArg::Str(normalize_rn_angle(s.trim())?))])
        }
        "translate" => match value {
            StyleVal::Num(n) => Ok(vec![("translateX".to_string(), TransformArg::Num(*n))]),
            StyleVal::Str(s) => {
                let parts: Vec<&str> = s.split_whitespace().collect();
                if parts.is_empty() || parts.len() > 2 {
                    return Err(ValueError::new("CW033", format!("translate: \"{s}\" expects 1 or 2 lengths on native."), None));
                }
                let mut out = Vec::new();
                if let Some(x) = parse_px_plain(parts[0]) {
                    out.push(("translateX".to_string(), TransformArg::Num(x)));
                } else {
                    return Err(ValueError::new("CW033", format!("translate: \"{}\" must be pixels on native.", parts[0]), None));
                }
                if let Some(p1) = parts.get(1) {
                    if let Some(y) = parse_px_plain(p1) {
                        out.push(("translateY".to_string(), TransformArg::Num(y)));
                    } else {
                        return Err(ValueError::new("CW033", format!("translate: \"{p1}\" must be pixels on native."), None));
                    }
                }
                Ok(out)
            }
            StyleVal::BoolTrue => Err(ValueError::new("CW008", "translate: true is not a value.".to_string(), None)),
        },
        _ => {
            // CSS `transform: "translateX(10px) scale(0.95) rotate(15deg)"`
            let StyleVal::Str(s) = value else {
                return Err(ValueError::new("CW008", "transform: expects a transform string.".to_string(), None));
            };
            let trimmed = s.trim();
            if trimmed == "none" {
                return Ok(Vec::new());
            }
            let mut out = Vec::new();
            for tok in split_ws_outside_parens(trimmed) {
                let Some(open) = tok.find('(') else {
                    return Err(ValueError::new("CW033", format!("transform: cannot parse \"{tok}\" for native."), None));
                };
                if !tok.ends_with(')') {
                    return Err(ValueError::new("CW009", format!("transform: unclosed \"{tok}\"."), None));
                }
                let fn_name = &tok[..open];
                let inner = &tok[open + 1..tok.len() - 1];
                let args = split_top_level(inner, ',');
                match fn_name {
                    "translateX" | "translateY" => {
                        let px = parse_px_plain(args.first().copied().unwrap_or("")).ok_or_else(|| {
                            ValueError::new("CW033", format!("transform: {fn_name} requires pixels on native."), None)
                        })?;
                        out.push((fn_name.to_string(), TransformArg::Num(px)));
                    }
                    "translate" => {
                        let x = parse_px_plain(args.first().copied().unwrap_or("")).ok_or_else(|| {
                            ValueError::new("CW033", "transform: translate() requires pixels on native.".to_string(), None)
                        })?;
                        out.push(("translateX".to_string(), TransformArg::Num(x)));
                        if let Some(ys) = args.get(1) {
                            let y = parse_px_plain(ys).ok_or_else(|| {
                                ValueError::new("CW033", "transform: translate() Y requires pixels on native.".to_string(), None)
                            })?;
                            out.push(("translateY".to_string(), TransformArg::Num(y)));
                        }
                    }
                    "scale" => {
                        let x: f64 = args.first().copied().unwrap_or("").parse().map_err(|_| ValueError::new("CW005", "transform: invalid scale.".to_string(), None))?;
                        if let Some(ys) = args.get(1) {
                            let y: f64 = ys.parse().map_err(|_| ValueError::new("CW005", "transform: invalid scaleY.".to_string(), None))?;
                            out.push(("scaleX".to_string(), TransformArg::Num(x)));
                            out.push(("scaleY".to_string(), TransformArg::Num(y)));
                        } else {
                            out.push(("scale".to_string(), TransformArg::Num(x)));
                        }
                    }
                    "scaleX" | "scaleY" | "perspective" => {
                        let n: f64 = args.first().copied().unwrap_or("").parse().map_err(|_| ValueError::new("CW005", format!("transform: invalid {fn_name}."), None))?;
                        out.push((fn_name.to_string(), TransformArg::Num(n)));
                    }
                    "rotate" | "rotateX" | "rotateY" | "rotateZ" | "skewX" | "skewY" => {
                        let ang = normalize_rn_angle(args.first().copied().unwrap_or(""))?;
                        out.push((fn_name.to_string(), TransformArg::Str(ang)));
                    }
                    _ => {
                        return Err(ValueError::new(
                            "CW033",
                            format!("transform: \"{fn_name}\" is not supported on native. Workaround: use translateX, translateY, scale, scaleX, scaleY, rotate, skewX, skewY, or perspective."),
                            None,
                        ));
                    }
                }
            }
            Ok(out)
        }
    }
}

fn normalize_rn_angle(s: &str) -> Result<String, ValueError> {
    let t = s.trim();
    if t == "0" {
        return Ok("0deg".to_string());
    }
    if t.ends_with("deg") || t.ends_with("rad") {
        return Ok(t.to_string());
    }
    if let Some(v) = t.strip_suffix("turn") {
        if let Ok(n) = v.parse::<f64>() {
            return Ok(format!("{}deg", format_js_number(n * 360.0)));
        }
    }
    if let Some(v) = t.strip_suffix("grad") {
        if let Ok(n) = v.parse::<f64>() {
            return Ok(format!("{}deg", format_js_number(n * 0.9)));
        }
    }
    Err(ValueError::new("CW033", format!("Invalid angle \"{s}\" for native transform (use deg or rad)."), None))
}

fn pick_native_font_family(css_stack: &str, target: &str) -> Option<String> {
    let lower = css_stack.to_ascii_lowercase();
    if lower.starts_with("system-ui") || lower == "sans-serif" {
        return None; // Platform default system UI font on both iOS (SF) and Android (Roboto)
    }
    if lower.contains("monospace") || lower.contains("menlo") || lower.contains("jetbrains mono") {
        return Some(match target {
            "ios" => "Menlo".to_string(),
            "android" => "monospace".to_string(),
            _ => "monospace".to_string(),
        });
    }
    let first = css_stack.split(',').next()?.trim().trim_matches('"').trim_matches('\'');
    if first.is_empty() {
        None
    } else {
        Some(first.to_string())
    }
}

fn is_length_like_token(tok: &str) -> bool {
    let b = tok.as_bytes();
    if b.is_empty() {
        return false;
    }
    let first = if b[0] == b'-' || b[0] == b'+' {
        b.get(1).copied().unwrap_or(0)
    } else {
        b[0]
    };
    first.is_ascii_digit() || first == b'.'
}

fn split_ws_outside_parens(s: &str) -> Vec<&str> {
    let mut out = Vec::new();
    let bytes = s.as_bytes();
    let mut depth = 0usize;
    let mut start: Option<usize> = None;
    for (i, &b) in bytes.iter().enumerate() {
        match b {
            b'(' => {
                if start.is_none() {
                    start = Some(i);
                }
                depth += 1;
            }
            b')' => depth = depth.saturating_sub(1),
            c if c.is_ascii_whitespace() && depth == 0 => {
                if let Some(st) = start.take() {
                    out.push(&s[st..i]);
                }
            }
            _ => {
                if start.is_none() {
                    start = Some(i);
                }
            }
        }
    }
    if let Some(st) = start {
        out.push(&s[st..]);
    }
    out
}

/// Builds one frozen `NativeTableEntry` by merging all `NativeAtom`s belonging to a static bundle.
pub fn build_native_entry(id: String, origin: Origin, atoms: &[NativeAtom]) -> NativeTableEntry {
    let mut deps = 0u32;
    let mut scheme_dependent = false;
    let mut base_light: BTreeMap<String, NativeVal> = BTreeMap::new();
    let mut base_dark: BTreeMap<String, NativeVal> = BTreeMap::new();
    let mut base_themes: BTreeMap<String, BTreeMap<String, NativeVal>> = BTreeMap::new();
    let mut base_tokens: BTreeMap<String, TokenBinding> = BTreeMap::new();
    let mut base_dyn: BTreeMap<String, NativeVal> = BTreeMap::new();
    let mut extra_props: BTreeMap<String, NativeVal> = BTreeMap::new();
    let mut motion: BTreeMap<String, String> = BTreeMap::new();
    let mut base_longhands: BTreeSet<String> = BTreeSet::new();
    let mut cond_longhands: BTreeSet<String> = BTreeSet::new();
    let mut slots: Vec<NativeSlotRule> = Vec::new();

    // Group conditional atoms by canonical condition signature `(order, cond_names)`.
    let mut cond_groups: BTreeMap<(String, Vec<String>), NativeCondRule> = BTreeMap::new();

    for atom in atoms {
        deps |= atom.deps;
        let active_cond_names: Vec<String> = {
            let mut v: Vec<String> = atom.conditions.iter().map(|c| c.name.clone()).collect();
            v.sort();
            v
        };
        let is_uncond = active_cond_names.is_empty();

        if let Some(ref slot_spec) = atom.slot {
            let idx = slots.len();
            if is_uncond {
                base_longhands.insert(atom.longhand.clone());
            } else {
                cond_longhands.insert(format!("{}|{}", atom.longhand, atom.cond_key));
            }
            slots.push(NativeSlotRule {
                index: idx,
                conditions: active_cond_names,
                order: atom.order.clone(),
                spec: slot_spec.clone(),
            });
            continue;
        }

        if is_uncond {
            base_longhands.insert(atom.longhand.clone());
            if atom.scheme_dependent {
                scheme_dependent = true;
            }
            merge_prop_map(&mut base_light, &mut base_dyn, &atom.light);
            merge_prop_map(&mut base_dark, &mut base_dyn, &atom.dark);
            for (tn, tm) in &atom.themes {
                let entry = base_themes.entry(tn.clone()).or_default();
                for (k, v) in tm {
                    if !v.is_dynamic_env() {
                        merge_prop_val(entry, k, v);
                    }
                }
            }
            for (k, tb) in &atom.token_bindings {
                base_tokens.insert(k.clone(), tb.clone());
            }
            for (k, v) in &atom.extra_props {
                extra_props.insert(k.clone(), v.clone());
            }
            for (k, v) in &atom.motion {
                motion.insert(k.clone(), v.clone());
            }
        } else {
            cond_longhands.insert(format!("{}|{}", atom.longhand, atom.cond_key));
            let key = (atom.order.clone(), active_cond_names.clone());
            let rule = cond_groups.entry(key).or_insert_with(|| NativeCondRule {
                conditions: active_cond_names,
                order: atom.order.clone(),
                scheme_dependent: false,
                light: BTreeMap::new(),
                dark: BTreeMap::new(),
                themes: BTreeMap::new(),
                tokens: BTreeMap::new(),
                dyn_vals: BTreeMap::new(),
                extra_props: BTreeMap::new(),
                motion: BTreeMap::new(),
            });
            if atom.scheme_dependent {
                rule.scheme_dependent = true;
            }
            merge_prop_map(&mut rule.light, &mut rule.dyn_vals, &atom.light);
            merge_prop_map(&mut rule.dark, &mut rule.dyn_vals, &atom.dark);
            for (tn, tm) in &atom.themes {
                let entry = rule.themes.entry(tn.clone()).or_default();
                for (k, v) in tm {
                    if !v.is_dynamic_env() {
                        merge_prop_val(entry, k, v);
                    }
                }
            }
            for (k, tb) in &atom.token_bindings {
                rule.tokens.insert(k.clone(), tb.clone());
            }
            for (k, v) in &atom.extra_props {
                rule.extra_props.insert(k.clone(), v.clone());
            }
            for (k, v) in &atom.motion {
                rule.motion.insert(k.clone(), v.clone());
            }
        }
    }

    // If base_light has a static `fontSize` and `base_dyn` has `LineHeightFactor`, resolve directly!
    resolve_static_line_height(&mut base_light, &mut base_dark, &mut base_dyn);

    // Collapse uniform 4-side borders (`borderTop*` == `borderBottom*` == `borderStart*` == `borderEnd*`)
    // into RN shorthand `borderWidth` / `borderColor` for smaller tables and idiomatic RN StyleSheet output.
    collapse_uniform_borders(&mut base_light, &mut base_dark, &mut base_themes, &mut base_tokens);

    // Ensure every configured theme has full base props merged cleanly when scheme_dependent.
    if scheme_dependent {
        for (tn, tm) in &mut base_themes {
            let _ = tn;
            for (k, v) in &base_light {
                tm.entry(k.clone()).or_insert_with(|| v.clone());
            }
        }
    }

    // Sort rules by `(order, conditions)` ascending so later higher-precedence rules override earlier ones!
    let mut rules: Vec<NativeCondRule> = cond_groups.into_values().collect();
    for rule in &mut rules {
        collapse_uniform_borders(&mut rule.light, &mut rule.dark, &mut rule.themes, &mut rule.tokens);
    }

    NativeTableEntry {
        id,
        origin,
        deps,
        scheme_dependent,
        base_light,
        base_dark,
        base_themes,
        base_tokens,
        base_dyn,
        rules,
        extra_props,
        motion,
        base_longhands,
        cond_longhands,
        slots,
    }
}

fn collapse_four_sides(
    sides: [&str; 4],
    shorthand: &str,
    light: &mut BTreeMap<String, NativeVal>,
    dark: &mut BTreeMap<String, NativeVal>,
    themes: &mut BTreeMap<String, BTreeMap<String, NativeVal>>,
    tokens: &mut BTreeMap<String, TokenBinding>,
) {
    let Some(v0) = light.get(sides[0]).cloned() else {
        return;
    };
    if !sides[1..].iter().all(|k| light.get(*k) == Some(&v0)) {
        return;
    }
    let d0 = dark.get(sides[0]).cloned();
    if d0.is_some() && !sides[1..].iter().all(|k| dark.get(*k) == d0.as_ref()) {
        return;
    }
    for tm in themes.values() {
        if let Some(t0) = tm.get(sides[0]) {
            if !sides[1..].iter().all(|k| tm.get(*k) == Some(t0)) {
                return;
            }
        } else if sides[1..].iter().any(|k| tm.contains_key(*k)) {
            return;
        }
    }
    let tok0 = tokens.get(sides[0]).cloned();
    if tok0.is_some() && !sides[1..].iter().all(|k| tokens.get(*k) == tok0.as_ref()) {
        return;
    }
    if tok0.is_none() && sides[1..].iter().any(|k| tokens.contains_key(*k)) {
        return;
    }

    let theme_vals: Vec<(String, NativeVal)> = themes
        .iter()
        .filter_map(|(tn, tm)| tm.get(sides[0]).cloned().map(|v| (tn.clone(), v)))
        .collect();

    for k in sides {
        light.remove(k);
        dark.remove(k);
        tokens.remove(k);
        for tm in themes.values_mut() {
            tm.remove(k);
        }
    }
    light.insert(shorthand.to_string(), v0);
    if let Some(dv) = d0 {
        dark.insert(shorthand.to_string(), dv);
    }
    for (tn, tv) in theme_vals {
        if let Some(tm) = themes.get_mut(&tn) {
            tm.insert(shorthand.to_string(), tv);
        }
    }
    if let Some(tb) = tok0 {
        tokens.insert(shorthand.to_string(), tb);
    }
}

fn collapse_uniform_borders(
    light: &mut BTreeMap<String, NativeVal>,
    dark: &mut BTreeMap<String, NativeVal>,
    themes: &mut BTreeMap<String, BTreeMap<String, NativeVal>>,
    tokens: &mut BTreeMap<String, TokenBinding>,
) {
    collapse_four_sides(
        ["borderTopWidth", "borderBottomWidth", "borderStartWidth", "borderEndWidth"],
        "borderWidth",
        light,
        dark,
        themes,
        tokens,
    );
    collapse_four_sides(
        ["borderTopColor", "borderBottomColor", "borderStartColor", "borderEndColor"],
        "borderColor",
        light,
        dark,
        themes,
        tokens,
    );
}

fn resolve_static_line_height(
    light: &mut BTreeMap<String, NativeVal>,
    dark: &mut BTreeMap<String, NativeVal>,
    dyn_map: &mut BTreeMap<String, NativeVal>,
) {
    if let Some(NativeVal::LineHeightFactor { factor }) = dyn_map.get("lineHeight").cloned() {
        if let Some(NativeVal::Num(fs)) = light.get("fontSize") {
            let lh = (fs * factor * 100.0).round() / 100.0;
            light.insert("lineHeight".to_string(), NativeVal::Num(lh));
            dark.insert("lineHeight".to_string(), NativeVal::Num(lh));
            dyn_map.remove("lineHeight");
        }
    }
}

fn merge_prop_val(dest: &mut BTreeMap<String, NativeVal>, key: &str, val: &NativeVal) {
    if key == "transform" {
        if let (Some(NativeVal::Transform(existing)), NativeVal::Transform(added)) =
            (dest.get_mut("transform"), val)
        {
            for item in added {
                existing.retain(|(k, _)| k != &item.0);
                existing.push(item.clone());
            }
            return;
        }
    }
    dest.insert(key.to_string(), val.clone());
}

fn merge_prop_map(
    static_dest: &mut BTreeMap<String, NativeVal>,
    dyn_dest: &mut BTreeMap<String, NativeVal>,
    src: &BTreeMap<String, NativeVal>,
) {
    for (k, v) in src {
        if v.is_dynamic_env() {
            // Also keep the default 1x value in static_dest so fast path works when fontScale==1/LTR!
            static_dest.insert(k.clone(), v.clone());
            dyn_dest.insert(k.clone(), v.clone());
        } else {
            merge_prop_val(static_dest, k, v);
        }
    }
}

/// Returns true if a `NativeTableEntry` is 100% static (zero hooks, zero slots, zero rules, zero extra props).
pub fn is_pure_static_entry(e: &NativeTableEntry) -> bool {
    e.deps == 0
        && !e.scheme_dependent
        && e.rules.is_empty()
        && e.base_dyn.is_empty()
        && e.extra_props.is_empty()
        && e.motion.is_empty()
        && e.slots.is_empty()
        && e.base_tokens.is_empty()
}

fn write_prop_map_json(out: &mut String, map: &BTreeMap<String, NativeVal>) {
    out.push('{');
    for (i, (k, v)) in map.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        write_str(out, k);
        out.push(':');
        v.write_static_json(out);
    }
    out.push('}');
}

fn write_dyn_map_json(out: &mut String, map: &BTreeMap<String, NativeVal>) {
    out.push('{');
    for (i, (k, v)) in map.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        write_str(out, k);
        out.push(':');
        v.write_dyn_json(out);
    }
    out.push('}');
}

fn write_token_map_json(out: &mut String, map: &BTreeMap<String, TokenBinding>) {
    out.push('{');
    for (i, (k, tb)) in map.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        write_str(out, k);
        out.push_str(":{\"k\":");
        write_str(out, tb.kind);
        out.push_str(",\"e\":");
        write_str(out, &tb.expr);
        if let Some(p) = tb.part {
            out.push_str(",\"p\":");
            write_str(out, p);
        }
        out.push('}');
    }
    out.push('}');
}

/// Serializes one `NativeTableEntry` as compact JSON/JS object literal for `__cwTable({...})`.
pub fn write_native_entry_json(out: &mut String, e: &NativeTableEntry) {
    out.push_str("{\"o\":");
    out.push_str(if e.origin == Origin::Base { "0" } else { "1" });
    out.push_str(&format!(",\"deps\":{}", e.deps));
    if e.scheme_dependent {
        out.push_str(",\"light\":");
        write_prop_map_json(out, &e.base_light);
        out.push_str(",\"dark\":");
        write_prop_map_json(out, &e.base_dark);
        if !e.base_themes.is_empty() {
            out.push_str(",\"themes\":{");
            for (i, (tn, tm)) in e.base_themes.iter().enumerate() {
                if i > 0 {
                    out.push(',');
                }
                write_str(out, tn);
                out.push(':');
                write_prop_map_json(out, tm);
            }
            out.push('}');
        }
    } else if !e.base_light.is_empty() {
        out.push_str(",\"s\":");
        write_prop_map_json(out, &e.base_light);
    }
    if !e.base_tokens.is_empty() {
        out.push_str(",\"tok\":");
        write_token_map_json(out, &e.base_tokens);
    }
    if !e.base_dyn.is_empty() {
        out.push_str(",\"dyn\":");
        write_dyn_map_json(out, &e.base_dyn);
    }
    if !e.extra_props.is_empty() {
        out.push_str(",\"props\":");
        write_prop_map_json(out, &e.extra_props);
    }
    if !e.motion.is_empty() {
        out.push_str(",\"motion\":{");
        for (i, (k, v)) in e.motion.iter().enumerate() {
            if i > 0 {
                out.push(',');
            }
            write_str(out, k);
            out.push(':');
            write_str(out, v);
        }
        out.push('}');
    }
    if !e.rules.is_empty() {
        out.push_str(",\"rules\":[");
        for (i, r) in e.rules.iter().enumerate() {
            if i > 0 {
                out.push(',');
            }
            out.push_str("{\"c\":[");
            for (j, cn) in r.conditions.iter().enumerate() {
                if j > 0 {
                    out.push(',');
                }
                write_str(out, cn);
            }
            out.push_str("],\"r\":");
            write_str(out, &r.order);
            if r.scheme_dependent {
                out.push_str(",\"light\":");
                write_prop_map_json(out, &r.light);
                out.push_str(",\"dark\":");
                write_prop_map_json(out, &r.dark);
                if !r.themes.is_empty() {
                    out.push_str(",\"themes\":{");
                    for (ti, (tn, tm)) in r.themes.iter().enumerate() {
                        if ti > 0 {
                            out.push(',');
                        }
                        write_str(out, tn);
                        out.push(':');
                        write_prop_map_json(out, tm);
                    }
                    out.push('}');
                }
            } else if !r.light.is_empty() {
                out.push_str(",\"s\":");
                write_prop_map_json(out, &r.light);
            }
            if !r.tokens.is_empty() {
                out.push_str(",\"tok\":");
                write_token_map_json(out, &r.tokens);
            }
            if !r.dyn_vals.is_empty() {
                out.push_str(",\"dyn\":");
                write_dyn_map_json(out, &r.dyn_vals);
            }
            if !r.extra_props.is_empty() {
                out.push_str(",\"props\":");
                write_prop_map_json(out, &r.extra_props);
            }
            if !r.motion.is_empty() {
                out.push_str(",\"motion\":{");
                for (mi, (k, v)) in r.motion.iter().enumerate() {
                    if mi > 0 {
                        out.push(',');
                    }
                    write_str(out, k);
                    out.push(':');
                    write_str(out, v);
                }
                out.push('}');
            }
            out.push('}');
        }
        out.push(']');
    }
    if !e.slots.is_empty() {
        out.push_str(",\"slots\":[");
        for (i, sr) in e.slots.iter().enumerate() {
            if i > 0 {
                out.push(',');
            }
            out.push_str("{\"p\":");
            write_str(out, &sr.spec.rn_prop);
            out.push_str(",\"lh\":");
            write_str(out, &sr.spec.longhand);
            out.push_str(&format!(",\"m\":{},\"sc\":", sr.spec.mode));
            write_str(out, &sr.spec.scale);
            out.push_str(",\"r\":");
            write_str(out, &sr.order);
            if !sr.conditions.is_empty() {
                out.push_str(",\"c\":[");
                for (j, cn) in sr.conditions.iter().enumerate() {
                    if j > 0 {
                        out.push(',');
                    }
                    write_str(out, cn);
                }
                out.push(']');
            }
            out.push('}');
        }
        out.push(']');
    }
    if !e.base_longhands.is_empty() {
        out.push_str(",\"keys\":[");
        for (i, k) in e.base_longhands.iter().enumerate() {
            if i > 0 {
                out.push(',');
            }
            write_str(out, k);
        }
        out.push(']');
    }
    out.push('}');
    let _ = json::quote;
}

pub fn write_native_table_module(entries: &[NativeTableEntry]) -> String {
    let mut out = String::with_capacity(entries.len() * 128 + 32);
    out.push('{');
    for (i, e) in entries.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        write_str(&mut out, &e.id);
        out.push(':');
        write_native_entry_json(&mut out, e);
    }
    out.push('}');
    out
}

/// Decision tree for native/host style leaves (mirrors `tree::Tree` for web).
#[derive(Debug, Clone)]
pub enum NativeTree {
    None,
    Leaf(NativeAtom),
    Branch {
        test: Test,
        yes: Box<NativeTree>,
        no: Box<NativeTree>,
    },
}

pub fn native_branch(test: Test, yes: NativeTree, no: NativeTree) -> NativeTree {
    let yes = native_assume(yes, &test, true);
    let no = native_assume(no, &test, false);
    if native_same(&yes, &no) {
        yes
    } else {
        NativeTree::Branch {
            test,
            yes: Box::new(yes),
            no: Box::new(no),
        }
    }
}

fn native_assume(tree: NativeTree, test: &Test, answer: bool) -> NativeTree {
    match tree {
        NativeTree::Branch { test: t, yes, no } => {
            if test.pure && t.text == test.text {
                native_assume(if answer { *yes } else { *no }, test, answer)
            } else {
                native_branch(t, native_assume(*yes, test, answer), native_assume(*no, test, answer))
            }
        }
        other => other,
    }
}

pub fn native_same(a: &NativeTree, b: &NativeTree) -> bool {
    match (a, b) {
        (NativeTree::None, NativeTree::None) => true,
        (NativeTree::Leaf(la), NativeTree::Leaf(lb)) => {
            la.longhand == lb.longhand
                && la.cond_key == lb.cond_key
                && la.deps == lb.deps
                && la.light == lb.light
                && la.dark == lb.dark
                && la.extra_props == lb.extra_props
                && la.motion == lb.motion
                && la.slot == lb.slot
        }
        (
            NativeTree::Branch { test: ta, yes: ya, no: na },
            NativeTree::Branch { test: tb, yes: yb, no: nb },
        ) => ta.pure && ta.text == tb.text && native_same(ya, yb) && native_same(na, nb),
        _ => false,
    }
}

pub fn native_tree_has_atoms(tree: &NativeTree) -> bool {
    match tree {
        NativeTree::None => false,
        NativeTree::Leaf(_) => true,
        NativeTree::Branch { yes, no, .. } => native_tree_has_atoms(yes) || native_tree_has_atoms(no),
    }
}

pub fn native_tree_to_value_ir(tree: &NativeTree) -> Option<ValueIr> {
    match tree {
        NativeTree::None => None,
        NativeTree::Leaf(atom) => {
            if let Some(ref slot) = atom.slot {
                Some(ValueIr::Dynamic {
                    expression: slot.expr.clone(),
                    variable: slot.rn_prop.clone(),
                    mode: slot.mode,
                    path: slot.scale.clone(),
                    sure: slot.sure,
                    class_name: format!("native-slot:{}", slot.rn_prop),
                })
            } else {
                let mut preview = String::new();
                write_prop_map_json(&mut preview, &atom.light);
                Some(ValueIr::Static {
                    raw: preview.clone(),
                    css: preview,
                    class_name: format!("native:{}", atom.longhand),
                })
            }
        }
        NativeTree::Branch { test, yes, no } => Some(ValueIr::Branch {
            test: test.text.clone(),
            yes: native_tree_to_value_ir(yes).map(Box::new),
            no: native_tree_to_value_ir(no).map(Box::new),
        }),
    }
}

#[cfg(test)]
mod tests {
    use crate::compile::{compile, CompileOptions};
    use crate::config::Config;
    use crate::evaluate::ExternalConstants;
    use crate::native_matrix::platform_matrix_json;

    fn compile_native(body: &str, target: &str) -> crate::compile::Compilation {
        let cfg = Config::default_config();
        let srcs = vec!["cordwain".to_string(), "cordwain/style".to_string()];
        let exts = ExternalConstants::new();
        let full = format!("import {{ style, baseStyle, variants }} from \"cordwain\";\n{body}");
        let mut opts = CompileOptions::simple(&cfg, &srcs, &exts);
        opts.target = target;
        opts.emit_code = true;
        opts.emit_ir = true;
        compile(&full, "Screen.tsx", &opts)
    }

    #[test]
    fn static_styles_emit_zero_hooks_and_frozen_stylesheet_ref() {
        let res = compile_native(
            r#"export function Card() { return <View {...style({ px: 12, r: "md", w: 120, opacity: 0.9, aspect: "16 / 9" })} />; }"#,
            "native",
        );
        assert!(res.diagnostics.is_empty(), "{:?}", res.diagnostics);
        let code = res.code.expect("code");
        assert!(!code.contains("__cwSub"), "static styles must not emit hooks: {code}");
        assert!(code.contains("style={__cw.t0.s}"), "got {code}");
        assert!(code.contains("\"paddingStart\":12"), "got {code}");
        assert!(code.contains("\"paddingEnd\":12"), "got {code}");
        assert!(code.contains("\"aspectRatio\":1.7778"), "got {code}");
    }

    #[test]
    fn reactive_component_hoists_single_subscription() {
        let res = compile_native(
            r#"export function Row({ items }: { items: string[] }) {
  return (
    <View {...style({ bg: "raised", p: 12 })}>
      {items.map((x) => <Text key={x} {...style({ color: "ink", minH: 44, w: { default: "100%", md: 320 } })}>{x}</Text>)}
    </View>
  );
}"#,
            "native",
        );
        assert!(res.diagnostics.is_empty(), "{:?}", res.diagnostics);
        let code = res.code.expect("code");
        assert_eq!(code.matches("__cwSub(").count(), 1, "expected exactly 1 subscription: {code}");
        // Must include THEME | SCHEME | SIZE | TEXT_SIZE (1 | 2 | 4 | 16 = 23)
        assert!(code.contains("const __cwEnv = __cwSub(23);"), "got {code}");
    }

    #[test]
    fn fills_mix_alpha_fluid_box_shadow_gradients_and_pressable_states() {
        let res = compile_native(
            r#"export function Fancy() {
  return (
    <Pressable {...style({
      bg: { default: "mix(accent, raised, 30%)", press: "alpha(accent, 0.5)" },
      shadow: "float",
      backgroundImage: "linear-gradient(135deg, $accent 0%, $raised 100%)",
      w: "fluid(120px, 320px)",
    })} />
  );
}"#,
            "native",
        );
        assert!(res.diagnostics.is_empty(), "{:?}", res.diagnostics);
        let code = res.code.expect("code");
        assert!(code.contains("\"boxShadow\":"), "got {code}");
        assert!(code.contains("linear-gradient(135deg, #"), "got {code}");
        assert!(code.contains("\"k\":\"fluid\""), "got {code}");
        assert!(code.contains("(__s) => __cwState("), "got {code}");
    }

    #[test]
    fn unsupported_properties_conditions_and_pseudos_fail_with_reason_and_workaround() {
        let res = compile_native(
            r#"const a = style({ columns: 3, backdropFilter: "blur(8px)", "::before": { content: "x" }, bg: { print: "ink" } });"#,
            "native",
        );
        assert!(res.diagnostics.len() >= 4, "got {:?}", res.diagnostics);
        assert!(res.diagnostics.iter().any(|d| d.code == "CW030" && d.message.contains("Workaround:")));
        assert!(res.diagnostics.iter().any(|d| d.code == "CW031" && d.message.contains("Workaround:")));
        assert!(res.diagnostics.iter().any(|d| d.code == "CW034" && d.message.contains("Workaround:")));
    }

    #[test]
    fn web_only_branch_does_not_error_on_native() {
        let res = compile_native(
            r#"const a = style({ display: { web: "grid", native: "flex" }, cursor: { web: "grab", native: "pointer" } });"#,
            "native",
        );
        assert!(res.diagnostics.is_empty(), "{:?}", res.diagnostics);
    }

    #[test]
    fn platform_matrix_json_is_valid_and_complete() {
        let text = platform_matrix_json();
        let parsed = crate::json::parse(&text).expect("valid JSON");
        let props = parsed.get("properties").and_then(|v| v.as_obj()).expect("properties");
        assert!(props.contains_key("px"));
        assert!(props.contains_key("shadow"));
        assert!(props.contains_key("aspect"));
        assert!(props.contains_key("backdropFilter"));
        assert_eq!(
            props.get("backdropFilter").and_then(|p| p.get("native")).and_then(|v| v.as_str()),
            Some("unsupported")
        );
    }

    #[test]
    fn fuzz_native_and_host_never_panic() {
        let cfg = Config::default_config();
        let srcs = vec!["cordwain".to_string()];
        let exts = ExternalConstants::new();
        let mut seed: u64 = 0xCAFE_BABE_9876_5432;
        let mut next = || -> u64 {
            seed = seed.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
            seed >> 16
        };
        let toks = [
            "style(", "baseStyle(", "variants(", "{", "}", ":", ",", "px", "bg", "color", "shadow",
            "aspect", "minH", "r", "border", "backgroundImage", "hover", "press", "dark", "ios",
            "android", "web", "print", "\"mix(accent, raised, 50%)\"", "\"alpha(ink, 0.2)\"",
            "\"fluid(10px, 20px)\"", "\"linear-gradient(red, blue)\"", "\"16 / 9\"", "44", "-8",
            "\"none\"", "::before", "backdropFilter", "columns", "on ? ", " : ", "<Pressable ",
            "<View ", "/>", "function A() { return ", " }",
        ];
        for i in 0..300 {
            let mut s = String::from("import { style, baseStyle, variants } from \"cordwain\";\n");
            let n = (next() % 35) + 1;
            for _ in 0..n {
                s.push_str(toks[(next() as usize) % toks.len()]);
                if next() % 2 == 0 {
                    s.push(' ');
                }
            }
            for target in ["native", "ios", "android", "host"] {
                let mut opts = CompileOptions::simple(&cfg, &srcs, &exts);
                opts.target = target;
                opts.emit_code = true;
                let _ = compile(&s, &format!("nfuzz_{i}.tsx"), &opts);
            }
        }
    }
}
