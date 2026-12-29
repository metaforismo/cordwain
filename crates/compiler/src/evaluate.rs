//! Compile-time constant evaluator, expression follower, purity checker, and external constant lookup.
//! Mirrors packages/cordwain/src/vite/evaluate.ts plus cross-module constant evaluation.

use std::collections::{BTreeMap, BTreeSet};
use oxc_ast::ast::*;
use oxc_span::GetSpan;
use crate::json::Json;
use crate::scope::{slice_span, static_prop_name, strip_ts_and_parens, DeclKind, Scopes};
use crate::value::format_js_number;

pub const MAX_FOLLOW_DEPTH: usize = 20;
pub const MAX_EVAL_DEPTH: usize = 40;

/// Compile-time known JS value. Preserves insertion order for object keys via Vec!
#[derive(Debug, Clone, PartialEq)]
pub enum Known {
    Undefined,
    Null,
    Bool(bool),
    Num(f64),
    Str(String),
    Arr(Vec<Known>),
    Obj(Vec<(String, Known)>),
}

impl Known {
    pub fn is_nothing(&self) -> bool {
        matches!(self, Known::Undefined | Known::Null | Known::Bool(false))
            || matches!(self, Known::Str(s) if s.is_empty())
    }

    pub fn is_truthy(&self) -> bool {
        match self {
            Known::Undefined | Known::Null | Known::Bool(false) => false,
            Known::Bool(true) => true,
            Known::Num(n) => *n != 0.0 && !n.is_nan(),
            Known::Str(s) => !s.is_empty(),
            Known::Arr(_) | Known::Obj(_) => true,
        }
    }

    pub fn to_js_string(&self) -> Option<String> {
        match self {
            Known::Undefined => Some("undefined".to_string()),
            Known::Null => Some("null".to_string()),
            Known::Bool(b) => Some(if *b { "true" } else { "false" }.to_string()),
            Known::Num(n) => Some(format_js_number(*n)),
            Known::Str(s) => Some(s.clone()),
            Known::Arr(_) | Known::Obj(_) => None,
        }
    }

    pub fn from_json(v: &Json) -> Self {
        match v {
            Json::Null => Known::Null,
            Json::Bool(b) => Known::Bool(*b),
            Json::Num(n) => Known::Num(*n),
            Json::Str(s) => Known::Str(s.clone()),
            Json::Arr(a) => Known::Arr(a.iter().map(Known::from_json).collect()),
            Json::Obj(o) => Known::Obj(
                o.iter()
                    .map(|(k, val)| (k.clone(), Known::from_json(val)))
                    .collect(),
            ),
        }
    }

    pub fn to_json(&self) -> Option<Json> {
        match self {
            Known::Undefined => None,
            Known::Null => Some(Json::Null),
            Known::Bool(b) => Some(Json::Bool(*b)),
            Known::Num(n) => {
                if n.is_finite() {
                    Some(Json::Num(*n))
                } else {
                    None
                }
            }
            Known::Str(s) => Some(Json::Str(s.clone())),
            Known::Arr(a) => {
                let mut items = Vec::with_capacity(a.len());
                for item in a {
                    items.push(item.to_json()?);
                }
                Some(Json::Arr(items))
            }
            Known::Obj(entries) => {
                let mut map = BTreeMap::new();
                for (k, v) in entries {
                    if let Some(jv) = v.to_json() {
                        map.insert(k.clone(), jv);
                    }
                }
                Some(Json::Obj(map))
            }
        }
    }

    pub fn get_member(&self, key: &str) -> Option<&Known> {
        let Known::Obj(entries) = self else {
            return None;
        };
        entries.iter().rev().find(|(k, _)| k == key).map(|(_, v)| v)
    }
}

/// External constants provided by the bundler/CLI for imported modules.
/// Map: `specifier -> { exportName -> Known }`.
pub type ExternalConstants = BTreeMap<String, BTreeMap<String, Known>>;

/// Tracks which `(specifier, export_name)` external constants were actually read.
#[derive(Debug, Default)]
pub struct DepTracker {
    pub used: BTreeMap<String, BTreeSet<String>>,
}

impl DepTracker {
    pub fn record(&mut self, specifier: &str, name: &str) {
        self.used
            .entry(specifier.to_string())
            .or_default()
            .insert(name.to_string());
    }
}

pub fn lookup_external<'e>(
    ident: &IdentifierReference<'_>,
    scopes: &Scopes<'_>,
    externals: &'e ExternalConstants,
    deps: &mut DepTracker,
) -> Option<&'e Known> {
    let decl_id = scopes.lookup_span(ident.span.start)?;
    match &scopes.decl(decl_id).kind {
        DeclKind::ImportNamed { specifier, imported } => {
            let val = externals.get(specifier)?.get(imported)?;
            deps.record(specifier, imported);
            Some(val)
        }
        DeclKind::ImportDefault { specifier } => {
            let val = externals.get(specifier)?.get("default")?;
            deps.record(specifier, "default");
            Some(val)
        }
        _ => None,
    }
}

pub fn lookup_external_namespace_member<'e>(
    ident: &IdentifierReference<'_>,
    member: &str,
    scopes: &Scopes<'_>,
    externals: &'e ExternalConstants,
    deps: &mut DepTracker,
) -> Option<&'e Known> {
    let decl_id = scopes.lookup_span(ident.span.start)?;
    match &scopes.decl(decl_id).kind {
        DeclKind::ImportNamespace { specifier } => {
            let val = externals.get(specifier)?.get(member)?;
            deps.record(specifier, member);
            Some(val)
        }
        _ => None,
    }
}

/// Follows `styles.row` through `const` bindings to the AST expression written there.
pub fn follow<'a>(
    mut node: &'a Expression<'a>,
    scopes: &Scopes<'a>,
    externals: &ExternalConstants,
    deps: &mut DepTracker,
    depth: usize,
) -> &'a Expression<'a> {
    node = strip_ts_and_parens(node);
    if depth > MAX_FOLLOW_DEPTH {
        return node;
    }
    match node {
        Expression::Identifier(id) => {
            if let Some(init) = scopes.const_init(id.span.start) {
                return follow(init, scopes, externals, deps, depth + 1);
            }
            node
        }
        Expression::StaticMemberExpression(m) if !m.optional => {
            follow_member(node, &m.object, m.property.name.as_str(), scopes, externals, deps, depth)
        }
        Expression::ComputedMemberExpression(m) if !m.optional => {
            if let Some(key) = evaluate(&m.expression, scopes, externals, deps, &BTreeMap::new(), depth + 1) {
                let key_str = match key {
                    Known::Str(s) => Some(s),
                    Known::Num(n) => Some(format_js_number(n)),
                    _ => None,
                };
                if let Some(k) = key_str {
                    return follow_member(node, &m.object, &k, scopes, externals, deps, depth);
                }
            }
            node
        }
        _ => node,
    }
}

fn follow_member<'a>(
    orig: &'a Expression<'a>,
    object_expr: &'a Expression<'a>,
    key: &str,
    scopes: &Scopes<'a>,
    externals: &ExternalConstants,
    deps: &mut DepTracker,
    depth: usize,
) -> &'a Expression<'a> {
    let object = follow(object_expr, scopes, externals, deps, depth + 1);
    let Expression::ObjectExpression(obj) = object else {
        return orig;
    };
    let mut found: Option<&'a Expression<'a>> = None;
    for p in &obj.properties {
        match p {
            ObjectPropertyKind::ObjectProperty(prop) if prop.kind == PropertyKind::Init && !prop.method => {
                if let Some(name) = static_prop_name(&prop.key) {
                    if name == key {
                        found = Some(&prop.value);
                    }
                } else {
                    return orig;
                }
            }
            _ => return orig,
        }
    }
    match found {
        Some(f) => follow(f, scopes, externals, deps, depth + 1),
        None => orig,
    }
}

/// Evaluates an expression to a compile-time `Known` value, or `None` if unknown.
/// `const_overrides` maps declaration start spans (e.g. `const spin = keyframes(...)`) to known values.
pub fn evaluate<'a>(
    node: &'a Expression<'a>,
    scopes: &Scopes<'a>,
    externals: &ExternalConstants,
    deps: &mut DepTracker,
    const_overrides: &BTreeMap<u32, Known>,
    depth: usize,
) -> Option<Known> {
    let node = strip_ts_and_parens(node);
    if depth > MAX_EVAL_DEPTH {
        return None;
    }
    if let Some(ov) = const_overrides.get(&node.span().start) {
        return Some(ov.clone());
    }
    match node {
        Expression::StringLiteral(s) => Some(Known::Str(s.value.as_str().to_string())),
        Expression::NumericLiteral(n) => Some(Known::Num(n.value)),
        Expression::BooleanLiteral(b) => Some(Known::Bool(b.value)),
        Expression::NullLiteral(_) => Some(Known::Null),
        Expression::Identifier(id) => {
            if id.name.as_str() == "undefined" && scopes.lookup_span(id.span.start).is_none() {
                return Some(Known::Undefined);
            }
            if let Some(ext) = lookup_external(id, scopes, externals, deps) {
                return Some(ext.clone());
            }
            if let Some(init) = scopes.const_init(id.span.start) {
                if let Some(ov) = const_overrides.get(&init.span().start) {
                    return Some(ov.clone());
                }
                return evaluate(init, scopes, externals, deps, const_overrides, depth + 1);
            }
            None
        }
        Expression::ObjectExpression(obj) => {
            let mut out: Vec<(String, Known)> = Vec::new();
            for p in &obj.properties {
                match p {
                    ObjectPropertyKind::SpreadProperty(s) => {
                        let inner = evaluate(&s.argument, scopes, externals, deps, const_overrides, depth + 1)?;
                        match inner {
                            Known::Obj(entries) => {
                                for (k, v) in entries {
                                    upsert_known(&mut out, k, v);
                                }
                            }
                            Known::Undefined | Known::Null | Known::Bool(_) | Known::Num(_) => {}
                            Known::Arr(_) | Known::Str(_) => return None,
                        }
                    }
                    ObjectPropertyKind::ObjectProperty(prop) => {
                        if prop.kind != PropertyKind::Init || prop.method {
                            return None;
                        }
                        let name = if prop.computed {
                            let ke = prop.key.as_expression()?;
                            match evaluate(ke, scopes, externals, deps, const_overrides, depth + 1)? {
                                Known::Str(s) => s,
                                Known::Num(n) => format_js_number(n),
                                _ => return None,
                            }
                        } else {
                            static_prop_name(&prop.key)?
                        };
                        let val = evaluate(&prop.value, scopes, externals, deps, const_overrides, depth + 1)?;
                        upsert_known(&mut out, name, val);
                    }
                }
            }
            Some(Known::Obj(out))
        }
        Expression::UnaryExpression(u) => {
            let inner = evaluate(&u.argument, scopes, externals, deps, const_overrides, depth + 1)?;
            match u.operator {
                UnaryOperator::Void => Some(Known::Undefined),
                UnaryOperator::LogicalNot => Some(Known::Bool(!inner.is_truthy())),
                UnaryOperator::UnaryNegation => match inner {
                    Known::Num(n) => Some(Known::Num(-n)),
                    _ => None,
                },
                UnaryOperator::UnaryPlus => match inner {
                    Known::Num(n) => Some(Known::Num(n)),
                    _ => None,
                },
                _ => None,
            }
        }
        Expression::StaticMemberExpression(m) if !m.optional => {
            if let Expression::Identifier(obj_id) = strip_ts_and_parens(&m.object) {
                if let Some(ext) = lookup_external_namespace_member(
                    obj_id,
                    m.property.name.as_str(),
                    scopes,
                    externals,
                    deps,
                ) {
                    return Some(ext.clone());
                }
            }
            let target = follow(node, scopes, externals, deps, depth);
            if target.span() != node.span() {
                return evaluate(target, scopes, externals, deps, const_overrides, depth + 1);
            }
            // Also support member access on an external/evaluated object constant.
            let obj = evaluate(&m.object, scopes, externals, deps, const_overrides, depth + 1)?;
            obj.get_member(m.property.name.as_str()).cloned()
        }
        Expression::ComputedMemberExpression(m) if !m.optional => {
            let target = follow(node, scopes, externals, deps, depth);
            if target.span() != node.span() {
                return evaluate(target, scopes, externals, deps, const_overrides, depth + 1);
            }
            let key = evaluate(&m.expression, scopes, externals, deps, const_overrides, depth + 1)?;
            let key_str = match key {
                Known::Str(s) => s,
                Known::Num(n) => format_js_number(n),
                _ => return None,
            };
            if let Expression::Identifier(obj_id) = strip_ts_and_parens(&m.object) {
                if let Some(ext) =
                    lookup_external_namespace_member(obj_id, &key_str, scopes, externals, deps)
                {
                    return Some(ext.clone());
                }
            }
            let obj = evaluate(&m.object, scopes, externals, deps, const_overrides, depth + 1)?;
            obj.get_member(&key_str).cloned()
        }
        Expression::TemplateLiteral(t) => {
            let mut text = String::new();
            for (i, q) in t.quasis.iter().enumerate() {
                let s = q
                    .value
                    .cooked
                    .as_ref()
                    .map(|c| c.as_str())
                    .unwrap_or_else(|| q.value.raw.as_str());
                text.push_str(s);
                if let Some(expr) = t.expressions.get(i) {
                    let part = evaluate(expr, scopes, externals, deps, const_overrides, depth + 1)?;
                    text.push_str(&part.to_js_string()?);
                }
            }
            Some(Known::Str(text))
        }
        Expression::ConditionalExpression(c) => {
            let test = evaluate(&c.test, scopes, externals, deps, const_overrides, depth + 1)?;
            evaluate(
                if test.is_truthy() { &c.consequent } else { &c.alternate },
                scopes,
                externals,
                deps,
                const_overrides,
                depth + 1,
            )
        }
        Expression::LogicalExpression(l) => {
            let left = evaluate(&l.left, scopes, externals, deps, const_overrides, depth + 1)?;
            match l.operator {
                LogicalOperator::And => {
                    if left.is_truthy() {
                        evaluate(&l.right, scopes, externals, deps, const_overrides, depth + 1)
                    } else {
                        Some(left)
                    }
                }
                LogicalOperator::Or => {
                    if left.is_truthy() {
                        Some(left)
                    } else {
                        evaluate(&l.right, scopes, externals, deps, const_overrides, depth + 1)
                    }
                }
                LogicalOperator::Coalesce => {
                    if !matches!(left, Known::Null | Known::Undefined) {
                        Some(left)
                    } else {
                        evaluate(&l.right, scopes, externals, deps, const_overrides, depth + 1)
                    }
                }
            }
        }
        Expression::BinaryExpression(b) => {
            let left = evaluate(&b.left, scopes, externals, deps, const_overrides, depth + 1)?;
            let right = evaluate(&b.right, scopes, externals, deps, const_overrides, depth + 1)?;
            match b.operator {
                BinaryOperator::StrictEquality | BinaryOperator::StrictInequality => {
                    if matches!(left, Known::Obj(_) | Known::Arr(_))
                        || matches!(right, Known::Obj(_) | Known::Arr(_))
                    {
                        return None;
                    }
                    let eq = left == right;
                    Some(Known::Bool(eq == (b.operator == BinaryOperator::StrictEquality)))
                }
                BinaryOperator::Addition => {
                    if matches!(left, Known::Str(_)) || matches!(right, Known::Str(_)) {
                        let ls = left.to_js_string()?;
                        let rs = right.to_js_string()?;
                        return Some(Known::Str(format!("{ls}{rs}")));
                    }
                    if let (Known::Num(a), Known::Num(b)) = (left, right) {
                        return Some(Known::Num(a + b));
                    }
                    None
                }
                BinaryOperator::Subtraction => match (left, right) {
                    (Known::Num(a), Known::Num(b)) => Some(Known::Num(a - b)),
                    _ => None,
                },
                BinaryOperator::Multiplication => match (left, right) {
                    (Known::Num(a), Known::Num(b)) => Some(Known::Num(a * b)),
                    _ => None,
                },
                BinaryOperator::Division => match (left, right) {
                    (Known::Num(a), Known::Num(b)) => Some(Known::Num(a / b)),
                    _ => None,
                },
                BinaryOperator::Remainder => match (left, right) {
                    (Known::Num(a), Known::Num(b)) => Some(Known::Num(a % b)),
                    _ => None,
                },
                _ => None,
            }
        }
        _ => None,
    }
}

pub fn upsert_known(entries: &mut Vec<(String, Known)>, key: String, val: Known) {
    if let Some(existing) = entries.iter_mut().find(|(k, _)| k == &key) {
        existing.1 = val;
    } else {
        entries.push((key, val));
    }
}

/// Checks if an expression always produces a boolean value (`!x`, `a === b`, `a < b`, `true`, `false`, `b1 && b2`).
pub fn is_boolean_expr(expr: &Expression<'_>) -> bool {
    let expr = strip_ts_and_parens(expr);
    match expr {
        Expression::BooleanLiteral(_) => true,
        Expression::UnaryExpression(u) => u.operator == UnaryOperator::LogicalNot,
        Expression::LogicalExpression(l)
            if matches!(l.operator, LogicalOperator::And | LogicalOperator::Or) =>
        {
            is_boolean_expr(&l.left) && is_boolean_expr(&l.right)
        }
        Expression::BinaryExpression(b) => matches!(
            b.operator,
            BinaryOperator::LessThan
                | BinaryOperator::GreaterThan
                | BinaryOperator::LessEqualThan
                | BinaryOperator::GreaterEqualThan
                | BinaryOperator::Equality
                | BinaryOperator::Inequality
                | BinaryOperator::StrictEquality
                | BinaryOperator::StrictInequality
        ),
        _ => false,
    }
}

/// Checks if an expression is pure (reading twice gives the same answer and changes nothing).
pub fn is_pure(expr: &Expression<'_>, source: &str, depth: usize) -> bool {
    if depth > 64 {
        return false;
    }
    match expr {
        Expression::BooleanLiteral(_)
        | Expression::NullLiteral(_)
        | Expression::NumericLiteral(_)
        | Expression::BigIntLiteral(_)
        | Expression::StringLiteral(_)
        | Expression::Identifier(_)
        | Expression::ThisExpression(_) => true,
        Expression::ParenthesizedExpression(p) => is_pure(&p.expression, source, depth + 1),
        Expression::TSAsExpression(t) => is_pure(&t.expression, source, depth + 1),
        Expression::TSSatisfiesExpression(t) => is_pure(&t.expression, source, depth + 1),
        Expression::TSNonNullExpression(t) => is_pure(&t.expression, source, depth + 1),
        Expression::TSTypeAssertion(t) => is_pure(&t.expression, source, depth + 1),
        Expression::TemplateLiteral(t) => t.expressions.iter().all(|e| is_pure(e, source, depth + 1)),
        Expression::UnaryExpression(u) => {
            u.operator != UnaryOperator::Delete && is_pure(&u.argument, source, depth + 1)
        }
        Expression::BinaryExpression(b) => {
            is_pure(&b.left, source, depth + 1) && is_pure(&b.right, source, depth + 1)
        }
        Expression::LogicalExpression(l) => {
            is_pure(&l.left, source, depth + 1) && is_pure(&l.right, source, depth + 1)
        }
        Expression::ConditionalExpression(c) => {
            is_pure(&c.test, source, depth + 1)
                && is_pure(&c.consequent, source, depth + 1)
                && is_pure(&c.alternate, source, depth + 1)
        }
        Expression::StaticMemberExpression(m) => is_pure(&m.object, source, depth + 1),
        Expression::ComputedMemberExpression(m) => {
            is_pure(&m.object, source, depth + 1) && is_pure(&m.expression, source, depth + 1)
        }
        Expression::ChainExpression(c) => match &c.expression {
            ChainElement::StaticMemberExpression(m) => is_pure(&m.object, source, depth + 1),
            ChainElement::ComputedMemberExpression(m) => {
                is_pure(&m.object, source, depth + 1) && is_pure(&m.expression, source, depth + 1)
            }
            ChainElement::TSNonNullExpression(t) => is_pure(&t.expression, source, depth + 1),
            _ => false,
        },
        Expression::CallExpression(c) => {
            let callee = slice_span(source, c.callee.span()).trim();
            let pure_fn = matches!(callee, "String" | "Number" | "Boolean")
                || callee
                    .strip_prefix("Math.")
                    .is_some_and(|m| m != "random" && !m.is_empty() && m.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_'));
            pure_fn
                && c.arguments.iter().all(|a| {
                    a.as_expression()
                        .is_some_and(|e| is_pure(e, source, depth + 1))
                })
        }
        _ => false,
    }
}

/// Checks if an expression contains `await` or `yield` (outside nested functions).
pub fn has_await_or_yield(expr: &Expression<'_>, depth: usize) -> bool {
    if depth > 64 {
        return false;
    }
    match expr {
        Expression::AwaitExpression(_) | Expression::YieldExpression(_) => true,
        Expression::FunctionExpression(_) | Expression::ArrowFunctionExpression(_) | Expression::ClassExpression(_) => false,
        Expression::ParenthesizedExpression(p) => has_await_or_yield(&p.expression, depth + 1),
        Expression::TSAsExpression(t) => has_await_or_yield(&t.expression, depth + 1),
        Expression::TSSatisfiesExpression(t) => has_await_or_yield(&t.expression, depth + 1),
        Expression::TSNonNullExpression(t) => has_await_or_yield(&t.expression, depth + 1),
        Expression::TSTypeAssertion(t) => has_await_or_yield(&t.expression, depth + 1),
        Expression::UnaryExpression(u) => has_await_or_yield(&u.argument, depth + 1),
        Expression::BinaryExpression(b) => {
            has_await_or_yield(&b.left, depth + 1) || has_await_or_yield(&b.right, depth + 1)
        }
        Expression::LogicalExpression(l) => {
            has_await_or_yield(&l.left, depth + 1) || has_await_or_yield(&l.right, depth + 1)
        }
        Expression::ConditionalExpression(c) => {
            has_await_or_yield(&c.test, depth + 1)
                || has_await_or_yield(&c.consequent, depth + 1)
                || has_await_or_yield(&c.alternate, depth + 1)
        }
        Expression::CallExpression(c) => {
            has_await_or_yield(&c.callee, depth + 1)
                || c.arguments.iter().any(|a| match a {
                    Argument::SpreadElement(s) => has_await_or_yield(&s.argument, depth + 1),
                    other => other.as_expression().is_some_and(|e| has_await_or_yield(e, depth + 1)),
                })
        }
        Expression::NewExpression(n) => {
            has_await_or_yield(&n.callee, depth + 1)
                || n.arguments.iter().any(|a| match a {
                    Argument::SpreadElement(s) => has_await_or_yield(&s.argument, depth + 1),
                    other => other.as_expression().is_some_and(|e| has_await_or_yield(e, depth + 1)),
                })
        }
        Expression::StaticMemberExpression(m) => has_await_or_yield(&m.object, depth + 1),
        Expression::ComputedMemberExpression(m) => {
            has_await_or_yield(&m.object, depth + 1) || has_await_or_yield(&m.expression, depth + 1)
        }
        Expression::TemplateLiteral(t) => t.expressions.iter().any(|e| has_await_or_yield(e, depth + 1)),
        Expression::ObjectExpression(o) => o.properties.iter().any(|p| match p {
            ObjectPropertyKind::SpreadProperty(s) => has_await_or_yield(&s.argument, depth + 1),
            ObjectPropertyKind::ObjectProperty(prop) => has_await_or_yield(&prop.value, depth + 1),
        }),
        Expression::ArrayExpression(a) => a.elements.iter().any(|el| match el {
            ArrayExpressionElement::SpreadElement(s) => has_await_or_yield(&s.argument, depth + 1),
            ArrayExpressionElement::Elision(_) => false,
            other => other.as_expression().is_some_and(|e| has_await_or_yield(e, depth + 1)),
        }),
        Expression::SequenceExpression(s) => s.expressions.iter().any(|e| has_await_or_yield(e, depth + 1)),
        _ => false,
    }
}
