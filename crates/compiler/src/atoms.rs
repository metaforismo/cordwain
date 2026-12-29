//! Atomic CSS rule generation, exact FNV-1a class naming, dynamic CSS variables, and side checks.

use std::borrow::Cow;
use std::collections::{BTreeMap, BTreeSet};
use crate::conditions::{condition_key, order_of, Condition};
use crate::config::Config;
use crate::diagnostics::suggest;
use crate::properties::{all_property_names, hint_for, property, CssProps, Kind, Longhand, Special};
use crate::value::{border, number, to_css, StyleVal, ValueError};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Origin {
    App,
    Base,
}

impl Origin {
    pub fn prefix(self) -> &'static str {
        match self {
            Origin::App => "x-",
            Origin::Base => "u-",
        }
    }
    pub fn as_str(self) -> &'static str {
        match self {
            Origin::App => "app",
            Origin::Base => "base",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Atom {
    pub class_name: String,
    pub order: String,
    pub at: Vec<String>,
    pub rule: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DynamicSpec {
    Allow { mode: u8, path: &'static str },
    Refuse(&'static str),
}

#[derive(Debug, Clone)]
pub struct Target {
    pub name: String,
    pub pseudo: String,
    pub long: Longhand,
    pub level: i8,
    pub special: Option<Special>,
    pub dynamic: DynamicSpec,
}

impl Target {
    pub fn key(&self) -> String {
        if self.pseudo.is_empty() {
            self.long.key.to_string()
        } else {
            format!("{}.{}", &self.pseudo[2..], self.long.key)
        }
    }

    pub fn css_value(
        &self,
        value: &StyleVal,
        config: &Config,
        extra_keyframes: &BTreeMap<String, String>,
    ) -> Result<String, ValueError> {
        match self.special {
            None => to_css(&self.name, &self.long, value, config),
            Some(Special::Border) => border(&self.name, value, config),
            Some(Special::Text) => {
                let part = match self.long.key.as_ref() {
                    "fontSize" => "size",
                    "lineHeight" => "line",
                    _ => "weight",
                };
                if let StyleVal::Str(s) = value {
                    if config.has_text(s) {
                        return Ok(format!("var(--{}-text-{s}-{part})", config.prefix));
                    }
                }
                let disp = value.as_display();
                let (hint, best) = suggest(&disp, config.text_keys());
                Err(ValueError::new(
                    "CW006",
                    format!("text: there is no text style \"{disp}\".{hint}"),
                    best,
                ))
            }
            Some(Special::Flex) => match value {
                StyleVal::Str(s) => {
                    if s != "none" && s != "auto" {
                        return Err(ValueError::new(
                            "CW008",
                            format!("flex takes a number, \"auto\" or \"none\". For \"{s}\" use grow, shrink and basis."),
                            None,
                        ));
                    }
                    if self.long.key == "basis" {
                        Ok("auto".to_string())
                    } else if s == "auto" {
                        Ok("1".to_string())
                    } else {
                        Ok("0".to_string())
                    }
                }
                StyleVal::Num(n) => {
                    if self.long.key == "basis" {
                        Ok("0%".to_string())
                    } else if self.long.key == "grow" {
                        number(&self.name, *n, "")
                    } else {
                        Ok("1".to_string())
                    }
                }
                StyleVal::BoolTrue => Err(ValueError::new(
                    "CW008",
                    format!("{}: true is not a value.", self.name),
                    None,
                )),
            },
            Some(Special::Animation) => {
                let text = to_css(&self.name, &self.long, value, config)?;
                if text == "none" {
                    return Ok(text);
                }
                let word: String = text
                    .chars()
                    .take_while(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
                    .collect();
                // Allow compiler-created keyframes (already prefixed, e.g. `ui-kf-...`) directly.
                if extra_keyframes.contains_key(&word) {
                    return Ok(text);
                }
                if !config.has_keyframe(&word) {
                    let (hint, best) = suggest(&word, config.keyframe_keys());
                    return Err(ValueError::new(
                        "CW006",
                        format!("animation: \"{text}\" has to start with the name of a keyframes entry.{hint}"),
                        best,
                    ));
                }
                Ok(format!("{}-{text}", config.prefix))
            }
            Some(Special::Columns) => match value {
                StyleVal::Num(n) => Ok(format!("repeat({},minmax(0,1fr))", number(&self.name, *n, "")?)),
                _ => to_css(&self.name, &self.long, value, config),
            },
            Some(Special::Truncate) => Ok(match self.long.key.as_ref() {
                "textOverflow" => "ellipsis".to_string(),
                "whiteSpace" => "nowrap".to_string(),
                _ => "hidden".to_string(),
            }),
            Some(Special::Container) => Ok("inline-size".to_string()),
        }
    }
}

fn is_valid_css_var(name: &str) -> bool {
    let Some(rest) = name.strip_prefix("--") else {
        return false;
    };
    let b = rest.as_bytes();
    !b.is_empty()
        && b[0].is_ascii_alphabetic()
        && b[1..].iter().all(|c| c.is_ascii_alphanumeric() || *c == b'_' || *c == b'-')
}

pub fn targets(name: &str, pseudo: &str) -> Result<Vec<Target>, ValueError> {
    if name.starts_with("--") {
        if !is_valid_css_var(name) {
            return Err(ValueError::new(
                "CW001",
                format!("\"{name}\" is not a name for a CSS variable."),
                None,
            ));
        }
        let long = Longhand {
            key: Cow::Owned(format!("${}", name[2..].replace('-', "_"))),
            css: CssProps::Owned(name.to_string()),
            kind: Kind::Raw,
            scale: None,
        };
        return Ok(vec![Target {
            name: name.to_string(),
            pseudo: pseudo.to_string(),
            long,
            level: 0,
            special: None,
            dynamic: DynamicSpec::Allow { mode: 2, path: "" },
        }]);
    }
    let Some(found) = property(name) else {
        if let Some(hint) = hint_for(name) {
            return Err(ValueError::new(
                "CW001",
                format!("There is no property \"{name}\". Use \"{hint}\"."),
                Some(hint.to_string()),
            ));
        }
        let (sugg, best) = suggest(name, all_property_names());
        return Err(ValueError::new(
            "CW001",
            format!("There is no property \"{name}\".{sugg}"),
            best,
        ));
    };
    let mut out = Vec::with_capacity(found.longhands.len());
    for long in found.longhands {
        let plain = match long.kind {
            Kind::Color => DynamicSpec::Allow { mode: 0, path: "" },
            Kind::Length => DynamicSpec::Allow {
                mode: 1,
                path: long.scale.map(|s| s.path()).unwrap_or(""),
            },
            Kind::Content => DynamicSpec::Refuse(
                "Put changing text in the element, or in an attribute read with attr().",
            ),
            Kind::Number | Kind::Raw => DynamicSpec::Allow {
                mode: 2,
                path: long.scale.map(|s| s.path()).unwrap_or(""),
            },
        };
        let dynamic = match found.special {
            None => plain,
            Some(Special::Border) => DynamicSpec::Refuse(
                "Choose between known values: on ? \"accent\" : \"line\".",
            ),
            Some(Special::Text) => {
                let part = match long.key.as_ref() {
                    "fontSize" => "size",
                    "lineHeight" => "line",
                    _ => "weight",
                };
                DynamicSpec::Allow { mode: 3, path: part }
            }
            Some(Special::Flex) => DynamicSpec::Refuse(
                "Use grow, shrink and basis for a value that changes.",
            ),
            Some(Special::Animation) => DynamicSpec::Refuse(
                "Choose between known values: busy ? \"spin 1s linear infinite\" : \"none\".",
            ),
            Some(Special::Columns) => DynamicSpec::Allow { mode: 2, path: "" },
            Some(Special::Truncate) => DynamicSpec::Refuse("Write truncate: on ? true : undefined."),
            Some(Special::Container) => DynamicSpec::Refuse("Write container: on ? true : undefined."),
        };
        out.push(Target {
            name: name.to_string(),
            pseudo: pseudo.to_string(),
            long,
            level: found.level,
            special: found.special,
            dynamic,
        });
    }
    Ok(out)
}

/// Exact match to JS `hash(text)` in atoms.ts (UTF-16 code units, 32-bit FNV-1a + extra mix -> base36).
pub fn fnv_hash(text: &str) -> String {
    let mut h: u32 = 0x811c_9dc5;
    for cu in text.encode_utf16() {
        h = (h ^ (cu as u32)).wrapping_mul(0x0100_0193);
    }
    h = (h ^ (h >> 15)).wrapping_mul(0x2c1b_3c6d);
    let final_h = h ^ (h >> 13);
    to_base36(final_h)
}

fn to_base36(mut n: u32) -> String {
    const DIGITS: &[u8; 36] = b"0123456789abcdefghijklmnopqrstuvwxyz";
    if n == 0 {
        return "0".to_string();
    }
    let mut buf = [0u8; 8];
    let mut idx = 8;
    while n > 0 {
        idx -= 1;
        buf[idx] = DIGITS[(n % 36) as usize];
        n /= 36;
    }
    std::str::from_utf8(&buf[idx..]).unwrap_or("0").to_string()
}

fn is_plain_int_str(s: &str) -> bool {
    let rest = s.strip_prefix('-').unwrap_or(s);
    !rest.is_empty() && rest.bytes().all(|b| b.is_ascii_digit())
}

fn is_simple_val_str(s: &str) -> bool {
    let b = s.as_bytes();
    !b.is_empty()
        && b.len() <= 24
        && b[0].is_ascii_alphanumeric()
        && b[1..].iter().all(|c| c.is_ascii_alphanumeric() || *c == b'_' || *c == b'-')
}

fn value_name(value: &StyleVal, css: &str) -> String {
    let text = value.as_display();
    let plain = match value {
        StyleVal::Num(_) => is_plain_int_str(&text),
        _ => is_simple_val_str(&text),
    };
    if plain {
        return text;
    }
    let mut slug = String::new();
    let mut prev_sep = true;
    for ch in text.chars() {
        if ch.is_ascii_alphanumeric() {
            slug.push(ch);
            prev_sep = false;
        } else if !prev_sep {
            slug.push('_');
            prev_sep = true;
        }
    }
    let trimmed = slug.trim_matches('_');
    let short: String = trimmed.chars().take(16).collect();
    format!("{short}_{}", fnv_hash(css))
}

fn push_escaped_class(out: &mut String, class_name: &str) {
    for ch in class_name.chars() {
        if ch.is_ascii_alphanumeric() || ch == '_' || ch == '-' {
            out.push(ch);
        } else {
            out.push('\\');
            out.push(ch);
        }
    }
}

pub fn escape_class(class_name: &str) -> String {
    let mut out = String::with_capacity(class_name.len() + 4);
    push_escaped_class(&mut out, class_name);
    out
}

fn build_atom(
    target: &Target,
    conditions: &[Condition],
    origin: Origin,
    end: &str,
    css: &str,
) -> Atom {
    let prefix = origin.prefix();
    let tkey_pseudo = !target.pseudo.is_empty();
    let mut class_name = String::with_capacity(
        prefix.len() + target.long.key.len() + target.pseudo.len() + end.len() + 16,
    );
    class_name.push_str(prefix);
    if tkey_pseudo {
        class_name.push_str(&target.pseudo[2..]);
        class_name.push('.');
    }
    class_name.push_str(&target.long.key);

    if conditions.is_empty() {
        class_name.push('-');
        class_name.push_str(end);
        let mut rule = String::with_capacity(class_name.len() * 2 + css.len() + 32);
        rule.push('.');
        push_escaped_class(&mut rule, &class_name);
        if origin == Origin::App {
            rule.push_str(":not(#_)");
        } else {
            rule.push('.');
            push_escaped_class(&mut rule, &class_name);
        }
        rule.push_str(&target.pseudo);
        rule.push('{');
        target.long.css.for_each(|i, p| {
            if i > 0 {
                rule.push(';');
            }
            rule.push_str(p);
            rule.push(':');
            rule.push_str(css);
        });
        rule.push('}');
        return Atom {
            class_name,
            order: String::new(),
            at: Vec::new(),
            rule,
        };
    }

    let cond = condition_key(conditions);
    if !cond.is_empty() {
        class_name.push(':');
        class_name.push_str(&cond);
    }
    class_name.push('-');
    class_name.push_str(end);

    let mut sorted: Vec<&Condition> = conditions
        .iter()
        .filter(|c| c.platform.is_none())
        .collect();
    sorted.sort_by(|a, b| a.rank.cmp(&b.rank));

    let mut at: Vec<String> = Vec::new();
    let mut rule = String::with_capacity(class_name.len() * 2 + css.len() + 64);
    for c in &sorted {
        if let Some(ref anc) = c.ancestor {
            rule.push_str(anc);
        }
    }
    rule.push('.');
    push_escaped_class(&mut rule, &class_name);
    if origin == Origin::App {
        rule.push_str(":not(#_)");
    } else {
        rule.push('.');
        push_escaped_class(&mut rule, &class_name);
    }
    for c in &sorted {
        if let Some(ref ps) = c.pseudo {
            rule.push_str(ps);
        }
        if let Some(ref a) = c.at {
            if !at.contains(a) {
                at.push(a.clone());
            }
        }
    }
    rule.push_str(&target.pseudo);
    rule.push('{');
    target.long.css.for_each(|i, p| {
        if i > 0 {
            rule.push(';');
        }
        rule.push_str(p);
        rule.push(':');
        rule.push_str(css);
    });
    rule.push('}');

    Atom {
        class_name,
        order: order_of(conditions),
        at,
        rule,
    }
}

pub fn make_atom(
    target: &Target,
    conditions: &[Condition],
    value: &StyleVal,
    origin: Origin,
    config: &Config,
    extra_keyframes: &BTreeMap<String, String>,
) -> Result<(Atom, String), ValueError> {
    let css = target.css_value(value, config, extra_keyframes)?;
    let end = value_name(value, &css);
    Ok((build_atom(target, conditions, origin, &end, &css), css))
}

fn sanitize_cond_for_var(cond: &str) -> String {
    let mut out = String::with_capacity(cond.len() + 4);
    let bytes = cond.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        let b = bytes[i];
        if matches!(b, b'<' | b'>' | b'=' | b'@') {
            let start = i;
            while i < bytes.len() && matches!(bytes[i], b'<' | b'>' | b'=' | b'@') {
                i += 1;
            }
            let seq = &cond[start..i];
            out.push_str(match seq {
                "@" => "in",
                "<" => "lt",
                ">=" => "ge",
                "@<" => "inlt",
                "@>=" => "inge",
                _ => "_",
            });
        } else if b == b'+' || b == b'/' || b == b'(' || b == b')' || b == b':' || b == b' ' {
            out.push('_');
            i += 1;
        } else {
            out.push(b as char);
            i += 1;
        }
    }
    out
}

pub fn make_dynamic_atom(
    target: &Target,
    conditions: &[Condition],
    origin: Origin,
) -> Result<(Atom, String), ValueError> {
    if let DynamicSpec::Refuse(msg) = target.dynamic {
        return Err(ValueError::new(
            "CW012",
            format!("{} needs a value that is known when the app is built. {msg}", target.name),
            None,
        ));
    }
    let cond = sanitize_cond_for_var(&condition_key(conditions));
    let safe_key: String = target
        .key()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '_' || c == '-' { c } else { '_' })
        .collect();
    let cond_suffix = if cond.is_empty() {
        String::new()
    } else {
        format!("-{cond}")
    };
    let variable = format!(
        "--x-{}{safe_key}{cond_suffix}",
        if origin == Origin::Base { "u-" } else { "" }
    );
    let made = build_atom(target, conditions, origin, "var", &format!("var({variable})"));
    Ok((made, variable))
}

/// Rules for `@property` and `@keyframes` needed by `atom`.
pub fn extras(atom: &Atom, config: &Config, extra_keyframes: &BTreeMap<String, String>) -> Vec<String> {
    let mut out = Vec::new();
    let mut search = atom.rule.as_str();
    while let Some(pos) = search.find("var(--x-") {
        let rest = &search[pos + 4..];
        let end = rest
            .find(|c: char| !(c.is_ascii_alphanumeric() || c == '_' || c == '-'))
            .unwrap_or(rest.len());
        let var_name = &rest[..end];
        if !var_name.is_empty() {
            out.push(format!("@property {var_name}{{syntax:\"*\";inherits:false}}"));
        }
        search = &rest[end..];
    }
    // Match `animation:<name>`
    if let Some(pos) = atom.rule.find("animation:") {
        let rest = &atom.rule[pos + 10..];
        let anim_word: String = rest
            .chars()
            .take_while(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
            .collect();
        if let Some(body) = extra_keyframes.get(&anim_word) {
            out.push(format!("@keyframes {anim_word}{{{body}}}"));
        } else {
            let prefix_dash = format!("{}-", config.prefix);
            if let Some(after_prefix) = anim_word.strip_prefix(&prefix_dash) {
                let mut matches: Vec<&str> = config
                    .keyframe_keys()
                    .into_iter()
                    .filter(|k| after_prefix.starts_with(k))
                    .collect();
                matches.sort_by(|a, b| b.len().cmp(&a.len()));
                if let Some(kf_name) = matches.first() {
                    if let Some(body) = config.keyframe_body(kf_name) {
                        out.push(format!("@keyframes {}-{kf_name}{{{body}}}", config.prefix));
                    }
                }
            }
        }
    }
    out
}

pub fn check_sides<'a>(keys: impl IntoIterator<Item = &'a str>) -> Result<(), ValueError> {
    let all: BTreeSet<&str> = keys.into_iter().collect();
    for &key in &all {
        let (element, side) = match key.rsplit_once('.') {
            Some((el, s)) => (format!("{el}."), s),
            None => (String::new(), key),
        };
        if (side == "left" || side == "right")
            && (all.contains(format!("{element}start").as_str())
                || all.contains(format!("{element}end").as_str()))
        {
            return Err(ValueError::new(
                "CW013",
                format!("\"{side}\" and \"start\" or \"end\" set the same place. Keep start and end, which follow the reading direction."),
                None,
            ));
        }
    }
    Ok(())
}
