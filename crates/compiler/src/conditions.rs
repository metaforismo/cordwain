//! Condition definitions, ranking, screen/container queries, and platform keys.

use crate::config::Config;
use crate::diagnostics::suggest;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Condition {
    pub name: String,
    /// Seven-digit rank string so conditions compare lexicographically from weakest to strongest.
    pub rank: String,
    pub pseudo: Option<String>,
    pub ancestor: Option<String>,
    pub at: Option<String>,
    pub platform: Option<String>,
}

const ON: &str = ":not(:disabled,[aria-disabled=true])";

fn fmt_rank(group: u32, value: u32) -> String {
    format!("{:07}", group * 100_000 + value)
}

#[derive(Debug, Clone, Copy)]
struct NamedCond {
    name: &'static str,
    group: u32,
    pseudo: Option<&'static str>,
    ancestor: Option<&'static str>,
    at: Option<&'static str>,
    platform: Option<&'static str>,
}

// Preserves exact original rank numbers for all existing conditions so ordering is byte-for-byte identical:
// i=0..2 -> group 10 + i (10: rtl, 11: light, 12: dark)
// screens/containers -> groups 30..33
// new media/orientation/supports conditions -> groups 35..39
// i=3..16 -> group 40 + i (43: touch, 44: groupHover, 45: hover, 46: within, 47: focus, 48: open,
//   49: selected, 50: checked, 51: press, 52: invalid, 53: disabled, 54: enter, 55: reduced, 56: print)
const NAMED: &[NamedCond] = &[
    NamedCond { name: "rtl", group: 10, pseudo: Some(":where(:dir(rtl))"), ancestor: None, at: None, platform: None },
    NamedCond { name: "light", group: 11, pseudo: None, ancestor: None, at: Some("@container style(--$-scheme:light)"), platform: None },
    NamedCond { name: "dark", group: 12, pseudo: None, ancestor: None, at: Some("@container style(--$-scheme:dark)"), platform: None },
    NamedCond { name: "portrait", group: 35, pseudo: None, ancestor: None, at: Some("@media (orientation:portrait)"), platform: None },
    NamedCond { name: "landscape", group: 36, pseudo: None, ancestor: None, at: Some("@media (orientation:landscape)"), platform: None },
    NamedCond { name: "contrast", group: 37, pseudo: None, ancestor: None, at: Some("@media (prefers-contrast:more)"), platform: None },
    NamedCond { name: "forcedColors", group: 38, pseudo: None, ancestor: None, at: Some("@media (forced-colors:active)"), platform: None },
    NamedCond { name: "touch", group: 43, pseudo: None, ancestor: None, at: Some("@media (pointer:coarse)"), platform: None },
    NamedCond { name: "groupHover", group: 44, pseudo: None, ancestor: Some(":where([data-group]:hover) "), at: Some("@media (hover:hover)"), platform: None },
    NamedCond { name: "peerHover", group: 44, pseudo: None, ancestor: Some(":where([data-peer]:hover ~ ) "), at: Some("@media (hover:hover)"), platform: None },
    NamedCond { name: "peerFocus", group: 44, pseudo: None, ancestor: Some(":where([data-peer]:focus-visible ~ ) "), at: None, platform: None },
    NamedCond { name: "peerChecked", group: 44, pseudo: None, ancestor: Some(":where([data-peer]:checked ~ ) "), at: None, platform: None },
    NamedCond { name: "hover", group: 45, pseudo: Some(":where(:hover:not(:disabled,[aria-disabled=true]))"), ancestor: None, at: Some("@media (hover:hover)"), platform: None },
    NamedCond { name: "within", group: 46, pseudo: Some(":where(:has(:focus-visible))"), ancestor: None, at: None, platform: None },
    NamedCond { name: "focus", group: 47, pseudo: Some(":where(:focus-visible)"), ancestor: None, at: None, platform: None },
    NamedCond { name: "open", group: 48, pseudo: Some(":where([open],:popover-open,[data-open],[aria-expanded=true])"), ancestor: None, at: None, platform: None },
    NamedCond { name: "selected", group: 49, pseudo: Some(":where([aria-selected=true],[aria-pressed=true],[aria-current]:not([aria-current=false]),[data-selected])"), ancestor: None, at: None, platform: None },
    NamedCond { name: "checked", group: 50, pseudo: Some(":where(:checked,[aria-checked=true],[data-checked],:has(:checked))"), ancestor: None, at: None, platform: None },
    NamedCond { name: "press", group: 51, pseudo: Some(":where(:active:not(:disabled,[aria-disabled=true]))"), ancestor: None, at: None, platform: None },
    NamedCond { name: "invalid", group: 52, pseudo: Some(":where([aria-invalid=true],[data-invalid])"), ancestor: None, at: None, platform: None },
    NamedCond { name: "disabled", group: 53, pseudo: Some(":where(:disabled,[aria-disabled=true],:has(>:disabled))"), ancestor: None, at: None, platform: None },
    NamedCond { name: "enter", group: 54, pseudo: None, ancestor: None, at: Some("@starting-style"), platform: None },
    NamedCond { name: "reduced", group: 55, pseudo: None, ancestor: None, at: Some("@media (prefers-reduced-motion:reduce)"), platform: None },
    NamedCond { name: "print", group: 56, pseudo: None, ancestor: None, at: Some("@media print"), platform: None },
    NamedCond { name: "web", group: 5, pseudo: None, ancestor: None, at: None, platform: Some("web") },
    NamedCond { name: "native", group: 5, pseudo: None, ancestor: None, at: None, platform: Some("native") },
    NamedCond { name: "ios", group: 6, pseudo: None, ancestor: None, at: None, platform: Some("ios") },
    NamedCond { name: "android", group: 6, pseudo: None, ancestor: None, at: None, platform: Some("android") },
];

fn is_valid_ident(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 32
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

fn parse_width(name: &str, config: &Config) -> Option<Condition> {
    let (in_container, text) = match name.strip_prefix('@') {
        Some(rest) => (true, rest),
        None => (false, name),
    };
    let (below, px) = if let Some(px) = config.screen(text) {
        (false, px)
    } else if let Some(digits) = text.strip_prefix('<') {
        if digits.is_empty() || digits.len() > 5 || !digits.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        let px: u32 = digits.parse().ok()?;
        (true, px)
    } else if let Some(digits) = text.strip_prefix(">=") {
        if digits.is_empty() || digits.len() > 5 || !digits.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        let px: u32 = digits.parse().ok()?;
        (false, px)
    } else {
        return None;
    };
    let query = if below {
        format!("(width<{px}px)")
    } else {
        format!("(width>={px}px)")
    };
    let group = (if in_container { 32 } else { 30 }) + u32::from(!below);
    let val = if below { 99_999u32.saturating_sub(px) } else { px };
    Some(Condition {
        name: name.to_string(),
        rank: fmt_rank(group, val),
        pseudo: None,
        ancestor: None,
        at: Some(format!("{} {query}", if in_container { "@container" } else { "@media" })),
        platform: None,
    })
}

fn parse_named_group_or_peer(name: &str) -> Option<Condition> {
    if let Some(group_name) = name.strip_prefix("groupHover/") {
        if is_valid_ident(group_name) {
            return Some(Condition {
                name: name.to_string(),
                rank: fmt_rank(44, 1),
                pseudo: None,
                ancestor: Some(format!(":where([data-group=\"{group_name}\"]:hover) ")),
                at: Some("@media (hover:hover)".to_string()),
                platform: None,
            });
        }
    }
    if let Some(group_name) = name.strip_prefix("groupFocus/") {
        if is_valid_ident(group_name) {
            return Some(Condition {
                name: name.to_string(),
                rank: fmt_rank(44, 2),
                pseudo: None,
                ancestor: Some(format!(":where([data-group=\"{group_name}\"]:focus-visible) ")),
                at: None,
                platform: None,
            });
        }
    }
    if let Some(peer_name) = name.strip_prefix("peerHover/") {
        if is_valid_ident(peer_name) {
            return Some(Condition {
                name: name.to_string(),
                rank: fmt_rank(44, 3),
                pseudo: None,
                ancestor: Some(format!(":where([data-peer=\"{peer_name}\"]:hover ~ ) ")),
                at: Some("@media (hover:hover)".to_string()),
                platform: None,
            });
        }
    }
    if let Some(peer_name) = name.strip_prefix("peerChecked/") {
        if is_valid_ident(peer_name) {
            return Some(Condition {
                name: name.to_string(),
                rank: fmt_rank(44, 4),
                pseudo: None,
                ancestor: Some(format!(":where([data-peer=\"{peer_name}\"]:checked ~ ) ")),
                at: None,
                platform: None,
            });
        }
    }
    if let Some(inner) = name.strip_prefix("supports(").and_then(|s| s.strip_suffix(')')) {
        let trimmed = inner.trim();
        if !trimmed.is_empty()
            && trimmed.len() <= 128
            && !trimmed.contains('{')
            && !trimmed.contains('}')
            && !trimmed.contains(';')
            && !trimmed.contains("/*")
            && !trimmed.contains('\\')
        {
            return Some(Condition {
                name: name.to_string(),
                rank: fmt_rank(39, 0),
                pseudo: None,
                ancestor: None,
                at: Some(format!("@supports ({trimmed})")),
                platform: None,
            });
        }
    }
    None
}

pub fn lookup_condition(name: &str, config: &Config) -> Result<Condition, (String, Option<String>)> {
    let _ = ON;
    if let Some(n) = NAMED.iter().find(|c| c.name == name) {
        return Ok(Condition {
            name: n.name.to_string(),
            rank: fmt_rank(n.group, 0),
            pseudo: n.pseudo.map(String::from),
            ancestor: n.ancestor.map(String::from),
            at: n.at.map(|a| a.replace('$', &config.prefix)),
            platform: n.platform.map(String::from),
        });
    }
    if let Some(w) = parse_width(name, config) {
        return Ok(w);
    }
    if let Some(extra) = parse_named_group_or_peer(name) {
        return Ok(extra);
    }
    let mut candidates: Vec<String> = NAMED.iter().map(|c| c.name.to_string()).collect();
    for s in config.screen_keys() {
        candidates.push(s.to_string());
        candidates.push(format!("@{s}"));
    }
    let (hint, best) = suggest(name, candidates.iter().map(String::as_str));
    Err((format!("There is no condition \"{name}\".{hint}"), best))
}

pub fn conditions_of(names: &[String], config: &Config) -> Result<Vec<Condition>, (String, Option<String>)> {
    let mut seen = Vec::with_capacity(names.len());
    let mut out = Vec::with_capacity(names.len());
    for name in names {
        if seen.iter().any(|s| s == name) {
            return Err((format!("The condition \"{name}\" is inside itself."), None));
        }
        seen.push(name.clone());
        out.push(lookup_condition(name, config)?);
    }
    Ok(out)
}

/// Returns true if a condition list applies on the given compilation target ("web" | "native" | "ios" | "android").
pub fn matches_target(conditions: &[Condition], target: &str) -> bool {
    for c in conditions {
        if let Some(ref p) = c.platform {
            match target {
                "web" => {
                    if p != "web" {
                        return false;
                    }
                }
                "native" | "host" => {
                    if p == "web" {
                        return false;
                    }
                }
                "ios" => {
                    if p != "native" && p != "ios" {
                        return false;
                    }
                }
                "android" => {
                    if p != "native" && p != "android" {
                        return false;
                    }
                }
                _ => {}
            }
        }
    }
    true
}

/// Strongest rank first, dot-separated, matching conditions.ts `orderOf`.
pub fn order_of(conditions: &[Condition]) -> String {
    let mut ranks: Vec<&str> = conditions
        .iter()
        .filter(|c| c.platform.is_none())
        .map(|c| c.rank.as_str())
        .collect();
    ranks.sort_unstable();
    ranks.reverse();
    ranks.join(".")
}

/// Sorted condition names joined with '+', matching atoms.ts `conditionKey`.
pub fn condition_key(conditions: &[Condition]) -> String {
    let mut names: Vec<&str> = conditions
        .iter()
        .filter(|c| c.platform.is_none())
        .map(|c| c.name.as_str())
        .collect();
    names.sort_unstable();
    names.join("+")
}
