//! CSS value parsing, token resolution, validation and formatting.
//! Mirrors packages/cordwain/src/style/value.ts plus SPEC alpha/mix/fluid helpers.

use crate::config::{Config, ScaleName};
use crate::diagnostics::suggest;
use crate::json;
use crate::properties::{Kind, Longhand};

pub const MAX_VALUE_LEN: usize = 2048;

#[derive(Debug, Clone, PartialEq)]
pub enum StyleVal {
    Str(String),
    Num(f64),
    BoolTrue,
}

impl StyleVal {
    pub fn as_display(&self) -> String {
        match self {
            StyleVal::Str(s) => s.clone(),
            StyleVal::Num(n) => format_js_number(*n),
            StyleVal::BoolTrue => "true".to_string(),
        }
    }
}

/// Formats an f64 the way JS `String(n)` formats finite numbers.
pub fn format_js_number(n: f64) -> String {
    if n == 0.0 {
        return "0".to_string();
    }
    if n.fract() == 0.0 && n.abs() < 1e15 {
        return format!("{}", n as i64);
    }
    let s = format!("{n}");
    s
}

#[derive(Debug, Clone)]
pub struct ValueError {
    pub code: &'static str,
    pub message: String,
    pub suggestion: Option<String>,
}

impl ValueError {
    pub fn new(code: &'static str, message: String, suggestion: Option<String>) -> Self {
        Self { code, message, suggestion }
    }
}

pub fn is_keyword(s: &str) -> bool {
    let l = s.to_ascii_lowercase();
    matches!(
        l.as_str(),
        "auto"
            | "none"
            | "normal"
            | "inherit"
            | "initial"
            | "unset"
            | "revert"
            | "revert-layer"
            | "transparent"
            | "currentcolor"
            | "content"
            | "min-content"
            | "max-content"
            | "fit-content"
            | "stretch"
            | "all"
    )
}

fn is_number_unit(s: &str) -> bool {
    let bytes = s.as_bytes();
    let mut i = 0;
    if i < bytes.len() && (bytes[i] == b'+' || bytes[i] == b'-') {
        i += 1;
    }
    let start_digits = i;
    let mut has_digit = false;
    while i < bytes.len() && bytes[i].is_ascii_digit() {
        has_digit = true;
        i += 1;
    }
    if i < bytes.len() && bytes[i] == b'.' {
        i += 1;
        while i < bytes.len() && bytes[i].is_ascii_digit() {
            has_digit = true;
            i += 1;
        }
    }
    if !has_digit || i == start_digits {
        return false;
    }
    if i < bytes.len() && (bytes[i] == b'e' || bytes[i] == b'E') {
        let save = i;
        i += 1;
        if i < bytes.len() && (bytes[i] == b'+' || bytes[i] == b'-') {
            i += 1;
        }
        let exp_start = i;
        while i < bytes.len() && bytes[i].is_ascii_digit() {
            i += 1;
        }
        if i == exp_start {
            i = save;
        }
    }
    let unit = &s[i..];
    unit == "%" || (!unit.is_empty() && unit.bytes().all(|b| b.is_ascii_alphabetic()))
}

fn is_plain_number_str(s: &str) -> bool {
    if s.is_empty() {
        return false;
    }
    let mut bytes = s.bytes().peekable();
    if matches!(bytes.peek(), Some(b'+' | b'-')) {
        bytes.next();
    }
    let mut has_digit = false;
    let mut has_dot = false;
    for b in bytes {
        if b.is_ascii_digit() {
            has_digit = true;
        } else if b == b'.' && !has_dot {
            has_dot = true;
        } else {
            return false;
        }
    }
    has_digit
}

fn is_unsigned_factor(s: &str) -> bool {
    if s.is_empty() {
        return false;
    }
    let mut has_digit = false;
    let mut has_dot = false;
    for b in s.bytes() {
        if b.is_ascii_digit() {
            has_digit = true;
        } else if b == b'.' && !has_dot {
            has_dot = true;
        } else {
            return false;
        }
    }
    has_digit
}

fn is_function_call(s: &str) -> bool {
    let b = s.as_bytes();
    let mut i = 0;
    if i < b.len() && b[i] == b'-' {
        i += 1;
    }
    if i >= b.len() || !b[i].is_ascii_alphabetic() {
        return false;
    }
    i += 1;
    while i < b.len() && (b[i].is_ascii_alphanumeric() || b[i] == b'_' || b[i] == b'-') {
        i += 1;
    }
    i < b.len() && b[i] == b'('
}

fn is_hex_color(s: &str) -> bool {
    let Some(rest) = s.strip_prefix('#') else {
        return false;
    };
    matches!(rest.len(), 3 | 4 | 6 | 8) && rest.bytes().all(|b| b.is_ascii_hexdigit())
}

fn contains_gradient_or_url(s: &str) -> bool {
    let lower = s.to_ascii_lowercase();
    lower.contains("gradient(") || lower.starts_with("url(")
}

/// Refuses whatever could break out of a CSS declaration.
pub fn whole<'a>(name: &str, value: &'a str) -> Result<&'a str, ValueError> {
    if value.len() > MAX_VALUE_LEN {
        return Err(ValueError::new(
            "CW020",
            format!("{name}: value exceeds maximum length of {MAX_VALUE_LEN} bytes."),
            None,
        ));
    }
    let bytes = value.as_bytes();
    let mut open: Vec<u8> = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        let c = bytes[i];
        if c == b'"' || c == b'\'' {
            let from = i;
            i += 1;
            while i < bytes.len() && bytes[i] != c {
                if bytes[i] == b'\\' {
                    i += 2;
                    continue;
                }
                if bytes[i] == b'\n' {
                    break;
                }
                i += 1;
            }
            if i >= bytes.len() || bytes[i] != c {
                return Err(ValueError::new(
                    "CW009",
                    format!("{name}: a quote opens at character {} and never closes.", from + 1),
                    None,
                ));
            }
        } else if c == b'(' || c == b'[' {
            open.push(c);
        } else if c == b')' || c == b']' {
            let want = if c == b')' { b'(' } else { b'[' };
            if open.pop() != Some(want) {
                return Err(ValueError::new(
                    "CW009",
                    format!("{name}: \"{value}\" has a \"{}\" too many.", c as char),
                    None,
                ));
            }
        } else if matches!(c, b';' | b'{' | b'}' | b'\\')
            || (c == b'/' && bytes.get(i + 1) == Some(&b'*'))
        {
            let bad = if c == b'/' {
                "/*".to_string()
            } else {
                (c as char).to_string()
            };
            return Err(ValueError::new(
                "CW009",
                format!("{name}: a value cannot contain \"{bad}\"."),
                None,
            ));
        }
        i += 1;
    }
    if let Some(&last) = open.last() {
        let closing = if last == b'(' { ')' } else { ']' };
        return Err(ValueError::new(
            "CW009",
            format!("{name}: \"{value}\" is missing a closing \"{closing}\"."),
            None,
        ));
    }
    Ok(value)
}

/// Replaces `$token` references inside CSS strings with `var(--prefix-token)`.
pub fn references(name: &str, value: &str, config: &Config) -> Result<String, ValueError> {
    let bytes = value.as_bytes();
    let mut out = String::with_capacity(value.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'$' {
            if let Some(&next) = bytes.get(i + 1) {
                if next.is_ascii_alphanumeric() {
                    let start = i + 1;
                    let mut end = start + 1;
                    while end < bytes.len()
                        && (bytes[end].is_ascii_alphanumeric() || bytes[end] == b'_' || bytes[end] == b'-')
                    {
                        end += 1;
                    }
                    let token = &value[start..end];
                    if !config.has_variable(token) {
                        let (hint, best) = suggest(token, config.variable_names());
                        return Err(ValueError::new(
                            "CW006",
                            format!("{name}: there is no token \"${token}\".{hint}"),
                            best,
                        ));
                    }
                    out.push_str(&format!("var(--{}-{token})", config.prefix));
                    i = end;
                    continue;
                }
            }
        }
        let ch = value[i..].chars().next().unwrap_or('\0');
        out.push(ch);
        i += ch.len_utf8();
    }
    Ok(out)
}

fn variable(scale: ScaleName, token: &str, config: &Config) -> String {
    format!("var(--{}-{}{token})", config.prefix, scale.path())
}

/// Resolves SPEC helper syntax `alpha(color, n)`, `mix(c1, c2, amount)`, `fluid(min, max)`.
fn expand_spec_color_fn(name: &str, value: &str, config: &Config) -> Result<Option<String>, ValueError> {
    if let Some(inner) = value.strip_prefix("alpha(").and_then(|s| s.strip_suffix(')')) {
        let parts: Vec<&str> = inner.split(',').map(str::trim).collect();
        if parts.len() == 2 {
            let c = color(name, parts[0], config)?;
            let amt_str = parts[1];
            let pct = if let Some(p) = amt_str.strip_suffix('%') {
                p.parse::<f64>().ok()
            } else {
                amt_str.parse::<f64>().ok().map(|v| if v <= 1.0 { v * 100.0 } else { v })
            };
            if let Some(p) = pct {
                if (0.0..=100.0).contains(&p) {
                    let p_txt = number(name, p, "")?;
                    return Ok(Some(format!("color-mix(in srgb,{c} {p_txt}%,transparent)")));
                }
                return Err(ValueError::new("CW003", format!("{name}: \"{value}\" asks for an alpha outside 0..100%."), None));
            }
        }
    }
    if let Some(inner) = value.strip_prefix("mix(").and_then(|s| s.strip_suffix(')')) {
        let parts: Vec<&str> = inner.split(',').map(str::trim).collect();
        if parts.len() == 3 {
            let c1 = color(name, parts[0], config)?;
            let c2 = color(name, parts[1], config)?;
            let amt_str = parts[2];
            let pct = if let Some(p) = amt_str.strip_suffix('%') {
                p.parse::<f64>().ok()
            } else {
                amt_str.parse::<f64>().ok().map(|v| if v <= 1.0 { v * 100.0 } else { v })
            };
            if let Some(p) = pct {
                if (0.0..=100.0).contains(&p) {
                    let p_txt = number(name, p, "")?;
                    return Ok(Some(format!("color-mix(in oklch,{c1},{c2} {p_txt}%)")));
                }
            }
        }
    }
    Ok(None)
}

fn expand_fluid_fn(name: &str, value: &str, scale: Option<ScaleName>, config: &Config) -> Result<Option<String>, ValueError> {
    if let Some(inner) = value.strip_prefix("fluid(").and_then(|s| s.strip_suffix(')')) {
        let parts: Vec<&str> = inner.split(',').map(str::trim).collect();
        if parts.len() == 2 || parts.len() == 4 {
            let min_v = length(name, parts[0], scale, config)?;
            let max_v = length(name, parts[1], scale, config)?;
            return Ok(Some(format!("clamp({min_v},calc({min_v} + 2vw),{max_v})")));
        }
    }
    Ok(None)
}

fn split_token_alpha(value: &str) -> Option<(&str, Option<&str>)> {
    if let Some((tok, alpha)) = value.split_once('/') {
        if !tok.is_empty()
            && tok.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
            && !alpha.is_empty()
            && alpha.len() <= 3
            && alpha.bytes().all(|b| b.is_ascii_digit())
        {
            return Some((tok, Some(alpha)));
        }
        return None;
    }
    if !value.is_empty() && value.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-') {
        Some((value, None))
    } else {
        None
    }
}

pub fn color(name: &str, value: &str, config: &Config) -> Result<String, ValueError> {
    if let Some((token, alpha)) = split_token_alpha(value) {
        if config.has_token(ScaleName::Color, token) {
            let full = variable(ScaleName::Color, token, config);
            let Some(alpha) = alpha else {
                return Ok(full);
            };
            let n: u32 = alpha.parse().unwrap_or(999);
            if n > 100 {
                return Err(ValueError::new(
                    "CW003",
                    format!("{name}: \"{value}\" asks for more than 100 percent."),
                    None,
                ));
            }
            return Ok(format!("color-mix(in srgb,{full} {alpha}%,transparent)"));
        }
    }
    if is_keyword(value) || is_hex_color(value) {
        return Ok(value.to_string());
    }
    if let Some(expanded) = expand_spec_color_fn(name, value, config)? {
        return Ok(expanded);
    }
    if is_function_call(value) || value.starts_with('$') {
        if contains_gradient_or_url(value) {
            return Err(ValueError::new(
                "CW003",
                format!("{name}: a gradient or an image goes in backgroundImage."),
                Some("backgroundImage".to_string()),
            ));
        }
        let resolved = references(name, value, config)?;
        whole(name, &resolved)?;
        return Ok(resolved);
    }
    if value.starts_with('#') {
        return Err(ValueError::new(
            "CW003",
            format!("{name}: \"{value}\" is not a colour. Use 3, 4, 6 or 8 hex digits."),
            None,
        ));
    }
    let tok = split_token_alpha(value).map(|(t, _)| t).unwrap_or(value);
    let (hint, best) = suggest(tok, config.token_keys(ScaleName::Color));
    Err(ValueError::new(
        "CW003",
        format!("{name}: there is no colour \"{value}\".{hint}"),
        best,
    ))
}

pub fn length(name: &str, value: &str, scale: Option<ScaleName>, config: &Config) -> Result<String, ValueError> {
    let (minus, token) = match value.strip_prefix('-') {
        Some(rest) => (true, rest),
        None => (false, value),
    };
    if let Some(sc) = scale {
        if config.has_token(sc, token) {
            let full = variable(sc, token, config);
            return Ok(if minus { format!("calc({full}*-1)") } else { full });
        }
    }
    if is_keyword(value) || is_number_unit(value) {
        return Ok(value.to_string());
    }
    if is_plain_number_str(value) {
        if let Ok(n) = value.parse::<f64>() {
            if n != 0.0 {
                return Err(ValueError::new(
                    "CW004",
                    format!("{name}: \"{value}\" has no unit. Write the number {value} for pixels, or add a unit."),
                    Some(value.to_string()),
                ));
            }
        }
    }
    if let Some(expanded) = expand_fluid_fn(name, value, scale, config)? {
        return Ok(expanded);
    }
    if is_function_call(value)
        || value.bytes().any(|b| b.is_ascii_whitespace() || b == b'/' || b == b'$')
        || value == "0"
    {
        let resolved = references(name, value, config)?;
        whole(name, &resolved)?;
        return Ok(resolved);
    }
    let known = scale.map(|s| config.token_keys(s)).unwrap_or_default();
    let (hint, best) = suggest(token, known);
    Err(ValueError::new(
        "CW004",
        format!("{name}: \"{value}\" is neither a length nor a token.{hint}"),
        best,
    ))
}

/// Formats numbers with `toFixed(4)` precision and strips trailing zeros, never emitting `1e-7`.
pub fn number(name: &str, value: f64, unit: &str) -> Result<String, ValueError> {
    if !value.is_finite() {
        return Err(ValueError::new(
            "CW005",
            format!("{name}: {} is not a number CSS can use.", if value.is_nan() { "NaN" } else if value.is_sign_negative() { "-Infinity" } else { "Infinity" }),
            None,
        ));
    }
    let rounded = (value * 10_000.0).round() / 10_000.0;
    if rounded == 0.0 {
        return Ok("0".to_string());
    }
    let s = format!("{rounded:.4}");
    let trimmed = s.trim_end_matches('0').trim_end_matches('.');
    if trimmed == "0" || trimmed == "-0" {
        Ok("0".to_string())
    } else {
        Ok(format!("{trimmed}{unit}"))
    }
}

fn is_single_ident(s: &str) -> bool {
    let b = s.as_bytes();
    !b.is_empty()
        && b[0].is_ascii_alphabetic()
        && b[1..].iter().all(|c| c.is_ascii_alphanumeric() || *c == b'_' || *c == b'-')
}

fn is_easing_or_shadow_kw(s: &str) -> bool {
    matches!(
        s,
        "linear" | "ease" | "ease-in" | "ease-out" | "ease-in-out" | "step-start" | "step-end" | "inset"
    )
}

pub fn to_css(name: &str, long: &Longhand, value: &StyleVal, config: &Config) -> Result<String, ValueError> {
    match value {
        StyleVal::Num(n) => {
            if long.kind == Kind::Color {
                return Err(ValueError::new(
                    "CW003",
                    format!("{name}: a colour cannot be the number {}.", format_js_number(*n)),
                    None,
                ));
            }
            if long.kind == Kind::Content {
                return Ok(json::quote(&format_js_number(*n)));
            }
            number(name, *n, if long.kind == Kind::Length { "px" } else { "" })
        }
        StyleVal::BoolTrue => Err(ValueError::new(
            "CW008",
            format!("{name}: true is not a value."),
            None,
        )),
        StyleVal::Str(raw) => {
            let text = raw.trim();
            if long.kind == Kind::Content {
                let is_css_content = text.starts_with('"')
                    || text.starts_with('\'')
                    || text.starts_with("attr(")
                    || text.starts_with("counter(")
                    || matches!(text, "none" | "normal" | "open-quote" | "close-quote");
                return if is_css_content {
                    whole(name, text)?;
                    Ok(text.to_string())
                } else {
                    Ok(json::quote(raw))
                };
            }
            if text.is_empty() {
                return Err(ValueError::new("CW008", format!("{name}: the value is empty."), None));
            }
            if long.kind == Kind::Color {
                return color(name, text, config);
            }
            if long.key == "lineHeight" && is_unsigned_factor(text) {
                return Ok(text.to_string());
            }
            if long.kind == Kind::Length {
                return length(name, text, long.scale, config);
            }
            if let Some(scale) = long.scale {
                if config.has_token(scale, text) {
                    return Ok(variable(scale, text, config));
                }
                if scale != ScaleName::Font
                    && is_single_ident(text)
                    && !is_keyword(text)
                    && !is_easing_or_shadow_kw(text)
                {
                    let (hint, best) = suggest(text, config.token_keys(scale));
                    return Err(ValueError::new(
                        "CW006",
                        format!("{name}: there is no {} token \"{text}\".{hint}", scale.as_str()),
                        best,
                    ));
                }
            }
            if long.kind == Kind::Number {
                let starts_num = text
                    .bytes()
                    .next()
                    .is_some_and(|b| b.is_ascii_digit() || matches!(b, b'-' | b'+' | b'.'));
                if !starts_num
                    && !is_keyword(text)
                    && !is_function_call(text)
                    && !matches!(text, "bold" | "bolder" | "lighter")
                {
                    return Err(ValueError::new(
                        "CW005",
                        format!("{name}: \"{text}\" is not a number."),
                        None,
                    ));
                }
            }
            let resolved = references(name, text, config)?;
            whole(name, &resolved)?;
            Ok(resolved)
        }
    }
}

/// Splits whitespace outside parentheses (matching `/\s+(?![^(]*\))/`).
fn split_outside_parens(s: &str) -> Vec<&str> {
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
            b')' => {
                depth = depth.saturating_sub(1);
            }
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

pub fn border(name: &str, value: &StyleVal, config: &Config) -> Result<String, ValueError> {
    match value {
        StyleVal::Num(n) => {
            if *n == 0.0 {
                return Ok("0 none".to_string());
            }
            let num = format_js_number(*n);
            Err(ValueError::new(
                "CW007",
                format!("{name}: write the colour too, for example \"{num}px line\"."),
                None,
            ))
        }
        StyleVal::BoolTrue => Err(ValueError::new(
            "CW008",
            format!("{name}: true is not a value."),
            None,
        )),
        StyleVal::Str(raw) => {
            if raw == "none" || raw == "0" {
                return Ok("0 none".to_string());
            }
            let trimmed = whole(name, raw.trim())?;
            let mut width = String::new();
            let mut style = "solid";
            let mut tone = String::new();
            for part in split_outside_parens(trimmed) {
                if matches!(part, "solid" | "dashed" | "dotted" | "double") {
                    style = part;
                } else if config.has_token(ScaleName::Width, part) && width.is_empty() {
                    width = variable(ScaleName::Width, part, config);
                } else if part.bytes().next().is_some_and(|b| b.is_ascii_digit() || b == b'.')
                    && width.is_empty()
                {
                    width = length(name, part, None, config)?;
                } else if tone.is_empty() {
                    tone = color(name, part, config)?;
                } else {
                    return Err(ValueError::new(
                        "CW007",
                        format!("{name}: \"{raw}\" is not a width, a style and a colour."),
                        None,
                    ));
                }
            }
            if tone.is_empty() {
                return Err(ValueError::new(
                    "CW007",
                    format!("{name}: \"{raw}\" has no colour. Write for example \"{raw} line\"."),
                    None,
                ));
            }
            let w = if !width.is_empty() {
                width
            } else if let Some(first_w) = config.first_width_token() {
                variable(ScaleName::Width, first_w, config)
            } else {
                "1px".to_string()
            };
            Ok(format!("{w} {style} {tone}"))
        }
    }
}
