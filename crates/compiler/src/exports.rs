//! Extracts compile-time constant exports, keyframes, and Cordwain re-exports from a module
//! so bundler plugins and CLI can resolve cross-module constants and track granular dependencies.

use std::collections::BTreeMap;
use oxc_allocator::Allocator;
use oxc_ast::ast::*;
use oxc_parser::Parser;
use crate::atoms::fnv_hash;
use crate::compile::{source_type_for, MAX_SOURCE_BYTES};
use crate::config::Config;
use crate::evaluate::{evaluate, DepTracker, ExternalConstants, Known};
use crate::json::{self, Json};
use crate::scope::{module_export_name, strip_ts_and_parens, DeclKind, Scopes};

#[derive(Debug, Clone)]
pub struct ModuleExports {
    /// Exported compile-time constants (and markers for keyframes / re-exported Cordwain APIs).
    pub constants: BTreeMap<String, Known>,
    /// Re-exported `export * from "..."` specifiers for transitive plugin resolution.
    pub star_reexports: Vec<String>,
}

impl ModuleExports {
    pub fn to_json_string(&self) -> String {
        let mut out = String::from("{\"constants\":{");
        for (i, (k, v)) in self.constants.iter().enumerate() {
            if i > 0 {
                out.push(',');
            }
            json::write_str(&mut out, k);
            out.push(':');
            match v.to_json() {
                Some(jv) => json::write_json(&mut out, &jv),
                None => out.push_str("null"),
            }
        }
        out.push_str("},\"starReexports\":[");
        for (i, s) in self.star_reexports.iter().enumerate() {
            if i > 0 {
                out.push(',');
            }
            json::write_str(&mut out, s);
        }
        out.push_str("]}");
        out
    }
}

pub fn extract_exports(
    source: &str,
    file_name: &str,
    config: &Config,
    sources: &[String],
    externals: &ExternalConstants,
) -> ModuleExports {
    let mut result = ModuleExports {
        constants: BTreeMap::new(),
        star_reexports: Vec::new(),
    };
    if source.len() > MAX_SOURCE_BYTES {
        return result;
    }

    let allocator = Allocator::default();
    let st = source_type_for(file_name);
    let parsed = Parser::new(&allocator, source, st).parse();
    let program = &parsed.program;
    let is_source = |s: &str| sources.iter().any(|x| x == s);
    let scopes = Scopes::build(program, source, &is_source);
    let mut deps = DepTracker::default();
    let mut const_overrides: BTreeMap<u32, Known> = BTreeMap::new();

    // Collect local keyframes calls so `export const spin = keyframes(...)` exports a marker.
    let mut keyframe_meta: BTreeMap<String, (String, String)> = BTreeMap::new();
    for stmt in &program.body {
        let decl = match stmt {
            Statement::VariableDeclaration(v) => Some(v.as_ref()),
            Statement::ExportDeclaration(e) => match &e.declaration {
                Declaration::VariableDeclaration(v) => Some(v.as_ref()),
                _ => None,
            },
            _ => None,
        };
        if let Some(v) = decl {
            for d in &v.declarations {
                if let (BindingPattern::BindingIdentifier(id), Some(init)) = (&d.id, &d.init) {
                    if let Expression::CallExpression(c) = strip_ts_and_parens(init) {
                        if is_keyframes_callee(&c.callee, &scopes, sources) && c.arguments.len() == 1 {
                            if let Some(arg) = c.arguments[0].as_expression() {
                                if let Some(Known::Str(body)) = evaluate(arg, &scopes, externals, &mut deps, &const_overrides, 0) {
                                    let trimmed = body.trim().to_string();
                                    let kf_name = format!("{}-kf-{}", config.prefix, fnv_hash(&trimmed));
                                    const_overrides.insert(c.span.start, Known::Str(kf_name.clone()));
                                    keyframe_meta.insert(id.name.as_str().to_string(), (kf_name, trimmed));
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    for stmt in &program.body {
        match stmt {
            Statement::ExportDeclaration(exp) => {
                if let Declaration::VariableDeclaration(v) = &exp.declaration {
                    if v.kind == VariableDeclarationKind::Const {
                        for d in &v.declarations {
                            if let (BindingPattern::BindingIdentifier(id), Some(init)) = (&d.id, &d.init) {
                                let name = id.name.as_str().to_string();
                                if let Some((kf_name, body)) = keyframe_meta.get(&name) {
                                    result.constants.insert(
                                        name,
                                        Known::Obj(vec![
                                            ("__cordwain_keyframe".to_string(), Known::Str(kf_name.clone())),
                                            ("body".to_string(), Known::Str(body.clone())),
                                        ]),
                                    );
                                    continue;
                                }
                                if let Some(val) = evaluate(init, &scopes, externals, &mut deps, &const_overrides, 0) {
                                    if val.to_json().is_some() {
                                        result.constants.insert(name, val);
                                    }
                                }
                            }
                        }
                    }
                }
            }
            Statement::ExportDefaultDeclaration(exp) => {
                if let Some(expr) = exp.declaration.as_expression() {
                    if let Some(val) = evaluate(expr, &scopes, externals, &mut deps, &const_overrides, 0) {
                        if val.to_json().is_some() {
                            result.constants.insert("default".to_string(), val);
                        }
                    }
                }
            }
            Statement::ExportNamedDeclaration(exp) if exp.export_kind != ImportOrExportKind::Type => {
                for spec in &exp.specifiers {
                    if spec.export_kind == ImportOrExportKind::Type {
                        continue;
                    }
                    let local = module_export_name(&spec.local);
                    let exported = module_export_name(&spec.exported);
                    if let Some((kf_name, body)) = keyframe_meta.get(&local) {
                        result.constants.insert(
                            exported,
                            Known::Obj(vec![
                                ("__cordwain_keyframe".to_string(), Known::Str(kf_name.clone())),
                                ("body".to_string(), Known::Str(body.clone())),
                            ]),
                        );
                        continue;
                    }
                    if let ModuleExportName::IdentifierReference(id) = &spec.local {
                        if let Some(decl_id) = scopes.lookup_span(id.span.start) {
                            match &scopes.decl(decl_id).kind {
                                DeclKind::ImportNamed { specifier, imported }
                                    if sources.iter().any(|s| s == specifier)
                                        && matches!(imported.as_str(), "style" | "baseStyle" | "variants" | "keyframes") =>
                                {
                                    result.constants.insert(
                                        exported,
                                        Known::Obj(vec![(
                                            "__cordwain_reexport".to_string(),
                                            Known::Str(imported.clone()),
                                        )]),
                                    );
                                    continue;
                                }
                                DeclKind::Const { init: Some(init), .. } if !scopes.is_mutated(decl_id) => {
                                    if let Some(val) = evaluate(init, &scopes, externals, &mut deps, &const_overrides, 0) {
                                        if val.to_json().is_some() {
                                            result.constants.insert(exported, val);
                                        }
                                    }
                                }
                                _ => {}
                            }
                        }
                    }
                }
            }
            Statement::ExportFromDeclaration(exp) if exp.export_kind != ImportOrExportKind::Type => {
                let from_spec = exp.source.value.as_str();
                let is_cordwain = sources.iter().any(|s| s == from_spec);
                for spec in &exp.specifiers {
                    if spec.export_kind == ImportOrExportKind::Type {
                        continue;
                    }
                    let local = module_export_name(&spec.local);
                    let exported = module_export_name(&spec.exported);
                    if is_cordwain && matches!(local.as_str(), "style" | "baseStyle" | "variants" | "keyframes") {
                        result.constants.insert(
                            exported,
                            Known::Obj(vec![("__cordwain_reexport".to_string(), Known::Str(local))]),
                        );
                    } else if let Some(ext) = externals.get(from_spec).and_then(|m| m.get(&local)) {
                        result.constants.insert(exported, ext.clone());
                    }
                }
            }
            Statement::ExportAllDeclaration(exp) if exp.export_kind != ImportOrExportKind::Type => {
                let from_spec = exp.source.value.as_str().to_string();
                if sources.iter().any(|s| s == &from_spec) {
                    for api in ["style", "baseStyle", "variants", "keyframes"] {
                        result.constants.insert(
                            api.to_string(),
                            Known::Obj(vec![("__cordwain_reexport".to_string(), Known::Str(api.to_string()))]),
                        );
                    }
                } else {
                    result.star_reexports.push(from_spec);
                }
            }
            _ => {}
        }
    }

    let _ = Json::Null;
    result
}

fn is_keyframes_callee(expr: &Expression<'_>, scopes: &Scopes<'_>, sources: &[String]) -> bool {
    match strip_ts_and_parens(expr) {
        Expression::Identifier(id) => {
            let Some(decl_id) = scopes.lookup_span(id.span.start) else { return false };
            matches!(
                &scopes.decl(decl_id).kind,
                DeclKind::ImportNamed { specifier, imported }
                    if imported == "keyframes" && sources.iter().any(|s| s == specifier)
            )
        }
        Expression::StaticMemberExpression(m) if !m.optional && m.property.name.as_str() == "keyframes" => {
            if let Expression::Identifier(id) = strip_ts_and_parens(&m.object) {
                let Some(decl_id) = scopes.lookup_span(id.span.start) else { return false };
                matches!(
                    &scopes.decl(decl_id).kind,
                    DeclKind::ImportNamespace { specifier } if sources.iter().any(|s| s == specifier)
                )
            } else {
                false
            }
        }
        _ => false,
    }
}
