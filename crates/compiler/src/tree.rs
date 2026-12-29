//! Decision trees for conditional class names and CSS variables.
//! Mirrors packages/cordwain/src/vite/tree.ts.

use crate::atoms::Atom;
use crate::json;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Test {
    pub text: String,
    pub pure: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Leaf {
    pub atom: Atom,
    pub value: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Tree {
    None,
    Leaf(Leaf),
    Branch {
        test: Test,
        yes: Box<Tree>,
        no: Box<Tree>,
    },
}

pub fn branch(test: Test, yes: Tree, no: Tree) -> Tree {
    let yes = assume(yes, &test, true);
    let no = assume(no, &test, false);
    if same(&yes, &no) {
        yes
    } else {
        Tree::Branch {
            test,
            yes: Box::new(yes),
            no: Box::new(no),
        }
    }
}

fn assume(tree: Tree, test: &Test, answer: bool) -> Tree {
    match tree {
        Tree::Branch { test: t, yes, no } => {
            if test.pure && t.text == test.text {
                assume(if answer { *yes } else { *no }, test, answer)
            } else {
                branch(t, assume(*yes, test, answer), assume(*no, test, answer))
            }
        }
        other => other,
    }
}

fn same(a: &Tree, b: &Tree) -> bool {
    match (a, b) {
        (Tree::None, Tree::None) => true,
        (Tree::Leaf(la), Tree::Leaf(lb)) => {
            la.atom.class_name == lb.atom.class_name && la.value == lb.value
        }
        (
            Tree::Branch { test: ta, yes: ya, no: na },
            Tree::Branch { test: tb, yes: yb, no: nb },
        ) => ta.pure && ta.text == tb.text && same(ya, yb) && same(na, nb),
        _ => false,
    }
}

/// `"a b" + (on ? " c" : " d")`: groups branches by identical test expression.
pub fn class_text(fixed: &[String], trees: &[Tree]) -> String {
    let mut constant: Vec<String> = fixed.to_vec();
    // Preserve insertion order of test groups.
    let mut groups: Vec<(Test, Vec<Tree>, Vec<Tree>)> = Vec::new();
    for tree in trees {
        match tree {
            Tree::None => {}
            Tree::Leaf(leaf) => constant.push(leaf.atom.class_name.clone()),
            Tree::Branch { test, yes, no } => {
                if let Some(g) = groups.iter_mut().find(|(t, _, _)| t.text == test.text) {
                    g.1.push((**yes).clone());
                    g.2.push((**no).clone());
                } else {
                    groups.push((test.clone(), vec![(**yes).clone()], vec![(**no).clone()]));
                }
            }
        }
    }
    let mut parts: Vec<String> = Vec::new();
    if !constant.is_empty() {
        parts.push(json::quote(&constant.join(" ")));
    }
    for (test, yes, no) in groups {
        let a = class_text(&[], &yes);
        let b = class_text(&[], &no);
        if a == b {
            parts.push(a);
        } else {
            parts.push(format!("({} ? {a} : {b})", test.text));
        }
    }
    if parts.is_empty() {
        return "\"\"".to_string();
    }
    let mut out = String::new();
    for (i, p) in parts.iter().enumerate() {
        if i > 0 {
            out.push_str(" + \" \" + ");
        }
        out.push_str(p);
    }
    out
}

pub fn variable_text(tree: &Tree) -> String {
    match tree {
        Tree::None => "undefined".to_string(),
        Tree::Leaf(leaf) => leaf.value.clone().unwrap_or_else(|| "undefined".to_string()),
        Tree::Branch { test, yes, no } => {
            let y = variable_text(yes);
            let n = variable_text(no);
            if y == n {
                y
            } else {
                format!("({} ? {y} : {n})", test.text)
            }
        }
    }
}

pub fn has_value(tree: &Tree) -> bool {
    match tree {
        Tree::None => false,
        Tree::Leaf(leaf) => leaf.value.is_some(),
        Tree::Branch { yes, no, .. } => has_value(yes) || has_value(no),
    }
}

pub fn atoms_in<'a>(tree: &'a Tree, out: &mut Vec<&'a Atom>) {
    match tree {
        Tree::None => {}
        Tree::Leaf(leaf) => out.push(&leaf.atom),
        Tree::Branch { yes, no, .. } => {
            atoms_in(yes, out);
            atoms_in(no, out);
        }
    }
}

pub fn atoms_owned(tree: &Tree) -> Vec<Atom> {
    let mut out = Vec::new();
    collect_owned(tree, &mut out);
    out
}

fn collect_owned(tree: &Tree, out: &mut Vec<Atom>) {
    match tree {
        Tree::None => {}
        Tree::Leaf(leaf) => out.push(leaf.atom.clone()),
        Tree::Branch { yes, no, .. } => {
            collect_owned(yes, out);
            collect_owned(no, out);
        }
    }
}
