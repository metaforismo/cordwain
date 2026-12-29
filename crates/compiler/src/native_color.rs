//! Clean-room CSS color parser, OKLCH/sRGB mixer, alpha blender, and token resolver
//! for React Native and phone host back ends. No panics on untrusted input.

use crate::config::{Config, ScaleName, TokenValue};

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Rgba {
    pub r: f64, // 0..255
    pub g: f64, // 0..255
    pub b: f64, // 0..255
    pub a: f64, // 0..1
}

impl Rgba {
    pub fn new(r: f64, g: f64, b: f64, a: f64) -> Self {
        Self {
            r: r.clamp(0.0, 255.0),
            g: g.clamp(0.0, 255.0),
            b: b.clamp(0.0, 255.0),
            a: a.clamp(0.0, 1.0),
        }
    }

    pub fn with_alpha(self, alpha: f64) -> Self {
        Self::new(self.r, self.g, self.b, (self.a * alpha).clamp(0.0, 1.0))
    }

    /// Formats as `#rrggbb` when opaque, otherwise `rgba(r, g, b, a)`.
    pub fn to_rn_string(self) -> String {
        let r = self.r.round().clamp(0.0, 255.0) as u8;
        let g = self.g.round().clamp(0.0, 255.0) as u8;
        let b = self.b.round().clamp(0.0, 255.0) as u8;
        let a_round = (self.a * 10_000.0).round() / 10_000.0;
        if a_round >= 0.9999 {
            format!("#{r:02x}{g:02x}{b:02x}")
        } else if a_round <= 0.0001 {
            format!("rgba({r}, {g}, {b}, 0)")
        } else {
            let s = format!("{a_round:.4}");
            let a_txt = s.trim_end_matches('0').trim_end_matches('.');
            format!("rgba({r}, {g}, {b}, {a_txt})")
        }
    }

    /// Packs `(r << 24) | (g << 16) | (b << 8) | a` matching Welt Protocol v1 `ColorRgba32`.
    pub fn to_rgba32(self) -> u32 {
        let r = self.r.round().clamp(0.0, 255.0) as u32;
        let g = self.g.round().clamp(0.0, 255.0) as u32;
        let b = self.b.round().clamp(0.0, 255.0) as u32;
        let a = (self.a.clamp(0.0, 1.0) * 255.0).round().clamp(0.0, 255.0) as u32;
        (r << 24) | (g << 16) | (b << 8) | a
    }
}

/// Resolves a token color value from `Config` for a given `scheme` ("light" | "dark")
/// and optional named `theme`.
pub fn resolve_color_token<'a>(
    token: &str,
    config: &'a Config,
    scheme: &str,
    theme: Option<&str>,
) -> Option<&'a str> {
    let mut effective_scheme = scheme;
    if let Some(theme_name) = theme {
        if let Some((_, tdef)) = config.themes.iter().find(|(n, _)| n == theme_name) {
            if let Some(ov) = tdef
                .overrides
                .scales
                .get(&ScaleName::Color)
                .and_then(|m| m.get(token))
            {
                return Some(ov.as_str());
            }
            effective_scheme = tdef.scheme.as_str();
        }
    }
    let list = config.scales.get(&ScaleName::Color)?;
    let (_, val) = list.iter().find(|(k, _)| k == token)?;
    match val {
        TokenValue::Single(s) => Some(s.as_str()),
        TokenValue::Pair(light, dark) => {
            if effective_scheme == "dark" {
                Some(dark.as_str())
            } else {
                Some(light.as_str())
            }
        }
    }
}

/// Resolves any Cordwain/CSS color string to an `Rgba` for `(config, scheme, theme)`.
pub fn parse_color(
    raw: &str,
    config: &Config,
    scheme: &str,
    theme: Option<&str>,
) -> Result<Rgba, String> {
    parse_color_depth(raw, config, scheme, theme, 0)
}

fn parse_color_depth(
    raw: &str,
    config: &Config,
    scheme: &str,
    theme: Option<&str>,
    depth: usize,
) -> Result<Rgba, String> {
    if depth > 12 {
        return Err(format!("Color expression nested too deeply: \"{raw}\"."));
    }
    let s = raw.trim();
    if s.is_empty() {
        return Err("Empty color value.".to_string());
    }
    let lower = s.to_ascii_lowercase();
    if lower == "transparent" {
        return Ok(Rgba::new(0.0, 0.0, 0.0, 0.0));
    }
    if let Some(named) = named_color(&lower) {
        return Ok(named);
    }
    if let Some(hex) = s.strip_prefix('#') {
        return parse_hex(hex);
    }
    // `$token`
    if let Some(tok) = s.strip_prefix('$') {
        if let Some(resolved) = resolve_color_token(tok, config, scheme, theme) {
            return parse_color_depth(resolved, config, scheme, theme, depth + 1);
        }
        return Err(format!("Unknown color token \"${tok}\"."));
    }
    // `var(--prefix-token)`
    if let Some(inner) = s.strip_prefix("var(").and_then(|v| v.strip_suffix(')')) {
        let var_name = inner.split(',').next().unwrap_or("").trim();
        let prefix_dash = format!("--{}-", config.prefix);
        if let Some(tok) = var_name.strip_prefix(&prefix_dash) {
            if let Some(resolved) = resolve_color_token(tok, config, scheme, theme) {
                return parse_color_depth(resolved, config, scheme, theme, depth + 1);
            }
        }
        if let Some((_, fallback)) = inner.split_once(',') {
            return parse_color_depth(fallback.trim(), config, scheme, theme, depth + 1);
        }
        return Err(format!("Cannot resolve CSS variable \"{var_name}\" on native."));
    }
    // `token` or `token/alpha`
    if !s.contains('(') {
        if let Some((tok, alpha_s)) = s.split_once('/') {
            if let Some(resolved) = resolve_color_token(tok.trim(), config, scheme, theme) {
                let base = parse_color_depth(resolved, config, scheme, theme, depth + 1)?;
                let pct: f64 = alpha_s
                    .trim()
                    .trim_end_matches('%')
                    .parse()
                    .map_err(|_| format!("Invalid alpha \"{alpha_s}\" in \"{s}\"."))?;
                if !(0.0..=100.0).contains(&pct) {
                    return Err(format!("Alpha \"{alpha_s}\" is outside 0..100%."));
                }
                return Ok(base.with_alpha(pct / 100.0));
            }
        } else if let Some(resolved) = resolve_color_token(s, config, scheme, theme) {
            return parse_color_depth(resolved, config, scheme, theme, depth + 1);
        }
    }

    // Functional notations
    if let Some(inner) = strip_fn(&lower, s, "rgb")
        .or_else(|| strip_fn(&lower, s, "rgba"))
    {
        return parse_rgb_fn(inner);
    }
    if let Some(inner) = strip_fn(&lower, s, "hsl")
        .or_else(|| strip_fn(&lower, s, "hsla"))
    {
        return parse_hsl_fn(inner);
    }
    if let Some(inner) = strip_fn(&lower, s, "oklab") {
        return parse_oklab_fn(inner);
    }
    if let Some(inner) = strip_fn(&lower, s, "oklch") {
        return parse_oklch_fn(inner);
    }
    if let Some(inner) = strip_fn(&lower, s, "alpha") {
        let parts = split_top_level(inner, ',');
        if parts.len() == 2 {
            let base = parse_color_depth(parts[0], config, scheme, theme, depth + 1)?;
            let a = parse_alpha_fraction(parts[1])?;
            return Ok(base.with_alpha(a));
        }
        return Err(format!("alpha() expects two arguments, got \"{s}\"."));
    }
    if let Some(inner) = strip_fn(&lower, s, "mix") {
        let parts = split_top_level(inner, ',');
        if parts.len() == 3 {
            let c1 = parse_color_depth(parts[0], config, scheme, theme, depth + 1)?;
            let c2 = parse_color_depth(parts[1], config, scheme, theme, depth + 1)?;
            let t = parse_alpha_fraction(parts[2])?;
            return Ok(mix_oklch(c1, c2, t));
        }
        return Err(format!("mix() expects three arguments (color1, color2, amount), got \"{s}\"."));
    }
    if let Some(inner) = strip_fn(&lower, s, "color-mix") {
        return parse_color_mix(inner, config, scheme, theme, depth + 1);
    }
    if let Some(inner) = strip_fn(&lower, s, "light-dark") {
        let parts = split_top_level(inner, ',');
        if parts.len() == 2 {
            let effective = if let Some(tn) = theme {
                config
                    .themes
                    .iter()
                    .find(|(n, _)| n == tn)
                    .map(|(_, td)| td.scheme.as_str())
                    .unwrap_or(scheme)
            } else {
                scheme
            };
            let chosen = if effective == "dark" { parts[1] } else { parts[0] };
            return parse_color_depth(chosen, config, scheme, theme, depth + 1);
        }
        return Err(format!("light-dark() expects two arguments, got \"{s}\"."));
    }
    Err(format!("Unsupported color syntax on native: \"{s}\"."))
}

fn strip_fn<'a>(lower: &str, orig: &'a str, name: &str) -> Option<&'a str> {
    if lower.len() >= name.len() + 2
        && lower.starts_with(name)
        && lower.as_bytes().get(name.len()) == Some(&b'(')
        && orig.ends_with(')')
    {
        Some(&orig[name.len() + 1..orig.len() - 1])
    } else {
        None
    }
}

pub fn split_top_level(s: &str, sep: char) -> Vec<&str> {
    let mut out = Vec::new();
    let mut depth = 0usize;
    let mut start = 0usize;
    for (i, ch) in s.char_indices() {
        match ch {
            '(' | '[' => depth += 1,
            ')' | ']' => depth = depth.saturating_sub(1),
            c if c == sep && depth == 0 => {
                out.push(s[start..i].trim());
                start = i + ch.len_utf8();
            }
            _ => {}
        }
    }
    let tail = s[start..].trim();
    if !tail.is_empty() || !out.is_empty() {
        out.push(tail);
    }
    out
}

fn parse_hex(hex: &str) -> Result<Rgba, String> {
    let h = |s: &str| u8::from_str_radix(s, 16).map_err(|_| format!("Invalid hex color \"#{hex}\"."));
    match hex.len() {
        3 => {
            let r = h(&hex[0..1])? * 17;
            let g = h(&hex[1..2])? * 17;
            let b = h(&hex[2..3])? * 17;
            Ok(Rgba::new(r as f64, g as f64, b as f64, 1.0))
        }
        4 => {
            let r = h(&hex[0..1])? * 17;
            let g = h(&hex[1..2])? * 17;
            let b = h(&hex[2..3])? * 17;
            let a = h(&hex[3..4])? * 17;
            Ok(Rgba::new(r as f64, g as f64, b as f64, (a as f64) / 255.0))
        }
        6 => {
            let r = h(&hex[0..2])?;
            let g = h(&hex[2..4])?;
            let b = h(&hex[4..6])?;
            Ok(Rgba::new(r as f64, g as f64, b as f64, 1.0))
        }
        8 => {
            let r = h(&hex[0..2])?;
            let g = h(&hex[2..4])?;
            let b = h(&hex[4..6])?;
            let a = h(&hex[6..8])?;
            Ok(Rgba::new(r as f64, g as f64, b as f64, (a as f64) / 255.0))
        }
        _ => Err(format!("Invalid hex color \"#{hex}\".")),
    }
}

fn parse_alpha_fraction(s: &str) -> Result<f64, String> {
    let t = s.trim();
    if let Some(p) = t.strip_suffix('%') {
        let v: f64 = p.parse().map_err(|_| format!("Invalid percentage \"{t}\"."))?;
        if !v.is_finite() {
            return Err(format!("Invalid percentage \"{t}\"."));
        }
        Ok((v / 100.0).clamp(0.0, 1.0))
    } else {
        let v: f64 = t.parse().map_err(|_| format!("Invalid alpha \"{t}\"."))?;
        if !v.is_finite() {
            return Err(format!("Invalid alpha \"{t}\"."));
        }
        Ok(if v > 1.0 && v <= 100.0 {
            (v / 100.0).clamp(0.0, 1.0)
        } else {
            v.clamp(0.0, 1.0)
        })
    }
}

fn parse_channel_255(s: &str) -> Result<f64, String> {
    let t = s.trim();
    if let Some(p) = t.strip_suffix('%') {
        let v: f64 = p.parse().map_err(|_| format!("Invalid RGB channel \"{t}\"."))?;
        Ok((v / 100.0 * 255.0).clamp(0.0, 255.0))
    } else {
        let v: f64 = t.parse().map_err(|_| format!("Invalid RGB channel \"{t}\"."))?;
        Ok(v.clamp(0.0, 255.0))
    }
}

fn split_space_slash(inner: &str) -> (Vec<&str>, Option<&str>) {
    if let Some((left, right)) = inner.split_once('/') {
        (left.split_whitespace().collect(), Some(right.trim()))
    } else if inner.contains(',') {
        let parts: Vec<&str> = inner.split(',').map(str::trim).collect();
        if parts.len() == 4 {
            (parts[..3].to_vec(), Some(parts[3]))
        } else {
            (parts, None)
        }
    } else {
        (inner.split_whitespace().collect(), None)
    }
}

fn parse_rgb_fn(inner: &str) -> Result<Rgba, String> {
    let (ch, alpha_opt) = split_space_slash(inner);
    if ch.len() != 3 {
        return Err(format!("rgb() expects 3 channels, got \"{inner}\"."));
    }
    let r = parse_channel_255(ch[0])?;
    let g = parse_channel_255(ch[1])?;
    let b = parse_channel_255(ch[2])?;
    let a = match alpha_opt {
        Some(a_s) => parse_alpha_fraction(a_s)?,
        None => 1.0,
    };
    Ok(Rgba::new(r, g, b, a))
}

fn parse_angle_deg(s: &str) -> Result<f64, String> {
    let t = s.trim();
    if let Some(v) = t.strip_suffix("deg") {
        v.parse::<f64>().map_err(|_| format!("Invalid angle \"{t}\"."))
    } else if let Some(v) = t.strip_suffix("turn") {
        v.parse::<f64>().map(|x| x * 360.0).map_err(|_| format!("Invalid angle \"{t}\"."))
    } else if let Some(v) = t.strip_suffix("rad") {
        v.parse::<f64>().map(|x| x * 180.0 / std::f64::consts::PI).map_err(|_| format!("Invalid angle \"{t}\"."))
    } else if let Some(v) = t.strip_suffix("grad") {
        v.parse::<f64>().map(|x| x * 0.9).map_err(|_| format!("Invalid angle \"{t}\"."))
    } else {
        t.parse::<f64>().map_err(|_| format!("Invalid angle \"{t}\"."))
    }
}

fn parse_hsl_fn(inner: &str) -> Result<Rgba, String> {
    let (ch, alpha_opt) = split_space_slash(inner);
    if ch.len() != 3 {
        return Err(format!("hsl() expects 3 channels, got \"{inner}\"."));
    }
    let h = parse_angle_deg(ch[0])?.rem_euclid(360.0);
    let s = ch[1]
        .trim_end_matches('%')
        .parse::<f64>()
        .map_err(|_| format!("Invalid HSL saturation \"{}\".", ch[1]))?
        .clamp(0.0, 100.0)
        / 100.0;
    let l = ch[2]
        .trim_end_matches('%')
        .parse::<f64>()
        .map_err(|_| format!("Invalid HSL lightness \"{}\".", ch[2]))?
        .clamp(0.0, 100.0)
        / 100.0;
    let a = match alpha_opt {
        Some(a_s) => parse_alpha_fraction(a_s)?,
        None => 1.0,
    };
    let c = (1.0 - (2.0 * l - 1.0).abs()) * s;
    let x = c * (1.0 - ((h / 60.0) % 2.0 - 1.0).abs());
    let m = l - c / 2.0;
    let (r1, g1, b1) = if h < 60.0 {
        (c, x, 0.0)
    } else if h < 120.0 {
        (x, c, 0.0)
    } else if h < 180.0 {
        (0.0, c, x)
    } else if h < 240.0 {
        (0.0, x, c)
    } else if h < 300.0 {
        (x, 0.0, c)
    } else {
        (c, 0.0, x)
    };
    Ok(Rgba::new((r1 + m) * 255.0, (g1 + m) * 255.0, (b1 + m) * 255.0, a))
}

fn parse_unit_or_pct(s: &str, pct_scale: f64) -> Result<f64, String> {
    let t = s.trim();
    if let Some(p) = t.strip_suffix('%') {
        let v: f64 = p.parse().map_err(|_| format!("Invalid number \"{t}\"."))?;
        Ok(v / 100.0 * pct_scale)
    } else {
        t.parse::<f64>().map_err(|_| format!("Invalid number \"{t}\"."))
    }
}

fn parse_oklab_fn(inner: &str) -> Result<Rgba, String> {
    let (ch, alpha_opt) = split_space_slash(inner);
    if ch.len() != 3 {
        return Err(format!("oklab() expects 3 channels, got \"{inner}\"."));
    }
    let l = parse_unit_or_pct(ch[0], 1.0)?;
    let a_ch = parse_unit_or_pct(ch[1], 0.4)?;
    let b_ch = parse_unit_or_pct(ch[2], 0.4)?;
    let alpha = match alpha_opt {
        Some(a_s) => parse_alpha_fraction(a_s)?,
        None => 1.0,
    };
    Ok(oklab_to_rgba(l, a_ch, b_ch, alpha))
}

fn parse_oklch_fn(inner: &str) -> Result<Rgba, String> {
    let (ch, alpha_opt) = split_space_slash(inner);
    if ch.len() != 3 {
        return Err(format!("oklch() expects 3 channels, got \"{inner}\"."));
    }
    let l = parse_unit_or_pct(ch[0], 1.0)?;
    let c = parse_unit_or_pct(ch[1], 0.4)?.max(0.0);
    let h_deg = if ch[2].eq_ignore_ascii_case("none") {
        0.0
    } else {
        parse_angle_deg(ch[2])?
    };
    let h_rad = h_deg.to_radians();
    let alpha = match alpha_opt {
        Some(a_s) => parse_alpha_fraction(a_s)?,
        None => 1.0,
    };
    Ok(oklab_to_rgba(l, c * h_rad.cos(), c * h_rad.sin(), alpha))
}

fn srgb_to_linear(u: f64) -> f64 {
    let c = u.clamp(0.0, 1.0);
    if c <= 0.04045 {
        c / 12.92
    } else {
        ((c + 0.055) / 1.055).powf(2.4)
    }
}

fn linear_to_srgb(u: f64) -> f64 {
    let c = u.clamp(0.0, 1.0);
    if c <= 0.0031308 {
        12.92 * c
    } else {
        1.055 * c.powf(1.0 / 2.4) - 0.055
    }
}

pub fn rgba_to_oklab(c: Rgba) -> (f64, f64, f64) {
    let r = srgb_to_linear(c.r / 255.0);
    let g = srgb_to_linear(c.g / 255.0);
    let b = srgb_to_linear(c.b / 255.0);

    let l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b).cbrt();
    let m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b).cbrt();
    let s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b).cbrt();

    let big_l = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
    let a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
    let b_out = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
    (big_l, a, b_out)
}

pub fn oklab_to_rgba(big_l: f64, a: f64, b: f64, alpha: f64) -> Rgba {
    let l_ = big_l + 0.3963377774 * a + 0.2158037573 * b;
    let m_ = big_l - 0.1055613458 * a - 0.0638541728 * b;
    let s_ = big_l - 0.0894841775 * a - 1.2914855480 * b;

    let l = l_ * l_ * l_;
    let m = m_ * m_ * m_;
    let s = s_ * s_ * s_;

    let r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    let g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    let b_lin = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

    Rgba::new(
        linear_to_srgb(r) * 255.0,
        linear_to_srgb(g) * 255.0,
        linear_to_srgb(b_lin) * 255.0,
        alpha,
    )
}

/// Mixes `c1` toward `c2` by fraction `t` (0 = 100% c1, 1 = 100% c2) in sRGB (premultiplied alpha).
pub fn mix_srgb(c1: Rgba, c2: Rgba, t: f64) -> Rgba {
    let p2 = t.clamp(0.0, 1.0);
    let p1 = 1.0 - p2;
    let a = c1.a * p1 + c2.a * p2;
    if a <= 1e-6 {
        return Rgba::new(0.0, 0.0, 0.0, 0.0);
    }
    let r = (c1.r * c1.a * p1 + c2.r * c2.a * p2) / a;
    let g = (c1.g * c1.a * p1 + c2.g * c2.a * p2) / a;
    let b = (c1.b * c1.a * p1 + c2.b * c2.a * p2) / a;
    Rgba::new(r, g, b, a)
}

/// Mixes `c1` toward `c2` by fraction `t` (0 = 100% c1, 1 = 100% c2) in OKLCH (shorter hue arc, premultiplied alpha).
pub fn mix_oklch(c1: Rgba, c2: Rgba, t: f64) -> Rgba {
    let p2 = t.clamp(0.0, 1.0);
    let p1 = 1.0 - p2;
    let a = c1.a * p1 + c2.a * p2;
    if a <= 1e-6 {
        return Rgba::new(0.0, 0.0, 0.0, 0.0);
    }
    let (l1, a1, b1) = rgba_to_oklab(c1);
    let (l2, a2, b2) = rgba_to_oklab(c2);
    let ch1 = (a1 * a1 + b1 * b1).sqrt();
    let ch2 = (a2 * a2 + b2 * b2).sqrt();
    let mut h1 = b1.atan2(a1).to_degrees().rem_euclid(360.0);
    let mut h2 = b2.atan2(a2).to_degrees().rem_euclid(360.0);
    let powerless1 = ch1 < 1e-5;
    let powerless2 = ch2 < 1e-5;
    if powerless1 && powerless2 {
        h1 = 0.0;
        h2 = 0.0;
    } else if powerless1 {
        h1 = h2;
    } else if powerless2 {
        h2 = h1;
    }
    let mut diff = h2 - h1;
    if diff > 180.0 {
        diff -= 360.0;
    } else if diff < -180.0 {
        diff += 360.0;
    }
    let h = (h1 + diff * p2).to_radians();
    let w1 = (c1.a * p1) / a;
    let w2 = (c2.a * p2) / a;
    let l = l1 * w1 + l2 * w2;
    let ch = ch1 * w1 + ch2 * w2;
    oklab_to_rgba(l, ch * h.cos(), ch * h.sin(), a)
}

fn split_color_and_pct(part: &str) -> (&str, Option<f64>) {
    let trimmed = part.trim();
    // Look for trailing percentage token outside parentheses.
    let mut depth = 0usize;
    let mut last_ws: Option<usize> = None;
    for (i, ch) in trimmed.char_indices() {
        match ch {
            '(' => depth += 1,
            ')' => depth = depth.saturating_sub(1),
            c if c.is_ascii_whitespace() && depth == 0 => last_ws = Some(i),
            _ => {}
        }
    }
    if let Some(idx) = last_ws {
        let maybe_pct = trimmed[idx..].trim();
        if let Some(num) = maybe_pct.strip_suffix('%') {
            if let Ok(v) = num.parse::<f64>() {
                return (trimmed[..idx].trim(), Some(v));
            }
        }
    }
    (trimmed, None)
}

fn parse_color_mix(
    inner: &str,
    config: &Config,
    scheme: &str,
    theme: Option<&str>,
    depth: usize,
) -> Result<Rgba, String> {
    let parts = split_top_level(inner, ',');
    if parts.len() != 3 {
        return Err(format!("color-mix() expects 3 comma-separated arguments, got \"{inner}\"."));
    }
    let space = parts[0].to_ascii_lowercase();
    let use_oklch = space.contains("oklch") || space.contains("oklab");
    let (c1_s, p1_opt) = split_color_and_pct(parts[1]);
    let (c2_s, p2_opt) = split_color_and_pct(parts[2]);
    let c1 = parse_color_depth(c1_s, config, scheme, theme, depth)?;
    let c2 = parse_color_depth(c2_s, config, scheme, theme, depth)?;

    let (w1, w2, alpha_mul) = match (p1_opt, p2_opt) {
        (None, None) => (0.5, 0.5, 1.0),
        (Some(p1), None) => (p1 / 100.0, (100.0 - p1) / 100.0, 1.0),
        (None, Some(p2)) => ((100.0 - p2) / 100.0, p2 / 100.0, 1.0),
        (Some(p1), Some(p2)) => {
            let sum = p1 + p2;
            if sum <= 0.0 {
                return Err("color-mix() percentages sum to 0.".to_string());
            }
            let mul = if sum < 100.0 { sum / 100.0 } else { 1.0 };
            (p1 / sum, p2 / sum, mul)
        }
    };
    let t = (w2 / (w1 + w2).max(1e-9)).clamp(0.0, 1.0);
    let mixed = if use_oklch {
        mix_oklch(c1, c2, t)
    } else {
        mix_srgb(c1, c2, t)
    };
    Ok(mixed.with_alpha(alpha_mul))
}

fn named_color(lower: &str) -> Option<Rgba> {
    let (r, g, b) = match lower {
        "black" => (0, 0, 0),
        "white" => (255, 255, 255),
        "red" => (255, 0, 0),
        "green" => (0, 128, 0),
        "blue" => (0, 0, 255),
        "yellow" => (255, 255, 0),
        "cyan" | "aqua" => (0, 255, 255),
        "magenta" | "fuchsia" => (255, 0, 255),
        "gray" | "grey" => (128, 128, 128),
        "silver" => (192, 192, 192),
        "maroon" => (128, 0, 0),
        "olive" => (128, 128, 0),
        "lime" => (0, 255, 0),
        "teal" => (0, 128, 128),
        "navy" => (0, 0, 128),
        "purple" => (128, 0, 128),
        "orange" => (255, 165, 0),
        "rebeccapurple" => (102, 51, 153),
        _ => return None,
    };
    Some(Rgba::new(r as f64, g as f64, b as f64, 1.0))
}
