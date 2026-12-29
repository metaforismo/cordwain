//! Cordwain theme and token configuration, matching packages/cordwain/src/style/config.ts.

use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use crate::json::Json;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TokenValue {
    Single(String),
    Pair(String, String),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TextStyle {
    pub size: String,
    pub line: String,
    pub weight: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct Overrides {
    pub scales: BTreeMap<ScaleName, BTreeMap<String, String>>,
    pub text: BTreeMap<String, (Option<String>, Option<String>, Option<String>)>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ThemeDef {
    pub scheme: String, // "light" | "dark"
    pub overrides: Overrides,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MediaDef {
    pub query: String,
    pub overrides: Overrides,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum ScaleName {
    Color,
    Space,
    Radius,
    Control,
    Width,
    Font,
    Shadow,
    Dur,
    Ease,
    Z,
}

pub const ALL_SCALES: [ScaleName; 10] = [
    ScaleName::Color,
    ScaleName::Space,
    ScaleName::Radius,
    ScaleName::Control,
    ScaleName::Width,
    ScaleName::Font,
    ScaleName::Shadow,
    ScaleName::Dur,
    ScaleName::Ease,
    ScaleName::Z,
];

impl ScaleName {
    pub fn as_str(self) -> &'static str {
        match self {
            ScaleName::Color => "color",
            ScaleName::Space => "space",
            ScaleName::Radius => "radius",
            ScaleName::Control => "control",
            ScaleName::Width => "width",
            ScaleName::Font => "font",
            ScaleName::Shadow => "shadow",
            ScaleName::Dur => "dur",
            ScaleName::Ease => "ease",
            ScaleName::Z => "z",
        }
    }

    pub fn path(self) -> &'static str {
        match self {
            ScaleName::Color => "",
            ScaleName::Space => "space-",
            ScaleName::Radius => "radius-",
            ScaleName::Control => "control-",
            ScaleName::Width => "width-",
            ScaleName::Font => "font-",
            ScaleName::Shadow => "shadow-",
            ScaleName::Dur => "dur-",
            ScaleName::Ease => "ease-",
            ScaleName::Z => "z-",
        }
    }
}

/// Preserves insertion order for width (first width token is default border width) and keyframes/themes/media.
#[derive(Debug, Clone)]
pub struct Config {
    pub prefix: String,
    pub scales: BTreeMap<ScaleName, Vec<(String, TokenValue)>>,
    pub text: Vec<(String, TextStyle)>,
    pub keyframes: Vec<(String, String)>,
    pub screens: Vec<(String, u32)>,
    pub themes: Vec<(String, ThemeDef)>,
    pub media: Vec<MediaDef>,
    /// Cached set of every CSS variable name without `--` and prefix.
    var_names: BTreeSet<String>,
    scale_sets: [HashSet<String>; 10],
    text_set: HashSet<String>,
    keyframe_set: HashSet<String>,
    screen_map: HashMap<String, u32>,
}

impl Config {
    pub fn rebuild_cache(&mut self) {
        self.var_names.clear();
        for s in &mut self.scale_sets {
            s.clear();
        }
        self.text_set.clear();
        self.keyframe_set.clear();
        self.screen_map.clear();
        for (&scale, entries) in &self.scales {
            let p = scale.path();
            let set = &mut self.scale_sets[scale as usize];
            for (name, _) in entries {
                set.insert(name.clone());
                self.var_names.insert(format!("{p}{name}"));
            }
        }
        for (name, _) in &self.text {
            self.text_set.insert(name.clone());
            for part in ["size", "line", "weight"] {
                self.var_names.insert(format!("text-{name}-{part}"));
            }
        }
        for (name, _) in &self.keyframes {
            self.keyframe_set.insert(name.clone());
        }
        for (name, px) in &self.screens {
            self.screen_map.insert(name.clone(), *px);
        }
    }

    pub fn has_token(&self, scale: ScaleName, name: &str) -> bool {
        self.scale_sets[scale as usize].contains(name)
    }

    pub fn token_keys(&self, scale: ScaleName) -> Vec<&str> {
        self.scales
            .get(&scale)
            .map(|list| list.iter().map(|(k, _)| k.as_str()).collect())
            .unwrap_or_default()
    }

    pub fn first_width_token(&self) -> Option<&str> {
        self.scales
            .get(&ScaleName::Width)
            .and_then(|list| list.first())
            .map(|(k, _)| k.as_str())
    }

    pub fn has_text(&self, name: &str) -> bool {
        self.text_set.contains(name)
    }

    pub fn text_keys(&self) -> Vec<&str> {
        self.text.iter().map(|(k, _)| k.as_str()).collect()
    }

    pub fn has_keyframe(&self, name: &str) -> bool {
        self.keyframe_set.contains(name)
    }

    pub fn keyframe_body(&self, name: &str) -> Option<&str> {
        self.keyframes
            .iter()
            .find(|(k, _)| k == name)
            .map(|(_, v)| v.as_str())
    }

    pub fn keyframe_keys(&self) -> Vec<&str> {
        self.keyframes.iter().map(|(k, _)| k.as_str()).collect()
    }

    pub fn screen(&self, name: &str) -> Option<u32> {
        self.screen_map.get(name).copied()
    }

    pub fn screen_keys(&self) -> Vec<&str> {
        self.screens.iter().map(|(k, _)| k.as_str()).collect()
    }

    pub fn has_variable(&self, name: &str) -> bool {
        self.var_names.contains(name)
    }

    pub fn variable_names(&self) -> impl Iterator<Item = &str> {
        self.var_names.iter().map(String::as_str)
    }

    pub fn default_config() -> Self {
        let pair = |k: &str, l: &str, d: &str| (k.to_string(), TokenValue::Pair(l.to_string(), d.to_string()));
        let single = |k: &str, v: &str| (k.to_string(), TokenValue::Single(v.to_string()));
        let mut scales = BTreeMap::new();
        scales.insert(
            ScaleName::Color,
            vec![
                pair("well", "#DFE4E4", "#070B0B"),
                pair("base", "#EDF1F1", "#0E1414"),
                pair("raised", "#F9FAFA", "#161D1D"),
                pair("overlay", "#FFFFFF", "#1F2727"),
                pair("control", "#E6EBEA", "#283131"),
                pair("control-hover", "#DBE1E0", "#323C3C"),
                pair("selected", "#C5E6E0", "#183A35"),
                pair("ink", "#151E1D", "#ECF1F1"),
                pair("ink-secondary", "#495453", "#AAB5B5"),
                pair("ink-tertiary", "#5A6666", "#939E9E"),
                pair("line", "rgb(21 30 29 / .14)", "rgb(236 241 241 / .12)"),
                pair("line-strong", "rgb(21 30 29 / .26)", "rgb(236 241 241 / .22)"),
                pair("line-control", "#717D7D", "#778383"),
                pair("accent", "#026E65", "#55C5B4"),
                pair("accent-hover", "#005B54", "#69D7C6"),
                pair("on-accent", "#F9FDFC", "#031A19"),
                pair("focus", "#026E65", "#55C5B4"),
                pair("success", "#2E7028", "#7ACE72"),
                pair("warning", "#8B5B0C", "#F1BA4B"),
                pair("danger", "#B82927", "#F46F68"),
                pair("danger-hover", "#9E1F1E", "#FF8A83"),
                pair("on-danger", "#FFFBFA", "#250706"),
                pair("info", "#27639C", "#80B7E7"),
                pair("scrim", "rgb(21 30 29 / .36)", "rgb(0 0 0 / .56)"),
            ],
        );
        scales.insert(
            ScaleName::Space,
            vec![
                single("xs", "4px"),
                single("sm", "8px"),
                single("md", "12px"),
                single("lg", "16px"),
                single("xl", "24px"),
                single("2xl", "32px"),
            ],
        );
        scales.insert(
            ScaleName::Radius,
            vec![
                single("xs", "3px"),
                single("sm", "6px"),
                single("md", "10px"),
                single("lg", "16px"),
                single("full", "999px"),
            ],
        );
        scales.insert(
            ScaleName::Control,
            vec![
                single("sm", "24px"),
                single("md", "28px"),
                single("lg", "36px"),
                single("hit", "24px"),
            ],
        );
        scales.insert(ScaleName::Width, vec![single("hairline", "1px")]);
        scales.insert(
            ScaleName::Font,
            vec![
                single("ui", "system-ui, sans-serif"),
                single("code", "\"JetBrains Mono\", ui-monospace, Menlo, Consolas, monospace"),
            ],
        );
        scales.insert(
            ScaleName::Shadow,
            vec![
                pair(
                    "thumb",
                    "0 1px 1px rgb(0 0 0 / .08), 0 1px 3px rgb(21 30 29 / .16)",
                    "0 1px 2px rgb(0 0 0 / .5)",
                ),
                pair(
                    "float",
                    "0 1px 2px rgb(21 30 29 / .10), 0 8px 20px -6px rgb(21 30 29 / .20)",
                    "0 0 0 1px rgb(0 0 0 / .5), 0 10px 24px -6px rgb(0 0 0 / .6)",
                ),
                pair(
                    "dialog",
                    "0 2px 4px rgb(21 30 29 / .10), 0 24px 56px -12px rgb(21 30 29 / .32)",
                    "0 0 0 1px rgb(0 0 0 / .5), 0 28px 64px -12px rgb(0 0 0 / .75)",
                ),
            ],
        );
        scales.insert(
            ScaleName::Dur,
            vec![
                single("press", "80ms"),
                single("fast", "140ms"),
                single("base", "200ms"),
                single("slow", "280ms"),
                single("spring", "420ms"),
            ],
        );
        scales.insert(
            ScaleName::Ease,
            vec![
                single("out", "cubic-bezier(.2, .8, .2, 1)"),
                single("move", "cubic-bezier(.6, 0, .2, 1)"),
                single("spring", "linear(0, .32 14%, .79 32%, 1.02 48%, 1.035 57%, 1.01 74%, 1)"),
            ],
        );
        scales.insert(
            ScaleName::Z,
            vec![
                single("pane", "10"),
                single("dock", "20"),
                single("pin", "30"),
                single("popover", "40"),
                single("dialog", "50"),
                single("toast", "60"),
            ],
        );

        let ts = |k: &str, size: &str, line: &str, weight: &str| {
            (
                k.to_string(),
                TextStyle {
                    size: size.to_string(),
                    line: line.to_string(),
                    weight: weight.to_string(),
                },
            )
        };
        let text = vec![
            ts("caption", "12px", "16px", "450"),
            ts("body", "13px", "20px", "450"),
            ts("strong", "13px", "20px", "600"),
            ts("reading", "16px", "26px", "400"),
            ts("title", "20px", "26px", "600"),
            ts("headline", "32px", "36px", "600"),
            ts("input", "13px", "20px", "450"),
        ];
        let keyframes = vec![
            ("spin".to_string(), "to{rotate:1turn}".to_string()),
            ("pulse".to_string(), "50%{opacity:.45}".to_string()),
        ];
        let screens = vec![
            ("sm".to_string(), 640),
            ("md".to_string(), 768),
            ("lg".to_string(), 1024),
            ("xl".to_string(), 1280),
        ];

        let mut coarse = Overrides::default();
        coarse.scales.insert(
            ScaleName::Control,
            [("sm", "36px"), ("md", "44px"), ("lg", "48px"), ("hit", "44px")]
                .into_iter()
                .map(|(k, v)| (k.to_string(), v.to_string()))
                .collect(),
        );
        coarse.text.insert("body".to_string(), (Some("15px".to_string()), Some("22px".to_string()), None));
        coarse.text.insert("strong".to_string(), (Some("15px".to_string()), Some("22px".to_string()), None));
        coarse.text.insert("input".to_string(), (Some("16px".to_string()), Some("22px".to_string()), None));

        let mut retina = Overrides::default();
        retina.scales.insert(
            ScaleName::Width,
            [("hairline".to_string(), ".5px".to_string())].into_iter().collect(),
        );

        let mut reduced = Overrides::default();
        reduced.scales.insert(
            ScaleName::Dur,
            [("press", "0ms"), ("fast", "0ms"), ("base", "0ms"), ("slow", "0ms"), ("spring", "0ms")]
                .into_iter()
                .map(|(k, v)| (k.to_string(), v.to_string()))
                .collect(),
        );

        let media = vec![
            MediaDef { query: "(pointer: coarse)".to_string(), overrides: coarse },
            MediaDef { query: "(min-resolution: 2dppx)".to_string(), overrides: retina },
            MediaDef { query: "(prefers-reduced-motion: reduce)".to_string(), overrides: reduced },
        ];

        let mut cfg = Self {
            prefix: "ui".to_string(),
            scales,
            text,
            keyframes,
            screens,
            themes: Vec::new(),
            media,
            var_names: BTreeSet::new(),
            scale_sets: std::array::from_fn(|_| HashSet::new()),
            text_set: HashSet::new(),
            keyframe_set: HashSet::new(),
            screen_map: HashMap::new(),
        };
        cfg.rebuild_cache();
        cfg
    }

    pub fn from_json(val: &Json) -> Result<Self, String> {
        let mut cfg = Self::default_config();
        let Some(obj) = val.as_obj() else {
            return Err("config must be an object".to_string());
        };
        if let Some(prefix) = obj.get("prefix").and_then(Json::as_str) {
            cfg.prefix = prefix.to_string();
        }
        for scale in ALL_SCALES {
            if let Some(scale_obj) = obj.get(scale.as_str()).and_then(Json::as_obj) {
                let mut entries = Vec::with_capacity(scale_obj.len());
                for (k, v) in scale_obj {
                    if let Some(s) = v.as_str() {
                        entries.push((k.clone(), TokenValue::Single(s.to_string())));
                    } else if let Some(arr) = v.as_arr() {
                        if arr.len() == 2 {
                            if let (Some(l), Some(d)) = (arr[0].as_str(), arr[1].as_str()) {
                                entries.push((k.clone(), TokenValue::Pair(l.to_string(), d.to_string())));
                            }
                        }
                    }
                }
                cfg.scales.insert(scale, entries);
            }
        }
        if let Some(text_obj) = obj.get("text").and_then(Json::as_obj) {
            let mut entries = Vec::with_capacity(text_obj.len());
            for (k, v) in text_obj {
                if let Some(t) = v.as_obj() {
                    let size = t.get("size").and_then(Json::as_str).unwrap_or("13px").to_string();
                    let line = t.get("line").and_then(Json::as_str).unwrap_or("20px").to_string();
                    let weight = match t.get("weight") {
                        Some(Json::Num(n)) => format!("{}", *n as i64),
                        Some(Json::Str(s)) => s.clone(),
                        _ => "400".to_string(),
                    };
                    entries.push((k.clone(), TextStyle { size, line, weight }));
                }
            }
            cfg.text = entries;
        }
        if let Some(kf_obj) = obj.get("keyframes").and_then(Json::as_obj) {
            cfg.keyframes = kf_obj
                .iter()
                .filter_map(|(k, v)| v.as_str().map(|s| (k.clone(), s.to_string())))
                .collect();
        }
        if let Some(scr_obj) = obj.get("screens").and_then(Json::as_obj) {
            cfg.screens = scr_obj
                .iter()
                .filter_map(|(k, v)| v.as_f64().map(|n| (k.clone(), n.max(0.0) as u32)))
                .collect();
        }
        if let Some(themes_obj) = obj.get("themes").and_then(Json::as_obj) {
            cfg.themes.clear();
            for (name, v) in themes_obj {
                if let Some(tobj) = v.as_obj() {
                    let scheme = tobj
                        .get("scheme")
                        .and_then(Json::as_str)
                        .unwrap_or("light")
                        .to_string();
                    cfg.themes.push((name.clone(), ThemeDef { scheme, overrides: parse_overrides(tobj) }));
                }
            }
        }
        if let Some(media_arr) = obj.get("media").and_then(Json::as_arr) {
            cfg.media.clear();
            for item in media_arr {
                if let Some(mobj) = item.as_obj() {
                    if let Some(query) = mobj.get("query").and_then(Json::as_str) {
                        cfg.media.push(MediaDef {
                            query: query.to_string(),
                            overrides: parse_overrides(mobj),
                        });
                    }
                }
            }
        }
        cfg.rebuild_cache();
        Ok(cfg)
    }

    pub fn theme_css(&self) -> String {
        let mut fixed = String::new();
        let mut light = format!("color-scheme:light;--{}-scheme:light;", self.prefix);
        let mut dark = format!("color-scheme:dark;--{}-scheme:dark;", self.prefix);
        for scale in ALL_SCALES {
            let path = scale.path();
            if let Some(entries) = self.scales.get(&scale) {
                for (name, val) in entries {
                    match val {
                        TokenValue::Single(v) => fixed.push_str(&format!("--{}-{path}{name}:{v};", self.prefix)),
                        TokenValue::Pair(l, d) => {
                            light.push_str(&format!("--{}-{path}{name}:{l};", self.prefix));
                            dark.push_str(&format!("--{}-{path}{name}:{d};", self.prefix));
                        }
                    }
                }
            }
        }
        for (name, t) in &self.text {
            fixed.push_str(&format!(
                "--{}-text-{name}-size:{};--{}-text-{name}-line:{};--{}-text-{name}-weight:{};",
                self.prefix, t.size, self.prefix, t.line, self.prefix, t.weight
            ));
        }

        let selector = |kind: &str| -> String {
            let mut sel = vec![format!("[data-theme=\"{kind}\"]")];
            for (name, t) in &self.themes {
                if t.scheme == kind {
                    sel.push(format!("[data-theme=\"{name}\"]"));
                }
            }
            sel.join(",")
        };

        let mut css = format!(
            "*,::before,::after{{box-sizing:border-box}}\n:root{{{fixed}}}\n:root,{}{{{light}}}\n{}{{{dark}}}\n@media (prefers-color-scheme:dark){{:root:not([data-theme]){{{dark}}}}}\n",
            selector("light"),
            selector("dark"),
        );
        for (name, theme) in &self.themes {
            let decls = format_overrides(&self.prefix, &theme.overrides);
            css.push_str(&format!("[data-theme=\"{name}\"]{{{decls}}}\n"));
        }
        for media in &self.media {
            let decls = format_overrides(&self.prefix, &media.overrides);
            css.push_str(&format!("@media {}{{:root{{{decls}}}}}\n", media.query));
        }
        css
    }
}

fn parse_overrides(obj: &BTreeMap<String, Json>) -> Overrides {
    let mut ov = Overrides::default();
    for scale in ALL_SCALES {
        if let Some(sobj) = obj.get(scale.as_str()).and_then(Json::as_obj) {
            let mut map = BTreeMap::new();
            for (k, v) in sobj {
                if let Some(s) = v.as_str() {
                    map.insert(k.clone(), s.to_string());
                }
            }
            if !map.is_empty() {
                ov.scales.insert(scale, map);
            }
        }
    }
    if let Some(tobj) = obj.get("text").and_then(Json::as_obj) {
        for (k, v) in tobj {
            if let Some(t) = v.as_obj() {
                let size = t.get("size").and_then(Json::as_str).map(String::from);
                let line = t.get("line").and_then(Json::as_str).map(String::from);
                let weight = match t.get("weight") {
                    Some(Json::Num(n)) => Some(format!("{}", *n as i64)),
                    Some(Json::Str(s)) => Some(s.clone()),
                    _ => None,
                };
                ov.text.insert(k.clone(), (size, line, weight));
            }
        }
    }
    ov
}

fn format_overrides(prefix: &str, ov: &Overrides) -> String {
    let mut out = String::new();
    for scale in ALL_SCALES {
        if let Some(map) = ov.scales.get(&scale) {
            let path = scale.path();
            for (name, val) in map {
                out.push_str(&format!("--{prefix}-{path}{name}:{val};"));
            }
        }
    }
    for (name, (size, line, weight)) in &ov.text {
        if let Some(v) = size {
            out.push_str(&format!("--{prefix}-text-{name}-size:{v};"));
        }
        if let Some(v) = line {
            out.push_str(&format!("--{prefix}-text-{name}-line:{v};"));
        }
        if let Some(v) = weight {
            out.push_str(&format!("--{prefix}-text-{name}-weight:{v};"));
        }
    }
    out
}
