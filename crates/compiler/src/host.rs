//! `host` back end for Cordwain: compiles IR/NativeTableEntry into numbered binary
//! style tables (`CWHT` v1 + Welt Commit Protocol v1 `OP_STYLE_TABLE` 8-byte records).
//! Contract documented in `docs/host-tables.md` and aligned with `welt/docs/protocol.md`.

use std::collections::BTreeMap;

use crate::config::Config;
use crate::json::write_str;
use crate::native::{NativeAtom, NativeTableEntry, NativeVal, TransformArg};
use crate::native_color::parse_color;

pub const CWHT_MAGIC: u32 = 0x5448_5743; // "CWHT" little-endian
pub const CWHT_VERSION: u32 = 1;
pub const THEME_ANY: u16 = 0xFFFF;

// Host `stateMask` bits (u16)
pub const HOST_STATE_HOVER: u16 = 1 << 0;
pub const HOST_STATE_PRESS: u16 = 1 << 1;
pub const HOST_STATE_FOCUS: u16 = 1 << 2;
pub const HOST_STATE_DISABLED: u16 = 1 << 3;
pub const HOST_STATE_SELECTED: u16 = 1 << 4;
pub const HOST_STATE_CHECKED: u16 = 1 << 5;
pub const HOST_STATE_OPEN: u16 = 1 << 6;
pub const HOST_STATE_INVALID: u16 = 1 << 7;
pub const HOST_STATE_WITHIN: u16 = 1 << 8;
pub const HOST_STATE_GROUP_HOVER: u16 = 1 << 9;
pub const HOST_STATE_PEER_HOVER: u16 = 1 << 10;
pub const HOST_STATE_PEER_FOCUS: u16 = 1 << 11;
pub const HOST_STATE_PEER_CHECKED: u16 = 1 << 12;
pub const HOST_STATE_ENTER: u16 = 1 << 13;

// Host `envMask` bits (u16)
pub const HOST_ENV_LIGHT: u16 = 1 << 0;
pub const HOST_ENV_DARK: u16 = 1 << 1;
pub const HOST_ENV_RTL: u16 = 1 << 2;
pub const HOST_ENV_PORTRAIT: u16 = 1 << 3;
pub const HOST_ENV_LANDSCAPE: u16 = 1 << 4;
pub const HOST_ENV_CONTRAST: u16 = 1 << 5;
pub const HOST_ENV_REDUCED: u16 = 1 << 6;
pub const HOST_ENV_TOUCH: u16 = 1 << 7;
pub const HOST_ENV_IOS: u16 = 1 << 8;
pub const HOST_ENV_ANDROID: u16 = 1 << 9;

// Host table flags
pub const HOST_TABLE_FLAG_MIN_H_SCALES: u16 = 1 << 0;
pub const HOST_TABLE_FLAG_HAS_MOTION: u16 = 1 << 1;

// Welt Commit Protocol v1 `StyleValueTag`
pub const TAG_AUTO: u8 = 0;
pub const TAG_PX: u8 = 1;
pub const TAG_PERCENT: u8 = 2;
pub const TAG_ENUM: u8 = 3;
pub const TAG_COLOR_RGBA32: u8 = 4;
pub const TAG_FLOAT: u8 = 5;
pub const TAG_INT: u8 = 6;
pub const TAG_SEMANTIC_COLOR: u8 = 7;

// Welt Commit Protocol v1 `StylePropId` (exact match to welt/packages/protocol/src/constants.ts)
pub mod prop_id {
    pub const DISPLAY: u16 = 1;
    pub const POSITION: u16 = 2;
    pub const FLEX_DIRECTION: u16 = 3;
    pub const FLEX_WRAP: u16 = 4;
    pub const JUSTIFY_CONTENT: u16 = 5;
    pub const ALIGN_ITEMS: u16 = 6;
    pub const ALIGN_SELF: u16 = 7;
    pub const ALIGN_CONTENT: u16 = 8;
    pub const FLEX_GROW: u16 = 9;
    pub const FLEX_SHRINK: u16 = 10;
    pub const FLEX_BASIS: u16 = 11;
    pub const WIDTH: u16 = 12;
    pub const HEIGHT: u16 = 13;
    pub const MIN_WIDTH: u16 = 14;
    pub const MIN_HEIGHT: u16 = 15;
    pub const MAX_WIDTH: u16 = 16;
    pub const MAX_HEIGHT: u16 = 17;
    pub const ASPECT_RATIO: u16 = 18;
    pub const MARGIN_TOP: u16 = 19;
    pub const MARGIN_RIGHT: u16 = 20;
    pub const MARGIN_BOTTOM: u16 = 21;
    pub const MARGIN_LEFT: u16 = 22;
    pub const PADDING_TOP: u16 = 23;
    pub const PADDING_RIGHT: u16 = 24;
    pub const PADDING_BOTTOM: u16 = 25;
    pub const PADDING_LEFT: u16 = 26;
    pub const BORDER_TOP_WIDTH: u16 = 27;
    pub const BORDER_RIGHT_WIDTH: u16 = 28;
    pub const BORDER_BOTTOM_WIDTH: u16 = 29;
    pub const BORDER_LEFT_WIDTH: u16 = 30;
    pub const TOP: u16 = 31;
    pub const RIGHT: u16 = 32;
    pub const BOTTOM: u16 = 33;
    pub const LEFT: u16 = 34;
    pub const ROW_GAP: u16 = 35;
    pub const COLUMN_GAP: u16 = 36;
    pub const OVERFLOW: u16 = 37;
    pub const DIRECTION: u16 = 38;
    pub const BOX_SIZING: u16 = 39;
    pub const ORDER: u16 = 40;
    pub const Z_INDEX: u16 = 41;
    pub const BACKGROUND_COLOR: u16 = 42;
    pub const COLOR: u16 = 43;
    pub const BORDER_COLOR: u16 = 44;
    pub const BORDER_RADIUS: u16 = 45;
    pub const BORDER_TOP_LEFT_RADIUS: u16 = 46;
    pub const BORDER_TOP_RIGHT_RADIUS: u16 = 47;
    pub const BORDER_BOTTOM_RIGHT_RADIUS: u16 = 48;
    pub const BORDER_BOTTOM_LEFT_RADIUS: u16 = 49;
    pub const OPACITY: u16 = 50;
    pub const FONT_SIZE: u16 = 51;
    pub const FONT_WEIGHT: u16 = 52;
    pub const FONT_STYLE: u16 = 53;
    pub const FONT_FAMILY: u16 = 54;
    pub const LINE_HEIGHT: u16 = 55;
    pub const LETTER_SPACING: u16 = 56;
    pub const TEXT_ALIGN: u16 = 57;
    pub const TEXT_DECORATION: u16 = 58;
    pub const SHADOW_COLOR: u16 = 59;
    pub const SHADOW_OPACITY: u16 = 60;
    pub const SHADOW_RADIUS: u16 = 61;
    pub const SHADOW_OFFSET_X: u16 = 62;
    pub const SHADOW_OFFSET_Y: u16 = 63;
    pub const TINT_COLOR: u16 = 64;
    pub const SCALE_X: u16 = 65;
    pub const SCALE_Y: u16 = 66;
    pub const TRANSLATE_X: u16 = 67;
    pub const TRANSLATE_Y: u16 = 68;
    pub const ROTATE_DEG: u16 = 69;
}

/// Exact 8-byte Welt Protocol v1 binary style record.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct HostStyleRecord {
    pub prop_id: u16,
    pub tag: u8,
    pub raw_value: u32,
}

impl HostStyleRecord {
    pub fn auto(prop_id: u16) -> Self {
        Self { prop_id, tag: TAG_AUTO, raw_value: 0 }
    }
    pub fn px(prop_id: u16, v: f32) -> Self {
        Self { prop_id, tag: TAG_PX, raw_value: sanitize_f32(v).to_bits() }
    }
    pub fn percent(prop_id: u16, v: f32) -> Self {
        Self { prop_id, tag: TAG_PERCENT, raw_value: sanitize_f32(v).to_bits() }
    }
    pub fn enum_val(prop_id: u16, v: u32) -> Self {
        Self { prop_id, tag: TAG_ENUM, raw_value: v }
    }
    pub fn color(prop_id: u16, rgba32: u32) -> Self {
        Self { prop_id, tag: TAG_COLOR_RGBA32, raw_value: rgba32 }
    }
    pub fn float(prop_id: u16, v: f32) -> Self {
        Self { prop_id, tag: TAG_FLOAT, raw_value: sanitize_f32(v).to_bits() }
    }
    pub fn int(prop_id: u16, v: i32) -> Self {
        Self { prop_id, tag: TAG_INT, raw_value: v as u32 }
    }

    pub fn write_bytes(&self, out: &mut Vec<u8>) {
        out.extend_from_slice(&self.prop_id.to_le_bytes());
        out.push(self.tag);
        out.push(0u8); // flags = 0 in Protocol v1
        out.extend_from_slice(&self.raw_value.to_le_bytes());
    }
}

fn sanitize_f32(v: f32) -> f32 {
    if v.is_finite() { v } else { 0.0 }
}

#[derive(Debug, Clone)]
pub struct HostThemeEntry {
    pub theme_id: u16,
    pub scheme: u8, // 0 = light, 1 = dark
    pub name: String,
}

#[derive(Debug, Clone)]
pub struct HostVariant {
    pub state_mask: u16,
    pub env_mask: u16,
    pub min_width: u16,
    pub max_width: u16,
    pub theme_id: u16,
    pub is_container_width: bool,
    pub rank: u32,
    pub records: Vec<HostStyleRecord>,
}

#[derive(Debug, Clone)]
pub struct HostTable {
    pub table_id: u16,
    pub name: String,
    pub deps: u32,
    pub flags: u16,
    pub motion_duration_ms: u16,
    pub motion_bounce_q8: i16, // bounce * 256, or i16::MIN for non-spring
    pub base_records: Vec<HostStyleRecord>,
    pub variants: Vec<HostVariant>,
}

#[derive(Debug, Clone)]
pub struct HostBundle {
    pub themes: Vec<HostThemeEntry>,
    pub tables: Vec<HostTable>,
}

pub fn host_themes_from_config(config: &Config) -> Vec<HostThemeEntry> {
    let mut themes = vec![
        HostThemeEntry { theme_id: 0, scheme: 0, name: "light".to_string() },
        HostThemeEntry { theme_id: 1, scheme: 1, name: "dark".to_string() },
    ];
    for (idx, (name, def)) in config.themes.iter().enumerate() {
        let id = (idx + 2) as u16;
        let scheme = if def.scheme == "dark" { 1 } else { 0 };
        themes.push(HostThemeEntry { theme_id: id, scheme, name: name.clone() });
    }
    themes
}

/// Converts a slice of `NativeTableEntry` into a complete numbered `HostBundle` (table IDs 1..N).
pub fn build_host_bundle(entries: &[NativeTableEntry], config: &Config) -> HostBundle {
    let themes = host_themes_from_config(config);
    let theme_id_by_name: BTreeMap<&str, u16> = themes
        .iter()
        .map(|t| (t.name.as_str(), t.theme_id))
        .collect();

    let mut tables = Vec::with_capacity(entries.len());
    for (idx, entry) in entries.iter().enumerate() {
        let table_id = ((idx + 1).min(65_535)) as u16;
        let base_ltr = props_to_host_records(&entry.base_light, false, config);
        let base_rtl = props_to_host_records(&entry.base_light, true, config);
        let mut variants: Vec<HostVariant> = Vec::new();

        // If logical properties differ between LTR and RTL, add an automatic native RTL flip variant!
        if base_rtl != base_ltr {
            let rtl_delta = diff_records(&base_ltr, &base_rtl);
            if !rtl_delta.is_empty() {
                variants.push(HostVariant {
                    state_mask: 0,
                    env_mask: HOST_ENV_RTL,
                    min_width: 0,
                    max_width: 0,
                    theme_id: THEME_ANY,
                    is_container_width: false,
                    rank: 100_000, // RTL base flip rank
                    records: rtl_delta,
                });
            }
        }

        // If base depends on scheme/theme, add dark (themeId=1 / ENV_DARK) and named theme variants!
        if entry.scheme_dependent {
            let dark_recs = props_to_host_records(&entry.base_dark, false, config);
            let dark_delta = diff_records(&base_ltr, &dark_recs);
            if !dark_delta.is_empty() {
                variants.push(HostVariant {
                    state_mask: 0,
                    env_mask: HOST_ENV_DARK,
                    min_width: 0,
                    max_width: 0,
                    theme_id: THEME_ANY,
                    is_container_width: false,
                    rank: 120_000,
                    records: dark_delta,
                });
            }
            for (tname, tmap) in &entry.base_themes {
                if let Some(&tid) = theme_id_by_name.get(tname.as_str()) {
                    let trecs = props_to_host_records(tmap, false, config);
                    let delta = diff_records(&base_ltr, &trecs);
                    if !delta.is_empty() {
                        variants.push(HostVariant {
                            state_mask: 0,
                            env_mask: 0,
                            min_width: 0,
                            max_width: 0,
                            theme_id: tid,
                            is_container_width: false,
                            rank: 125_000,
                            records: delta,
                        });
                    }
                }
            }
        }

        // Convert every conditional rule into host variant(s).
        for rule in &entry.rules {
            let (state_mask, env_mask, min_w, max_w, is_cw) = parse_host_conditions(&rule.conditions, config);
            let rank = parse_rank_u32(&rule.order);
            let rule_ltr = props_to_host_records(&rule.light, false, config);
            if !rule_ltr.is_empty() {
                variants.push(HostVariant {
                    state_mask,
                    env_mask,
                    min_width: min_w,
                    max_width: max_w,
                    theme_id: THEME_ANY,
                    is_container_width: is_cw,
                    rank,
                    records: rule_ltr.clone(),
                });
            }
            let rule_rtl = props_to_host_records(&rule.light, true, config);
            if rule_rtl != rule_ltr {
                let rtl_delta = diff_records(&rule_ltr, &rule_rtl);
                if !rtl_delta.is_empty() {
                    variants.push(HostVariant {
                        state_mask,
                        env_mask: env_mask | HOST_ENV_RTL,
                        min_width: min_w,
                        max_width: max_w,
                        theme_id: THEME_ANY,
                        is_container_width: is_cw,
                        rank: rank.saturating_add(1),
                        records: rtl_delta,
                    });
                }
            }
            if rule.scheme_dependent {
                let dark_recs = props_to_host_records(&rule.dark, false, config);
                let delta = diff_records(&rule_ltr, &dark_recs);
                if !delta.is_empty() {
                    variants.push(HostVariant {
                        state_mask,
                        env_mask: env_mask | HOST_ENV_DARK,
                        min_width: min_w,
                        max_width: max_w,
                        theme_id: THEME_ANY,
                        is_container_width: is_cw,
                        rank: rank.saturating_add(2),
                        records: delta,
                    });
                }
                for (tname, tmap) in &rule.themes {
                    if let Some(&tid) = theme_id_by_name.get(tname.as_str()) {
                        let trecs = props_to_host_records(tmap, false, config);
                        let tdelta = diff_records(&rule_ltr, &trecs);
                        if !tdelta.is_empty() {
                            variants.push(HostVariant {
                                state_mask,
                                env_mask,
                                min_width: min_w,
                                max_width: max_w,
                                theme_id: tid,
                                is_container_width: is_cw,
                                rank: rank.saturating_add(3),
                                records: tdelta,
                            });
                        }
                    }
                }
            }
        }

        // Canonical ascending sort by `(rank, theme_id, state_mask, env_mask)`.
        variants.sort_by_key(|v| (v.rank, v.theme_id, v.state_mask, v.env_mask));

        let mut flags = 0u16;
        if entry.base_dyn.values().any(|v| matches!(v, NativeVal::ScaledMinH { .. })) {
            flags |= HOST_TABLE_FLAG_MIN_H_SCALES;
        }
        let (motion_duration_ms, motion_bounce_q8) = parse_host_motion(&entry.motion);
        if motion_duration_ms > 0 {
            flags |= HOST_TABLE_FLAG_HAS_MOTION;
        }

        tables.push(HostTable {
            table_id,
            name: entry.id.clone(),
            deps: entry.deps,
            flags,
            motion_duration_ms,
            motion_bounce_q8,
            base_records: base_ltr,
            variants,
        });
    }

    HostBundle { themes, tables }
}

fn parse_host_motion(motion: &BTreeMap<String, String>) -> (u16, i16) {
    if motion.is_empty() {
        return (0, i16::MIN);
    }
    let dur_ms = motion
        .get("duration")
        .and_then(|s| parse_ms(s))
        .unwrap_or(200)
        .min(60_000) as u16;
    let bounce_q8 = match motion.get("ease").map(String::as_str) {
        Some(e) if e.contains("linear(") || e == "spring" => 38, // ~0.15 subtle spring bounce
        _ => i16::MIN,
    };
    (dur_ms, bounce_q8)
}

fn parse_ms(s: &str) -> Option<u32> {
    let t = s.trim();
    if let Some(ms) = t.strip_suffix("ms") {
        ms.parse::<f64>().ok().map(|v| v.max(0.0).round() as u32)
    } else if let Some(sec) = t.strip_suffix('s') {
        sec.parse::<f64>().ok().map(|v| (v * 1000.0).max(0.0).round() as u32)
    } else {
        t.parse::<f64>().ok().map(|v| v.max(0.0).round() as u32)
    }
}

fn parse_rank_u32(order: &str) -> u32 {
    let first = order.split('.').next().unwrap_or("0");
    first.parse::<u32>().unwrap_or(0)
}

fn parse_host_conditions(conds: &[String], config: &Config) -> (u16, u16, u16, u16, bool) {
    let mut state = 0u16;
    let mut env = 0u16;
    let mut min_w = 0u16;
    let mut max_w = 0u16;
    let mut is_cw = false;

    for raw in conds {
        let c = raw.as_str();
        match c {
            "hover" => state |= HOST_STATE_HOVER,
            "press" => state |= HOST_STATE_PRESS,
            "focus" => state |= HOST_STATE_FOCUS,
            "disabled" => state |= HOST_STATE_DISABLED,
            "selected" => state |= HOST_STATE_SELECTED,
            "checked" => state |= HOST_STATE_CHECKED,
            "open" => state |= HOST_STATE_OPEN,
            "invalid" => state |= HOST_STATE_INVALID,
            "within" => state |= HOST_STATE_WITHIN,
            "groupHover" => state |= HOST_STATE_GROUP_HOVER,
            "peerHover" => state |= HOST_STATE_PEER_HOVER,
            "peerFocus" => state |= HOST_STATE_PEER_FOCUS,
            "peerChecked" => state |= HOST_STATE_PEER_CHECKED,
            "enter" => state |= HOST_STATE_ENTER,
            "light" => env |= HOST_ENV_LIGHT,
            "dark" => env |= HOST_ENV_DARK,
            "rtl" => env |= HOST_ENV_RTL,
            "portrait" => env |= HOST_ENV_PORTRAIT,
            "landscape" => env |= HOST_ENV_LANDSCAPE,
            "contrast" => env |= HOST_ENV_CONTRAST,
            "reduced" => env |= HOST_ENV_REDUCED,
            "touch" => env |= HOST_ENV_TOUCH,
            "ios" => env |= HOST_ENV_IOS,
            "android" => env |= HOST_ENV_ANDROID,
            "native" => {}
            other => {
                if other.starts_with("groupHover/") || other.starts_with("groupFocus/") {
                    state |= HOST_STATE_GROUP_HOVER;
                } else if other.starts_with("peerHover/") {
                    state |= HOST_STATE_PEER_HOVER;
                } else if other.starts_with("peerChecked/") {
                    state |= HOST_STATE_PEER_CHECKED;
                } else {
                    let (container, text) = match other.strip_prefix('@') {
                        Some(rest) => (true, rest),
                        None => (false, other),
                    };
                    if container {
                        is_cw = true;
                    }
                    if let Some(px) = config.screen(text) {
                        min_w = min_w.max((px as u16).max(1));
                    } else if let Some(d) = text.strip_prefix(">=") {
                        if let Ok(px) = d.parse::<u16>() {
                            min_w = min_w.max(px);
                        }
                    } else if let Some(d) = text.strip_prefix('<') {
                        if let Ok(px) = d.parse::<u16>() {
                            max_w = if max_w == 0 { px } else { max_w.min(px) };
                        }
                    }
                }
            }
        }
    }
    (state, env, min_w, max_w, is_cw)
}

fn diff_records(base: &[HostStyleRecord], next: &[HostStyleRecord]) -> Vec<HostStyleRecord> {
    let base_map: BTreeMap<u16, HostStyleRecord> = base.iter().map(|r| (r.prop_id, *r)).collect();
    next.iter()
        .copied()
        .filter(|r| base_map.get(&r.prop_id) != Some(r))
        .collect()
}

fn dim_record(prop: u16, val: &NativeVal) -> Option<HostStyleRecord> {
    match val {
        NativeVal::Num(n) => Some(HostStyleRecord::px(prop, *n as f32)),
        NativeVal::ScaledMinH { px_at_1 } | NativeVal::FontUnit { px_at_1 } => {
            Some(HostStyleRecord::px(prop, *px_at_1 as f32))
        }
        NativeVal::Fluid { min, .. } => Some(HostStyleRecord::px(prop, *min as f32)),
        NativeVal::Str(s) => {
            let t = s.trim();
            if t == "auto" || t == "none" {
                Some(HostStyleRecord::auto(prop))
            } else if let Some(p) = t.strip_suffix('%') {
                p.parse::<f32>().ok().map(|v| HostStyleRecord::percent(prop, v))
            } else {
                t.trim_end_matches("px").parse::<f32>().ok().map(|v| HostStyleRecord::px(prop, v))
            }
        }
        _ => None,
    }
}

fn props_to_host_records(
    props: &BTreeMap<String, NativeVal>,
    rtl: bool,
    config: &Config,
) -> Vec<HostStyleRecord> {
    let mut map: BTreeMap<u16, HostStyleRecord> = BTreeMap::new();
    let mut put = |r: Option<HostStyleRecord>| {
        if let Some(rec) = r {
            map.insert(rec.prop_id, rec);
        }
    };

    for (k, val) in props {
        match k.as_str() {
            "display" => {
                if let NativeVal::Str(s) = val {
                    let e = match s.as_str() {
                        "flex" => 0,
                        "block" => 1,
                        "none" => 2,
                        _ => continue,
                    };
                    put(Some(HostStyleRecord::enum_val(prop_id::DISPLAY, e)));
                }
            }
            "position" => {
                if let NativeVal::Str(s) = val {
                    let e = if s == "absolute" { 1 } else { 0 };
                    put(Some(HostStyleRecord::enum_val(prop_id::POSITION, e)));
                }
            }
            "flexDirection" => {
                if let NativeVal::Str(s) = val {
                    let e = match s.as_str() {
                        "row" => 0,
                        "row-reverse" => 1,
                        "column" => 2,
                        "column-reverse" => 3,
                        _ => continue,
                    };
                    put(Some(HostStyleRecord::enum_val(prop_id::FLEX_DIRECTION, e)));
                }
            }
            "flexWrap" => {
                if let NativeVal::Str(s) = val {
                    let e = match s.as_str() {
                        "nowrap" => 0,
                        "wrap" => 1,
                        "wrap-reverse" => 2,
                        _ => continue,
                    };
                    put(Some(HostStyleRecord::enum_val(prop_id::FLEX_WRAP, e)));
                }
            }
            "justifyContent" => {
                if let NativeVal::Str(s) = val {
                    let e = match s.as_str() {
                        "flex-start" | "start" => 0,
                        "flex-end" | "end" => 1,
                        "center" => 2,
                        "space-between" => 3,
                        "space-around" => 4,
                        "space-evenly" => 5,
                        _ => continue,
                    };
                    put(Some(HostStyleRecord::enum_val(prop_id::JUSTIFY_CONTENT, e)));
                }
            }
            "alignItems" => {
                if let NativeVal::Str(s) = val {
                    if let Some(e) = align_enum(s) {
                        put(Some(HostStyleRecord::enum_val(prop_id::ALIGN_ITEMS, e)));
                    }
                }
            }
            "alignSelf" => {
                if let NativeVal::Str(s) = val {
                    if let Some(e) = align_enum(s) {
                        put(Some(HostStyleRecord::enum_val(prop_id::ALIGN_SELF, e)));
                    }
                }
            }
            "alignContent" => {
                if let NativeVal::Str(s) = val {
                    let e = match s.as_str() {
                        "stretch" => 0,
                        "flex-start" => 1,
                        "flex-end" => 2,
                        "center" => 3,
                        "space-between" => 4,
                        "space-around" => 5,
                        "space-evenly" => 6,
                        _ => continue,
                    };
                    put(Some(HostStyleRecord::enum_val(prop_id::ALIGN_CONTENT, e)));
                }
            }
            "flexGrow" => {
                if let NativeVal::Num(n) = val {
                    put(Some(HostStyleRecord::float(prop_id::FLEX_GROW, *n as f32)));
                }
            }
            "flexShrink" => {
                if let NativeVal::Num(n) = val {
                    put(Some(HostStyleRecord::float(prop_id::FLEX_SHRINK, *n as f32)));
                }
            }
            "flexBasis" => put(dim_record(prop_id::FLEX_BASIS, val)),
            "width" => put(dim_record(prop_id::WIDTH, val)),
            "height" => put(dim_record(prop_id::HEIGHT, val)),
            "minWidth" => put(dim_record(prop_id::MIN_WIDTH, val)),
            "minHeight" => put(dim_record(prop_id::MIN_HEIGHT, val)),
            "maxWidth" => put(dim_record(prop_id::MAX_WIDTH, val)),
            "maxHeight" => put(dim_record(prop_id::MAX_HEIGHT, val)),
            "aspectRatio" => {
                if let NativeVal::Num(n) = val {
                    put(Some(HostStyleRecord::float(prop_id::ASPECT_RATIO, *n as f32)));
                }
            }
            "marginTop" => put(dim_record(prop_id::MARGIN_TOP, val)),
            "marginBottom" => put(dim_record(prop_id::MARGIN_BOTTOM, val)),
            "marginStart" => put(dim_record(if rtl { prop_id::MARGIN_RIGHT } else { prop_id::MARGIN_LEFT }, val)),
            "marginEnd" => put(dim_record(if rtl { prop_id::MARGIN_LEFT } else { prop_id::MARGIN_RIGHT }, val)),
            "paddingTop" => put(dim_record(prop_id::PADDING_TOP, val)),
            "paddingBottom" => put(dim_record(prop_id::PADDING_BOTTOM, val)),
            "paddingStart" => put(dim_record(if rtl { prop_id::PADDING_RIGHT } else { prop_id::PADDING_LEFT }, val)),
            "paddingEnd" => put(dim_record(if rtl { prop_id::PADDING_LEFT } else { prop_id::PADDING_RIGHT }, val)),
            "borderTopWidth" => put(dim_record(prop_id::BORDER_TOP_WIDTH, val)),
            "borderBottomWidth" => put(dim_record(prop_id::BORDER_BOTTOM_WIDTH, val)),
            "borderStartWidth" => put(dim_record(if rtl { prop_id::BORDER_RIGHT_WIDTH } else { prop_id::BORDER_LEFT_WIDTH }, val)),
            "borderEndWidth" => put(dim_record(if rtl { prop_id::BORDER_LEFT_WIDTH } else { prop_id::BORDER_RIGHT_WIDTH }, val)),
            "borderWidth" => {
                for pid in [prop_id::BORDER_TOP_WIDTH, prop_id::BORDER_RIGHT_WIDTH, prop_id::BORDER_BOTTOM_WIDTH, prop_id::BORDER_LEFT_WIDTH] {
                    put(dim_record(pid, val));
                }
            }
            "top" => put(dim_record(prop_id::TOP, val)),
            "right" => put(dim_record(prop_id::RIGHT, val)),
            "bottom" => put(dim_record(prop_id::BOTTOM, val)),
            "left" => put(dim_record(prop_id::LEFT, val)),
            "start" => put(dim_record(if rtl { prop_id::RIGHT } else { prop_id::LEFT }, val)),
            "end" => put(dim_record(if rtl { prop_id::LEFT } else { prop_id::RIGHT }, val)),
            "rowGap" => put(dim_record(prop_id::ROW_GAP, val)),
            "columnGap" => put(dim_record(prop_id::COLUMN_GAP, val)),
            "overflow" => {
                if let NativeVal::Str(s) = val {
                    let e = match s.as_str() {
                        "visible" => 0,
                        "hidden" => 1,
                        "scroll" => 2,
                        _ => continue,
                    };
                    put(Some(HostStyleRecord::enum_val(prop_id::OVERFLOW, e)));
                }
            }
            "boxSizing" => {
                if let NativeVal::Str(s) = val {
                    let e = if s == "content-box" { 1 } else { 0 };
                    put(Some(HostStyleRecord::enum_val(prop_id::BOX_SIZING, e)));
                }
            }
            "order" => {
                if let NativeVal::Num(n) = val {
                    put(Some(HostStyleRecord::int(prop_id::ORDER, n.round() as i32)));
                }
            }
            "zIndex" => {
                if let NativeVal::Num(n) = val {
                    put(Some(HostStyleRecord::int(prop_id::Z_INDEX, n.round() as i32)));
                }
            }
            "backgroundColor" => {
                if let NativeVal::Str(s) = val {
                    if let Ok(c) = parse_color(s, config, "light", None) {
                        put(Some(HostStyleRecord::color(prop_id::BACKGROUND_COLOR, c.to_rgba32())));
                    }
                }
            }
            "color" => {
                if let NativeVal::Str(s) = val {
                    if let Ok(c) = parse_color(s, config, "light", None) {
                        put(Some(HostStyleRecord::color(prop_id::COLOR, c.to_rgba32())));
                    }
                }
            }
            "borderColor" | "borderTopColor" | "borderBottomColor" | "borderStartColor" | "borderEndColor" => {
                if let NativeVal::Str(s) = val {
                    if let Ok(c) = parse_color(s, config, "light", None) {
                        put(Some(HostStyleRecord::color(prop_id::BORDER_COLOR, c.to_rgba32())));
                    }
                }
            }
            "borderRadius" => put(dim_record(prop_id::BORDER_RADIUS, val)),
            "borderTopStartRadius" => put(dim_record(if rtl { prop_id::BORDER_TOP_RIGHT_RADIUS } else { prop_id::BORDER_TOP_LEFT_RADIUS }, val)),
            "borderTopEndRadius" => put(dim_record(if rtl { prop_id::BORDER_TOP_LEFT_RADIUS } else { prop_id::BORDER_TOP_RIGHT_RADIUS }, val)),
            "borderBottomEndRadius" => put(dim_record(if rtl { prop_id::BORDER_BOTTOM_LEFT_RADIUS } else { prop_id::BORDER_BOTTOM_RIGHT_RADIUS }, val)),
            "borderBottomStartRadius" => put(dim_record(if rtl { prop_id::BORDER_BOTTOM_RIGHT_RADIUS } else { prop_id::BORDER_BOTTOM_LEFT_RADIUS }, val)),
            "opacity" => {
                if let NativeVal::Num(n) = val {
                    put(Some(HostStyleRecord::float(prop_id::OPACITY, *n as f32)));
                }
            }
            "fontSize" => put(dim_record(prop_id::FONT_SIZE, val)),
            "fontWeight" => {
                if let NativeVal::Str(s) = val {
                    if let Ok(w) = s.parse::<i32>() {
                        put(Some(HostStyleRecord::int(prop_id::FONT_WEIGHT, w)));
                    }
                }
            }
            "fontStyle" => {
                if let NativeVal::Str(s) = val {
                    let e = if s == "italic" { 1 } else { 0 };
                    put(Some(HostStyleRecord::enum_val(prop_id::FONT_STYLE, e)));
                }
            }
            "fontFamily" => {
                if let NativeVal::Str(s) = val {
                    let lower = s.to_ascii_lowercase();
                    let e = if lower.contains("mono") || lower.contains("menlo") { 1 } else if lower.contains("serif") { 2 } else { 0 };
                    put(Some(HostStyleRecord::enum_val(prop_id::FONT_FAMILY, e)));
                }
            }
            "lineHeight" => put(dim_record(prop_id::LINE_HEIGHT, val)),
            "letterSpacing" => put(dim_record(prop_id::LETTER_SPACING, val)),
            "textAlign" => {
                let e = match val {
                    NativeVal::LogicalTextAlign { is_end } => {
                        let right = if rtl { !*is_end } else { *is_end };
                        if right { 2 } else { 3 }
                    }
                    NativeVal::Str(s) => match s.as_str() {
                        "center" => 1,
                        "right" => 2,
                        "left" => 3,
                        _ => 0,
                    },
                    _ => 0,
                };
                put(Some(HostStyleRecord::enum_val(prop_id::TEXT_ALIGN, e)));
            }
            "textDecorationLine" => {
                if let NativeVal::Str(s) = val {
                    let e = match s.as_str() {
                        "underline" => 1,
                        "line-through" => 2,
                        "underline line-through" => 3,
                        _ => 0,
                    };
                    put(Some(HostStyleRecord::enum_val(prop_id::TEXT_DECORATION, e)));
                }
            }
            "boxShadow" => {
                if let NativeVal::BoxShadow(layers) = val {
                    // Use the primary (non-inset, or last) shadow layer for Welt v1 shadow records.
                    if let Some(layer) = layers.iter().rev().find(|l| !l.inset).or_else(|| layers.last()) {
                        if let Ok(c) = parse_color(&layer.color, config, "light", None) {
                            put(Some(HostStyleRecord::color(prop_id::SHADOW_COLOR, c.to_rgba32())));
                            put(Some(HostStyleRecord::float(prop_id::SHADOW_OPACITY, c.a as f32)));
                            put(Some(HostStyleRecord::float(prop_id::SHADOW_RADIUS, layer.blur_radius as f32)));
                            put(Some(HostStyleRecord::float(prop_id::SHADOW_OFFSET_X, layer.offset_x as f32)));
                            put(Some(HostStyleRecord::float(prop_id::SHADOW_OFFSET_Y, layer.offset_y as f32)));
                        }
                    }
                }
            }
            "transform" => {
                if let NativeVal::Transform(items) = val {
                    for (tname, targ) in items {
                        match (tname.as_str(), targ) {
                            ("scale", TransformArg::Num(n)) => {
                                put(Some(HostStyleRecord::float(prop_id::SCALE_X, *n as f32)));
                                put(Some(HostStyleRecord::float(prop_id::SCALE_Y, *n as f32)));
                            }
                            ("scaleX", TransformArg::Num(n)) => put(Some(HostStyleRecord::float(prop_id::SCALE_X, *n as f32))),
                            ("scaleY", TransformArg::Num(n)) => put(Some(HostStyleRecord::float(prop_id::SCALE_Y, *n as f32))),
                            ("translateX", TransformArg::Num(n)) => put(Some(HostStyleRecord::float(prop_id::TRANSLATE_X, *n as f32))),
                            ("translateY", TransformArg::Num(n)) => put(Some(HostStyleRecord::float(prop_id::TRANSLATE_Y, *n as f32))),
                            ("rotate" | "rotateZ", TransformArg::Str(ang)) => {
                                let deg = if let Some(d) = ang.strip_suffix("deg") {
                                    d.parse::<f32>().ok()
                                } else if let Some(r) = ang.strip_suffix("rad") {
                                    r.parse::<f32>().ok().map(|v| v.to_degrees())
                                } else {
                                    None
                                };
                                if let Some(d) = deg {
                                    put(Some(HostStyleRecord::float(prop_id::ROTATE_DEG, d)));
                                }
                            }
                            _ => {}
                        }
                    }
                }
            }
            _ => {}
        }
    }

    map.into_values().collect()
}

fn align_enum(s: &str) -> Option<u32> {
    match s {
        "auto" => Some(0),
        "stretch" => Some(1),
        "flex-start" | "start" => Some(2),
        "flex-end" | "end" => Some(3),
        "center" => Some(4),
        "baseline" => Some(5),
        _ => None,
    }
}

/// Encodes a `HostBundle` into the deterministic `CWHT` v1 binary format (see `docs/host-tables.md`).
pub fn encode_host_bundle(bundle: &HostBundle) -> Vec<u8> {
    let mut out = Vec::with_capacity(256 + bundle.tables.len() * 64);
    // Reserve 24-byte header
    out.extend_from_slice(&CWHT_MAGIC.to_le_bytes());
    out.extend_from_slice(&CWHT_VERSION.to_le_bytes());
    out.extend_from_slice(&0u32.to_le_bytes()); // flags
    out.extend_from_slice(&(bundle.themes.len() as u32).to_le_bytes());
    out.extend_from_slice(&(bundle.tables.len() as u32).to_le_bytes());
    out.extend_from_slice(&0u32.to_le_bytes()); // totalBytes patched at end

    // Theme Directory (4-byte aligned entries)
    for t in &bundle.themes {
        let name_bytes = t.name.as_bytes();
        let name_len = name_bytes.len().min(255) as u8;
        out.extend_from_slice(&t.theme_id.to_le_bytes());
        out.push(t.scheme);
        out.push(name_len);
        out.extend_from_slice(&name_bytes[..name_len as usize]);
        while out.len() % 4 != 0 {
            out.push(0);
        }
    }

    // Table Entries
    for tbl in &bundle.tables {
        out.extend_from_slice(&tbl.table_id.to_le_bytes());
        out.extend_from_slice(&(tbl.variants.len().min(65_535) as u16).to_le_bytes());
        out.extend_from_slice(&(tbl.base_records.len().min(65_535) as u16).to_le_bytes());
        out.extend_from_slice(&tbl.flags.to_le_bytes());
        out.extend_from_slice(&tbl.deps.to_le_bytes());
        out.extend_from_slice(&tbl.motion_duration_ms.to_le_bytes());
        out.extend_from_slice(&tbl.motion_bounce_q8.to_le_bytes());

        for r in &tbl.base_records {
            r.write_bytes(&mut out);
        }
        for v in &tbl.variants {
            out.extend_from_slice(&v.state_mask.to_le_bytes());
            out.extend_from_slice(&v.env_mask.to_le_bytes());
            out.extend_from_slice(&v.min_width.to_le_bytes());
            out.extend_from_slice(&v.max_width.to_le_bytes());
            out.extend_from_slice(&v.theme_id.to_le_bytes());
            out.extend_from_slice(&(u16::from(v.is_container_width)).to_le_bytes());
            out.extend_from_slice(&v.rank.to_le_bytes());
            out.extend_from_slice(&(v.records.len().min(65_535) as u16).to_le_bytes());
            out.extend_from_slice(&0u16.to_le_bytes());
            for r in &v.records {
                r.write_bytes(&mut out);
            }
        }
    }

    let total = out.len() as u32;
    out[20..24].copy_from_slice(&total.to_le_bytes());
    out
}

/// Serializes `HostBundle` as JSON (manifest + base64 binary `cwht`) for ABI and JS embedding.
pub fn write_host_bundle_json(out: &mut String, bundle: &HostBundle) {
    let bytes = encode_host_bundle(bundle);
    let b64 = encode_base64(&bytes);
    out.push_str("{\"format\":\"CWHT\",\"version\":1,\"byteLength\":");
    out.push_str(&bytes.len().to_string());
    out.push_str(",\"binaryBase64\":");
    write_str(out, &b64);
    out.push_str(",\"themes\":[");
    for (i, t) in bundle.themes.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str(&format!("{{\"id\":{},\"scheme\":{},\"name\":", t.theme_id, t.scheme));
        write_str(out, &t.name);
        out.push('}');
    }
    out.push_str("],\"tables\":[");
    for (i, tbl) in bundle.tables.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str(&format!(
            "{{\"tableId\":{},\"name\":",
            tbl.table_id
        ));
        write_str(out, &tbl.name);
        out.push_str(&format!(
            ",\"deps\":{},\"flags\":{},\"baseRecordCount\":{},\"variantCount\":{}}}",
            tbl.deps,
            tbl.flags,
            tbl.base_records.len(),
            tbl.variants.len()
        ));
    }
    out.push_str("]}");
}

fn encode_base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    let mut i = 0;
    while i < input.len() {
        let b0 = input[i] as u32;
        let b1 = if i + 1 < input.len() { input[i + 1] as u32 } else { 0 };
        let b2 = if i + 2 < input.len() { input[i + 2] as u32 } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        if i + 1 < input.len() {
            out.push(TABLE[((n >> 6) & 63) as usize] as char);
        } else {
            out.push('=');
        }
        if i + 2 < input.len() {
            out.push(TABLE[(n & 63) as usize] as char);
        } else {
            out.push('=');
        }
        i += 3;
    }
    out
}

/// Ensures `NativeAtom` is referenced cleanly if needed by callers.
pub fn _touch_native_atom(_a: &NativeAtom) {}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::compile::{compile, CompileOptions};
    use crate::config::Config;
    use crate::evaluate::ExternalConstants;

    #[test]
    fn host_backend_emits_numbered_style_id_and_valid_cwht_binary() {
        let cfg = Config::default_config();
        let srcs = vec!["cordwain".to_string()];
        let exts = ExternalConstants::new();
        let src = r#"import { style } from "cordwain";
export function Btn() {
  return <View {...style({ ps: 12, pe: 8, bg: { default: "raised", press: "accent" }, minH: 44 })} />;
}"#;
        let mut opts = CompileOptions::simple(&cfg, &srcs, &exts);
        opts.target = "host";
        opts.emit_code = true;
        let res = compile(src, "Btn.tsx", &opts);
        assert!(res.diagnostics.is_empty(), "{:?}", res.diagnostics);
        let code = res.code.expect("code");
        assert!(code.contains("styleId={1}"), "got {code}");
        assert!(!code.contains("__cwSub"), "host styles must not subscribe in JS: {code}");
        let bundle = res.host_bundle.expect("host bundle");
        assert_eq!(bundle.tables.len(), 1);
        let tbl = &bundle.tables[0];
        assert_eq!(tbl.table_id, 1);
        assert!((tbl.flags & HOST_TABLE_FLAG_MIN_H_SCALES) != 0);
        // Should have RTL flip variant + dark variant + press variant!
        assert!(tbl.variants.iter().any(|v| (v.env_mask & HOST_ENV_RTL) != 0));
        assert!(tbl.variants.iter().any(|v| (v.env_mask & HOST_ENV_DARK) != 0));
        assert!(tbl.variants.iter().any(|v| (v.state_mask & HOST_STATE_PRESS) != 0));

        let bytes = encode_host_bundle(&bundle);
        assert_eq!(u32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]), CWHT_MAGIC);
        assert_eq!(u32::from_le_bytes([bytes[4], bytes[5], bytes[6], bytes[7]]), CWHT_VERSION);
        assert_eq!(u32::from_le_bytes([bytes[20], bytes[21], bytes[22], bytes[23]]) as usize, bytes.len());
    }
}
