//! Deterministic CSS emission matching packages/cordwain/src/style/sheet.ts.

use std::cmp::Ordering;
use std::collections::{BTreeMap, BTreeSet};
use crate::atoms::{extras, Atom};
use crate::config::Config;

pub fn compare_atoms(a: &Atom, b: &Atom) -> Ordering {
    a.order
        .cmp(&b.order)
        .then_with(|| a.at.join(",").cmp(&b.at.join(",")))
        .then_with(|| a.class_name.cmp(&b.class_name))
}

pub fn wrapped(atom: &Atom) -> String {
    atom.at
        .iter()
        .rev()
        .fold(atom.rule.clone(), |css, at| format!("{at}{{{css}}}"))
}

pub fn print(
    atoms: &[Atom],
    config: &Config,
    extra_keyframes: &BTreeMap<String, String>,
) -> Result<String, String> {
    let mut unique: BTreeMap<&str, &Atom> = BTreeMap::new();
    for atom in atoms {
        if let Some(known) = unique.get(atom.class_name.as_str()) {
            if known.rule != atom.rule {
                return Err(format!(
                    "Two styles share the class {}: {} and {}. Please report this.",
                    atom.class_name, known.rule, atom.rule
                ));
            }
        } else {
            unique.insert(atom.class_name.as_str(), atom);
        }
    }
    let mut sorted: Vec<&Atom> = unique.into_values().collect();
    sorted.sort_by(|a, b| compare_atoms(a, b));

    let mut once: BTreeSet<String> = BTreeSet::new();
    for atom in &sorted {
        for ex in extras(atom, config, extra_keyframes) {
            once.insert(ex);
        }
    }
    let mut css = once.into_iter().collect::<Vec<_>>().join("\n");
    let mut open: Vec<String> = Vec::new();
    for atom in sorted {
        if atom.at != open {
            for _ in 0..open.len() {
                css.push('}');
            }
            css.push('\n');
            for at in &atom.at {
                css.push_str(at);
                css.push('{');
            }
            open = atom.at.clone();
        } else {
            css.push('\n');
        }
        css.push_str(&atom.rule);
    }
    for _ in 0..open.len() {
        css.push('}');
    }
    css.push('\n');
    Ok(css.trim_start().to_string())
}

pub fn dev_rules(
    atoms: &[Atom],
    config: &Config,
    extra_keyframes: &BTreeMap<String, String>,
) -> Vec<(String, String)> {
    // Preserve insertion order while deduplicating by CSS string.
    let mut seen: BTreeSet<String> = BTreeSet::new();
    let mut out: Vec<(String, String)> = Vec::new();
    for atom in atoms {
        for ex in extras(atom, config, extra_keyframes) {
            if seen.insert(ex.clone()) {
                out.push((String::new(), ex));
            }
        }
        let css = wrapped(atom);
        if seen.insert(css.clone()) {
            out.push((atom.order.clone(), css));
        }
    }
    out
}
