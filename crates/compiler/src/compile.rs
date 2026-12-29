//! Main Rust compiler for Cordwain styles, variants, and keyframes using oxc_parser.

use std::collections::{BTreeMap, BTreeSet, HashMap};
use oxc_allocator::Allocator;
use oxc_ast::ast::*;
use oxc_parser::Parser;
use oxc_span::{GetSpan, SourceType, Span};

use crate::atoms::{
    check_sides, fnv_hash, make_atom, make_dynamic_atom, targets, Atom, DynamicSpec, Origin, Target,
};
use crate::conditions::{condition_key, conditions_of, matches_target, order_of};
use crate::config::Config;
use crate::diagnostics::{Diagnostic, Fix, LineIndex, Severity};
use crate::edits::{apply_edits, Edit, SourceMap};
use crate::evaluate::{
    evaluate, follow, has_await_or_yield, is_boolean_expr, is_pure, DepTracker,
    ExternalConstants, Known,
};
use crate::ir::{CallIr, EntryIr, KeyframeIr, OverrideIr, SpanLoc, ValueIr};
use crate::json;
use crate::properties::{is_pseudo_element, PSEUDO_ELEMENTS};
use crate::scope::{static_prop_name, strip_ts_and_parens, DeclId, DeclKind, Scopes, MAX_AST_DEPTH};
use crate::sheet::dev_rules;
use crate::tree::{atoms_in, atoms_owned, branch, class_text, has_value, variable_text, Leaf, Test, Tree};
use crate::value::{whole, StyleVal};

pub const MAX_SOURCE_BYTES: usize = 4 * 1024 * 1024;
pub const MAX_OBJECT_PROPS: usize = 256;
pub const MAX_COND_DEPTH: usize = 6;
pub const MAX_MAP_CHOICES: usize = 24;

#[derive(Debug, Clone)]
pub struct CompileOptions<'a> {
    pub config: &'a Config,
    pub sources: &'a [String],
    pub target: &'a str, // "web" | "native" | "ios" | "android"
    pub dev: bool,
    pub source_attributes: bool,
    pub root: &'a str,
    pub helpers_import: &'a str,
    pub insert_import: &'a str,
    pub module_id: &'a str,
    pub emit_code: bool,
    pub emit_map: bool,
    pub emit_ir: bool,
    pub externals: &'a ExternalConstants,
}

impl<'a> CompileOptions<'a> {
    pub fn simple(config: &'a Config, sources: &'a [String], externals: &'a ExternalConstants) -> Self {
        Self {
            config,
            sources,
            target: "web",
            dev: false,
            source_attributes: false,
            root: "",
            helpers_import: "virtual:cordwain/helpers",
            insert_import: "virtual:cordwain/insert",
            module_id: "",
            emit_code: false,
            emit_map: false,
            emit_ir: false,
            externals,
        }
    }
}

#[derive(Debug, Clone)]
pub struct Compilation {
    pub edits: Vec<Edit>,
    /// Edits with UTF-16 offsets (for JS callers that inspect raw edits).
    pub edits_utf16: Vec<Edit>,
    pub atoms: Vec<Atom>,
    pub keyframes: Vec<KeyframeIr>,
    pub diagnostics: Vec<Diagnostic>,
    pub helpers: BTreeSet<&'static str>,
    pub head: usize,
    pub head_utf16: usize,
    pub code: Option<String>,
    pub map: Option<SourceMap>,
    pub calls_ir: Vec<CallIr>,
    pub used_deps: BTreeMap<String, BTreeSet<String>>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ApiKind {
    Style,
    BaseStyle,
    Variants,
    Keyframes,
    Namespace,
}

#[derive(Debug, Clone)]
enum Node {
    Nothing,
    Value(StyleVal),
    Dynamic { text: String, sure: bool },
    If { test: Test, yes: Box<Node>, no: Box<Node> },
    Map(Vec<(String, Located)>),
}

#[derive(Debug, Clone)]
struct Located {
    node: Node,
    span: Span,
    /// Span of the property key (for property/condition typo fixes).
    key_span: Option<Span>,
    /// Span of the value expression (for value typo fixes).
    val_span: Option<Span>,
}

#[derive(Debug, Clone)]
enum Layer {
    Object { entries: Vec<(String, Located)>, span: Span },
    Names(String),
    Other(String),
}

#[derive(Debug, Clone)]
struct Mistake {
    code: &'static str,
    message: String,
    span: Span,
    suggestion: Option<String>,
    fix: Option<(Span, String)>,
}

#[derive(Debug, Clone)]
enum EvalErr {
    Mistake(Mistake),
    Unknown,
}

#[derive(Debug, Clone)]
struct TempVar {
    name: String,
    text: String,
    guard: String,
}

#[derive(Debug, Clone)]
struct Output {
    expression: String,
    class_name: Option<String>,
    parts: Option<(String, Option<String>)>,
    hidden: bool,
}

impl Output {
    fn empty() -> Self {
        Self {
            expression: "({ className: \"\" })".to_string(),
            class_name: Some(String::new()),
            parts: None,
            hidden: false,
        }
    }
}

#[derive(Debug, Clone)]
struct FlatEntry {
    names: Vec<String>,
    value: Located,
}

#[derive(Debug, Clone)]
struct SlotRecord {
    target: Target,
    conditions: Vec<String>,
    tree: Tree,
}

#[derive(Debug, Clone)]
struct ActiveEntryMeta {
    entry_idx: usize,
    layer: usize,
}

pub fn source_type_for(file_name: &str) -> SourceType {
    let lower = file_name.to_ascii_lowercase();
    if lower.ends_with(".tsx") {
        SourceType::tsx()
    } else if lower.ends_with(".ts") || lower.ends_with(".mts") || lower.ends_with(".cts") {
        SourceType::ts()
    } else {
        SourceType::jsx()
    }
}

pub fn compile(source: &str, file_name: &str, opts: &CompileOptions<'_>) -> Compilation {
    let line_index = LineIndex::new(source);
    if source.len() > MAX_SOURCE_BYTES {
        let diag = Diagnostic {
            code: "CW020",
            severity: Severity::Error,
            message: format!("File exceeds maximum compiler input size ({MAX_SOURCE_BYTES} bytes)."),
            start: 0,
            end: 0,
            line: 1,
            column: 1,
            end_line: 1,
            end_column: 1,
            suggestion: None,
            fix: None,
        };
        return Compilation {
            edits: Vec::new(),
            edits_utf16: Vec::new(),
            atoms: Vec::new(),
            keyframes: Vec::new(),
            diagnostics: vec![diag],
            helpers: BTreeSet::new(),
            head: 0,
            head_utf16: 0,
            code: None,
            map: None,
            calls_ir: Vec::new(),
            used_deps: BTreeMap::new(),
        };
    }

    let allocator = Allocator::default();
    let st = source_type_for(file_name);
    let parsed = Parser::new(&allocator, source, st).parse();
    let program = &parsed.program;

    let is_source = |spec: &str| -> bool {
        if opts.sources.iter().any(|s| s == spec) {
            return true;
        }
        // Check if externals marks this specifier as re-exporting cordwain APIs.
        opts.externals.get(spec).is_some_and(|map| {
            map.values().any(|v| {
                v.get_member("__cordwain_reexport").is_some()
            })
        })
    };

    let scopes = Scopes::build(program, source, &is_source);

    // Build map of DeclId -> Cordwain API kind.
    let mut apis: HashMap<DeclId, ApiKind> = HashMap::new();
    let mut extra_keyframes: BTreeMap<String, String> = BTreeMap::new();
    for (spec, exports) in opts.externals {
        for (name, val) in exports {
            if let Some(Known::Str(kf_name)) = val.get_member("__cordwain_keyframe") {
                if let Some(Known::Str(body)) = val.get_member("body") {
                    extra_keyframes.insert(kf_name.clone(), body.clone());
                }
            }
            let _ = (spec, name);
        }
    }

    let mut dep_tracker = DepTracker::default();
    for (id, decl) in scopes.decls.iter().enumerate() {
        match &decl.kind {
            DeclKind::ImportNamed { specifier, imported } => {
                if opts.sources.iter().any(|s| s == specifier) {
                    match imported.as_str() {
                        "style" => { apis.insert(id, ApiKind::Style); }
                        "baseStyle" => { apis.insert(id, ApiKind::BaseStyle); }
                        "variants" => { apis.insert(id, ApiKind::Variants); }
                        "keyframes" => { apis.insert(id, ApiKind::Keyframes); }
                        _ => {}
                    }
                } else if let Some(ext) = opts.externals.get(specifier).and_then(|m| m.get(imported)) {
                    if let Some(Known::Str(kind)) = ext.get_member("__cordwain_reexport") {
                        dep_tracker.record(specifier, imported);
                        match kind.as_str() {
                            "style" => { apis.insert(id, ApiKind::Style); }
                            "baseStyle" => { apis.insert(id, ApiKind::BaseStyle); }
                            "variants" => { apis.insert(id, ApiKind::Variants); }
                            "keyframes" => { apis.insert(id, ApiKind::Keyframes); }
                            _ => {}
                        }
                    }
                }
            }
            DeclKind::ImportNamespace { specifier } => {
                if opts.sources.iter().any(|s| s == specifier)
                    || opts.externals.get(specifier).is_some_and(|m| {
                        m.values().any(|v| v.get_member("__cordwain_reexport").is_some())
                    })
                {
                    apis.insert(id, ApiKind::Namespace);
                }
            }
            _ => {}
        }
    }

    let head = program
        .directives
        .last()
        .map(|d| d.span.end as usize)
        .or_else(|| program.hashbang.as_ref().map(|h| h.span.end as usize))
        .unwrap_or(0);
    let head_utf16 = line_index.byte_to_utf16(head);

    if apis.is_empty() {
        return Compilation {
            edits: Vec::new(),
            edits_utf16: Vec::new(),
            atoms: Vec::new(),
            keyframes: Vec::new(),
            diagnostics: Vec::new(),
            helpers: BTreeSet::new(),
            head,
            head_utf16,
            code: None,
            map: None,
            calls_ir: Vec::new(),
            used_deps: dep_tracker.used,
        };
    }

    let mut compiler = FileCompiler {
        source,
        file_name,
        opts,
        line_index: &line_index,
        scopes: &scopes,
        apis: &apis,
        edits: Vec::new(),
        atoms: Vec::new(),
        keyframes: Vec::new(),
        extra_keyframes,
        const_overrides: BTreeMap::new(),
        diagnostics: Vec::new(),
        helpers: BTreeSet::new(),
        calls_ir: Vec::new(),
        deps: dep_tracker,
        strict: 0,
        temps: Vec::new(),
        guards: Vec::new(),
        counter: 0,
        done: HashMap::new(),
        called_api_spans: BTreeSet::new(),
        dev_source_edits: Vec::new(),
    };

    // Pre-pass: find all `keyframes(...)` calls so `const spin = keyframes(...)` evaluates to its string name everywhere.
    compiler.prescan_keyframes(&program.body, 0);

    // Main pass: walk statements & expressions, compiling `style`, `baseStyle`, `variants`, `keyframes`.
    compiler.visit_stmts(&program.body, 0);

    // Check for uncalled references to `style` / `baseStyle` / `variants` / `keyframes`.
    compiler.check_dangling_api_refs(program);

    compiler.diagnostics.sort_by_key(|d| (d.start, d.code));
    compiler.edits.sort_by_key(|e| (e.start, e.end));

    let edits_utf16: Vec<Edit> = compiler
        .edits
        .iter()
        .map(|e| Edit {
            start: line_index.byte_to_utf16(e.start),
            end: line_index.byte_to_utf16(e.end),
            text: e.text.clone(),
        })
        .collect();

    let (code, map) = if opts.emit_code && !compiler.edits.is_empty() && compiler.diagnostics.is_empty() {
        let mut all_edits = compiler.edits.clone();
        let mut head_code = String::new();
        if !compiler.helpers.is_empty() {
            let names: Vec<String> = compiler
                .helpers
                .iter()
                .map(|h| format!("{h} as __{h}"))
                .collect();
            head_code.push_str(&format!(
                "import {{ {} }} from {}; ",
                names.join(", "),
                json::quote(opts.helpers_import)
            ));
        }
        if opts.dev {
            let rules = dev_rules(&compiler.atoms, opts.config, &compiler.extra_keyframes);
            let mut rules_json = String::from("[");
            for (i, (ord, css)) in rules.iter().enumerate() {
                if i > 0 {
                    rules_json.push(',');
                }
                rules_json.push('[');
                json::write_str(&mut rules_json, ord);
                rules_json.push(',');
                json::write_str(&mut rules_json, css);
                rules_json.push(']');
            }
            rules_json.push(']');
            let mod_id = if opts.module_id.is_empty() {
                file_name
            } else {
                opts.module_id
            };
            head_code.push_str(&format!(
                "import {{ updateModule as __updateModule }} from {}; __updateModule({}, {}); ",
                json::quote(opts.insert_import),
                json::quote(mod_id),
                rules_json
            ));
            if opts.source_attributes {
                all_edits.extend(compiler.dev_source_edits.iter().cloned());
            }
        }
        if !head_code.is_empty() {
            let text = if head > 0 {
                format!(" {head_code}")
            } else {
                head_code
            };
            all_edits.push(Edit { start: head, end: head, text });
        }
        match apply_edits(source, &all_edits, file_name) {
            Ok((out_code, sm)) => (Some(out_code), if opts.emit_map { Some(sm) } else { None }),
            Err(_) => (None, None),
        }
    } else {
        (None, None)
    };

    Compilation {
        edits: compiler.edits,
        edits_utf16,
        atoms: compiler.atoms,
        keyframes: compiler.keyframes,
        diagnostics: compiler.diagnostics,
        helpers: compiler.helpers,
        head,
        head_utf16,
        code,
        map,
        calls_ir: compiler.calls_ir,
        used_deps: compiler.deps.used,
    }
}

struct FileCompiler<'a, 'b> {
    source: &'a str,
    file_name: &'a str,
    opts: &'b CompileOptions<'a>,
    line_index: &'b LineIndex<'a>,
    scopes: &'b Scopes<'a>,
    apis: &'b HashMap<DeclId, ApiKind>,
    edits: Vec<Edit>,
    atoms: Vec<Atom>,
    keyframes: Vec<KeyframeIr>,
    extra_keyframes: BTreeMap<String, String>,
    const_overrides: BTreeMap<u32, Known>,
    diagnostics: Vec<Diagnostic>,
    helpers: BTreeSet<&'static str>,
    calls_ir: Vec<CallIr>,
    deps: DepTracker,
    strict: usize,
    temps: Vec<TempVar>,
    guards: Vec<String>,
    counter: usize,
    done: HashMap<u32, Output>,
    called_api_spans: BTreeSet<u32>,
    dev_source_edits: Vec<Edit>,
}

impl<'a, 'b> FileCompiler<'a, 'b> {
    fn span_loc(&self, span: Span) -> SpanLoc {
        let (start, line, column) = self.line_index.locate(span.start as usize);
        let end = self.line_index.byte_to_utf16(span.end as usize);
        SpanLoc { start, end, line, column }
    }

    fn report_mistake(&mut self, m: Mistake) {
        let (start, line, column) = self.line_index.locate(m.span.start as usize);
        let (end, end_line, end_column) = self.line_index.locate(m.span.end as usize);
        if self.diagnostics.iter().any(|d| d.start == start && d.message == m.message) {
            return;
        }
        let fix = m.fix.map(|(fspan, text)| Fix {
            start: self.line_index.byte_to_utf16(fspan.start as usize),
            end: self.line_index.byte_to_utf16(fspan.end as usize),
            text,
        });
        self.diagnostics.push(Diagnostic {
            code: m.code,
            severity: Severity::Error,
            message: m.message,
            start,
            end,
            line,
            column,
            end_line,
            end_column,
            suggestion: m.suggestion,
            fix,
        });
    }

    fn report(&mut self, code: &'static str, message: String, span: Span) {
        self.report_mistake(Mistake {
            code,
            message,
            span,
            suggestion: None,
            fix: None,
        });
    }

    fn api_of_callee(&self, expr: &Expression<'a>) -> Option<(ApiKind, u32)> {
        match strip_ts_and_parens(expr) {
            Expression::Identifier(id) => {
                let decl_id = self.scopes.lookup_span(id.span.start)?;
                let kind = *self.apis.get(&decl_id)?;
                if kind == ApiKind::Namespace {
                    None
                } else {
                    Some((kind, id.span.start))
                }
            }
            Expression::StaticMemberExpression(m) if !m.optional => {
                if let Expression::Identifier(obj_id) = strip_ts_and_parens(&m.object) {
                    let decl_id = self.scopes.lookup_span(obj_id.span.start)?;
                    if self.apis.get(&decl_id) == Some(&ApiKind::Namespace) {
                        let kind = match m.property.name.as_str() {
                            "style" => ApiKind::Style,
                            "baseStyle" => ApiKind::BaseStyle,
                            "variants" => ApiKind::Variants,
                            "keyframes" => ApiKind::Keyframes,
                            _ => return None,
                        };
                        return Some((kind, obj_id.span.start));
                    }
                }
                None
            }
            _ => None,
        }
    }

    fn origin_of_callee(&self, expr: &Expression<'a>) -> Option<Origin> {
        match self.api_of_callee(expr)?.0 {
            ApiKind::Style => Some(Origin::App),
            ApiKind::BaseStyle => Some(Origin::Base),
            _ => None,
        }
    }

    fn is_style_call(&self, expr: &Expression<'a>) -> bool {
        matches!(expr, Expression::CallExpression(c) if self.origin_of_callee(&c.callee).is_some())
    }

    fn mark_callee_called(&mut self, callee: &Expression<'a>) {
        if let Some((_, span_start)) = self.api_of_callee(callee) {
            self.called_api_spans.insert(span_start);
        }
    }

    // --- Pre-pass for keyframes(...) so `const spin = keyframes(...)` works in animations ---
    fn prescan_keyframes(&mut self, stmts: &'a [Statement<'a>], depth: usize) {
        if depth > MAX_AST_DEPTH {
            return;
        }
        for stmt in stmts {
            match stmt {
                Statement::VariableDeclaration(v) => self.prescan_var_decl(v),
                Statement::ExportDeclaration(e) => {
                    if let Declaration::VariableDeclaration(v) = &e.declaration {
                        self.prescan_var_decl(v);
                    }
                }
                Statement::BlockStatement(b) => self.prescan_keyframes(&b.body, depth + 1),
                _ => {}
            }
        }
    }

    fn prescan_var_decl(&mut self, v: &'a VariableDeclaration<'a>) {
        for d in &v.declarations {
            if let Some(init) = &d.init {
                let bare = strip_ts_and_parens(init);
                if let Expression::CallExpression(call) = bare {
                    if let Some((ApiKind::Keyframes, _)) = self.api_of_callee(&call.callee) {
                        if let Ok((name, body)) = self.eval_keyframes_call(call) {
                            self.const_overrides.insert(call.span.start, Known::Str(name.clone()));
                            self.const_overrides.insert(init.span().start, Known::Str(name.clone()));
                            self.extra_keyframes.insert(name, body);
                        }
                    }
                }
            }
        }
    }

    fn eval_keyframes_call(&mut self, call: &'a CallExpression<'a>) -> Result<(String, String), Mistake> {
        if call.arguments.len() != 1 {
            return Err(Mistake {
                code: "CW021",
                message: "keyframes() takes one argument: an object of stops or a CSS keyframes body.".to_string(),
                span: call.span,
                suggestion: None,
                fix: None,
            });
        }
        let arg = match &call.arguments[0] {
            Argument::SpreadElement(s) => {
                return Err(Mistake {
                    code: "CW021",
                    message: "keyframes() argument cannot be a spread.".to_string(),
                    span: s.span,
                    suggestion: None,
                    fix: None,
                });
            }
            other => other.as_expression().ok_or_else(|| Mistake {
                code: "CW021",
                message: "keyframes() expects an expression.".to_string(),
                span: call.span,
                suggestion: None,
                fix: None,
            })?,
        };
        let Some(known) = evaluate(arg, self.scopes, self.opts.externals, &mut self.deps, &self.const_overrides, 0) else {
            return Err(Mistake {
                code: "CW021",
                message: "keyframes() must be known when the app is built.".to_string(),
                span: arg.span(),
                suggestion: None,
                fix: None,
            });
        };
        let body = match known {
            Known::Str(s) => {
                let trimmed = s.trim();
                if trimmed.is_empty() || trimmed.contains("</") || trimmed.contains("/*") {
                    return Err(Mistake {
                        code: "CW021",
                        message: "keyframes(): invalid CSS keyframes body.".to_string(),
                        span: arg.span(),
                        suggestion: None,
                        fix: None,
                    });
                }
                // Check balanced braces.
                let mut depth = 0i32;
                for ch in trimmed.chars() {
                    if ch == '{' { depth += 1; } else if ch == '}' { depth -= 1; if depth < 0 { break; } }
                }
                if depth != 0 {
                    return Err(Mistake {
                        code: "CW021",
                        message: "keyframes(): unbalanced braces in keyframes body.".to_string(),
                        span: arg.span(),
                        suggestion: None,
                        fix: None,
                    });
                }
                trimmed.to_string()
            }
            Known::Obj(stops) => {
                let mut css = String::new();
                for (stop, props_val) in stops {
                    let stop_trim = stop.trim();
                    if !is_valid_keyframe_stop(stop_trim) {
                        return Err(Mistake {
                            code: "CW021",
                            message: format!("keyframes(): \"{stop}\" is not a valid stop (use from, to, or percentages)."),
                            span: arg.span(),
                            suggestion: None,
                            fix: None,
                        });
                    }
                    let Known::Obj(props) = props_val else {
                        return Err(Mistake {
                            code: "CW021",
                            message: format!("keyframes(): stop \"{stop}\" must be an object of style properties."),
                            span: arg.span(),
                            suggestion: None,
                            fix: None,
                        });
                    };
                    let mut decls = Vec::new();
                    for (prop_name, prop_val) in props {
                        if prop_val.is_nothing() {
                            continue;
                        }
                        let tlist = targets(&prop_name, "").map_err(|e| Mistake {
                            code: e.code,
                            message: e.message,
                            span: arg.span(),
                            suggestion: e.suggestion,
                            fix: None,
                        })?;
                        let sv = match prop_val {
                            Known::Str(s) => StyleVal::Str(s),
                            Known::Num(n) => StyleVal::Num(n),
                            Known::Bool(true) => StyleVal::BoolTrue,
                            _ => {
                                return Err(Mistake {
                                    code: "CW021",
                                    message: format!("keyframes(): invalid value for \"{prop_name}\"."),
                                    span: arg.span(),
                                    suggestion: None,
                                    fix: None,
                                });
                            }
                        };
                        for t in tlist {
                            let val_css = t.css_value(&sv, self.opts.config, &self.extra_keyframes).map_err(|e| Mistake {
                                code: e.code,
                                message: e.message,
                                span: arg.span(),
                                suggestion: e.suggestion,
                                fix: None,
                            })?;
                            for css_prop in &t.long.css {
                                decls.push(format!("{css_prop}:{val_css}"));
                            }
                        }
                    }
                    if !decls.is_empty() {
                        css.push_str(&format!("{stop_trim}{{{}}}", decls.join(";")));
                    }
                }
                css
            }
            _ => {
                return Err(Mistake {
                    code: "CW021",
                    message: "keyframes() expects an object of stops or a CSS string.".to_string(),
                    span: arg.span(),
                    suggestion: None,
                    fix: None,
                });
            }
        };
        let _ = whole;
        let name = format!("{}-kf-{}", self.opts.config.prefix, fnv_hash(&body));
        Ok((name, body))
    }

    fn compile_keyframes_call(&mut self, call: &'a CallExpression<'a>) -> Output {
        self.mark_callee_called(&call.callee);
        match self.eval_keyframes_call(call) {
            Ok((name, body)) => {
                self.extra_keyframes.insert(name.clone(), body.clone());
                self.const_overrides.insert(call.span.start, Known::Str(name.clone()));
                if !self.keyframes.iter().any(|k| k.name == name) {
                    self.keyframes.push(KeyframeIr {
                        name: name.clone(),
                        body: body.clone(),
                        span: self.span_loc(call.span),
                    });
                }
                if self.opts.emit_ir {
                    self.calls_ir.push(CallIr {
                        kind: "keyframes",
                        origin: Origin::App,
                        span: self.span_loc(call.span),
                        entries: Vec::new(),
                    });
                }
                Output {
                    expression: json::quote(&name),
                    class_name: None,
                    parts: None,
                    hidden: false,
                }
            }
            Err(m) => {
                self.report_mistake(m);
                Output {
                    expression: "\"\"".to_string(),
                    class_name: None,
                    parts: None,
                    hidden: false,
                }
            }
        }
    }

    // --- variants(...) compilation ---
    fn compile_variants_call(&mut self, call: &'a CallExpression<'a>) -> Output {
        self.mark_callee_called(&call.callee);
        if call.arguments.len() != 1 {
            self.report("CW022", "variants() takes one configuration object.".to_string(), call.span);
            return Output::empty();
        }
        let Some(arg_expr) = call.arguments[0].as_expression() else {
            self.report("CW022", "variants() argument cannot be a spread.".to_string(), call.arguments[0].span());
            return Output::empty();
        };
        let bare = strip_ts_and_parens(arg_expr);
        let Expression::ObjectExpression(obj) = bare else {
            self.report("CW022", "variants() takes an object literal known when the app is built.".to_string(), arg_expr.span());
            return Output::empty();
        };

        let mut slots: Option<Vec<String>> = None;
        let mut base_expr: Option<&'a Expression<'a>> = None;
        let mut default_map: BTreeMap<String, String> = BTreeMap::new();
        let mut when_expr: Option<&'a Expression<'a>> = None;
        let mut variant_axes: Vec<(String, &'a ObjectExpression<'a>)> = Vec::new();

        for p in &obj.properties {
            let ObjectPropertyKind::ObjectProperty(prop) = p else {
                self.report("CW022", "variants() does not allow spreads at the top level.".to_string(), p.span());
                continue;
            };
            let Some(key) = static_prop_name(&prop.key) else {
                self.report("CW022", "variants() keys must be known when the app is built.".to_string(), prop.key.span());
                continue;
            };
            match key.as_str() {
                "slots" => {
                    if let Expression::ArrayExpression(arr) = strip_ts_and_parens(&prop.value) {
                        let mut s_list = Vec::new();
                        for el in &arr.elements {
                            if let Some(e) = el.as_expression() {
                                if let Some(Known::Str(sn)) = evaluate(e, self.scopes, self.opts.externals, &mut self.deps, &self.const_overrides, 0) {
                                    s_list.push(sn);
                                } else {
                                    self.report("CW022", "variants() slot names must be strings.".to_string(), e.span());
                                }
                            }
                        }
                        slots = Some(s_list);
                    } else {
                        self.report("CW022", "variants() slots must be an array of slot names.".to_string(), prop.value.span());
                    }
                }
                "base" => base_expr = Some(&prop.value),
                "default" => {
                    if let Some(Known::Obj(entries)) = evaluate(&prop.value, self.scopes, self.opts.externals, &mut self.deps, &self.const_overrides, 0) {
                        for (k, v) in entries {
                            if let Some(s) = v.to_js_string() {
                                default_map.insert(k, s);
                            }
                        }
                    } else {
                        self.report("CW022", "variants() default must be a constant object.".to_string(), prop.value.span());
                    }
                }
                "when" => when_expr = Some(&prop.value),
                other => {
                    if let Expression::ObjectExpression(axis_obj) = strip_ts_and_parens(&prop.value) {
                        variant_axes.push((other.to_string(), axis_obj));
                    } else {
                        self.report("CW022", format!("variants(): \"{other}\" must be an object of variant options."), prop.value.span());
                    }
                }
            }
        }

        let mut call_ir_entries = Vec::new();
        self.helpers.insert("merge");

        if let Some(slot_names) = slots {
            // Slotted variants: compile base/axes/when per slot and emit `(__o = {}) => ({ root: __merge(...), ... })`.
            let mut slot_base: BTreeMap<String, String> = BTreeMap::new();
            if let Some(be) = base_expr {
                if let Expression::ObjectExpression(bobj) = strip_ts_and_parens(be) {
                    for p in &bobj.properties {
                        if let ObjectPropertyKind::ObjectProperty(prop) = p {
                            if let Some(sname) = static_prop_name(&prop.key) {
                                if !slot_names.contains(&sname) {
                                    self.report("CW022", format!("variants(): unknown slot \"{sname}\"."), prop.key.span());
                                    continue;
                                }
                                let cn = self.compile_static_style_expr(&prop.value, Origin::App, &mut call_ir_entries);
                                slot_base.insert(sname, cn);
                            }
                        }
                    }
                }
            }

            // Per axis -> per option -> per slot -> className
            let mut axis_maps: Vec<(String, BTreeMap<String, BTreeMap<String, String>>)> = Vec::new();
            for (axis_name, axis_obj) in &variant_axes {
                let mut opt_map: BTreeMap<String, BTreeMap<String, String>> = BTreeMap::new();
                for p in &axis_obj.properties {
                    if let ObjectPropertyKind::ObjectProperty(prop) = p {
                        if let Some(opt_name) = static_prop_name(&prop.key) {
                            let mut per_slot = BTreeMap::new();
                            if let Expression::ObjectExpression(sobj) = strip_ts_and_parens(&prop.value) {
                                for sp in &sobj.properties {
                                    if let ObjectPropertyKind::ObjectProperty(sprop) = sp {
                                        if let Some(sname) = static_prop_name(&sprop.key) {
                                            if !slot_names.contains(&sname) {
                                                self.report("CW022", format!("variants(): unknown slot \"{sname}\"."), sprop.key.span());
                                                continue;
                                            }
                                            let cn = self.compile_static_style_expr(&sprop.value, Origin::App, &mut call_ir_entries);
                                            per_slot.insert(sname, cn);
                                        }
                                    }
                                }
                            }
                            opt_map.insert(opt_name, per_slot);
                        }
                    }
                }
                axis_maps.push((axis_name.clone(), opt_map));
            }

            let mut when_rules: Vec<(Vec<(String, String)>, BTreeMap<String, String>)> = Vec::new();
            if let Some(we) = when_expr {
                if let Expression::ArrayExpression(arr) = strip_ts_and_parens(we) {
                    for el in &arr.elements {
                        if let Some(Expression::ObjectExpression(wobj)) = el.as_expression().map(strip_ts_and_parens) {
                            let mut conds = Vec::new();
                            let mut per_slot = BTreeMap::new();
                            for wp in &wobj.properties {
                                if let ObjectPropertyKind::ObjectProperty(wprop) = wp {
                                    if let Some(wk) = static_prop_name(&wprop.key) {
                                        if wk == "style" {
                                            if let Expression::ObjectExpression(sobj) = strip_ts_and_parens(&wprop.value) {
                                                for sp in &sobj.properties {
                                                    if let ObjectPropertyKind::ObjectProperty(sprop) = sp {
                                                        if let Some(sname) = static_prop_name(&sprop.key) {
                                                            let cn = self.compile_static_style_expr(&sprop.value, Origin::App, &mut call_ir_entries);
                                                            per_slot.insert(sname, cn);
                                                        }
                                                    }
                                                }
                                            }
                                        } else if let Some(v) = evaluate(&wprop.value, self.scopes, self.opts.externals, &mut self.deps, &self.const_overrides, 0)
                                            .and_then(|k| k.to_js_string())
                                        {
                                            conds.push((wk, v));
                                        }
                                    }
                                }
                            }
                            when_rules.push((conds, per_slot));
                        }
                    }
                }
            }

            if self.opts.emit_ir {
                self.calls_ir.push(CallIr {
                    kind: "variants",
                    origin: Origin::App,
                    span: self.span_loc(call.span),
                    entries: call_ir_entries,
                });
            }

            let mut slot_fields = Vec::new();
            for sname in &slot_names {
                let mut args = Vec::new();
                if let Some(b) = slot_base.get(sname) {
                    if !b.is_empty() {
                        args.push(format!("{{ className: {} }}", json::quote(b)));
                    }
                }
                for (axis_name, opt_map) in &axis_maps {
                    let mut entries = Vec::new();
                    for (opt_k, per_slot) in opt_map {
                        if let Some(cn) = per_slot.get(sname) {
                            if !cn.is_empty() {
                                entries.push(format!("{}: {{ className: {} }}", json::quote(opt_k), json::quote(cn)));
                            }
                        }
                    }
                    if !entries.is_empty() {
                        let key_expr = variant_lookup_expr(axis_name, default_map.get(axis_name));
                        args.push(format!("({{ {} }})[{key_expr}]", entries.join(", ")));
                    }
                }
                for (conds, per_slot) in &when_rules {
                    if let Some(cn) = per_slot.get(sname) {
                        if !cn.is_empty() && !conds.is_empty() {
                            let test = conds
                                .iter()
                                .map(|(k, v)| format!("({} === {})", variant_lookup_expr(k, default_map.get(k)), json::quote(v)))
                                .collect::<Vec<_>>()
                                .join(" && ");
                            args.push(format!("({test} && {{ className: {} }})", json::quote(cn)));
                        }
                    }
                }
                let body = if args.is_empty() {
                    "({ className: \"\" })".to_string()
                } else {
                    format!("__merge({})", args.join(", "))
                };
                slot_fields.push(format!("{}: {body}", json::quote(sname)));
            }
            let expr = format!("((__o = {{}}) => ({{ {} }}))", slot_fields.join(", "));
            return Output { expression: expr, class_name: None, parts: None, hidden: false };
        }

        // Non-slotted variants:
        let base_cn = base_expr
            .map(|be| self.compile_static_style_expr(be, Origin::App, &mut call_ir_entries))
            .unwrap_or_default();

        let mut args: Vec<String> = Vec::new();
        if !base_cn.is_empty() {
            args.push(format!("{{ className: {} }}", json::quote(&base_cn)));
        }

        for (axis_name, axis_obj) in &variant_axes {
            let mut entries = Vec::new();
            for p in &axis_obj.properties {
                if let ObjectPropertyKind::ObjectProperty(prop) = p {
                    if let Some(opt_name) = static_prop_name(&prop.key) {
                        let cn = self.compile_static_style_expr(&prop.value, Origin::App, &mut call_ir_entries);
                        if !cn.is_empty() {
                            entries.push(format!("{}: {{ className: {} }}", json::quote(&opt_name), json::quote(&cn)));
                        }
                    }
                }
            }
            if !entries.is_empty() {
                let key_expr = variant_lookup_expr(axis_name, default_map.get(axis_name));
                args.push(format!("({{ {} }})[{key_expr}]", entries.join(", ")));
            }
        }

        if let Some(we) = when_expr {
            if let Expression::ArrayExpression(arr) = strip_ts_and_parens(we) {
                for el in &arr.elements {
                    if let Some(Expression::ObjectExpression(wobj)) = el.as_expression().map(strip_ts_and_parens) {
                        let mut conds = Vec::new();
                        let mut style_cn = String::new();
                        for wp in &wobj.properties {
                            if let ObjectPropertyKind::ObjectProperty(wprop) = wp {
                                if let Some(wk) = static_prop_name(&wprop.key) {
                                    if wk == "style" {
                                        style_cn = self.compile_static_style_expr(&wprop.value, Origin::App, &mut call_ir_entries);
                                    } else if let Some(v) = evaluate(&wprop.value, self.scopes, self.opts.externals, &mut self.deps, &self.const_overrides, 0)
                                        .and_then(|k| k.to_js_string())
                                    {
                                        conds.push((wk, v));
                                    }
                                }
                            }
                        }
                        if !style_cn.is_empty() && !conds.is_empty() {
                            let test = conds
                                .iter()
                                .map(|(k, v)| format!("({} === {})", variant_lookup_expr(k, default_map.get(k)), json::quote(v)))
                                .collect::<Vec<_>>()
                                .join(" && ");
                            args.push(format!("({test} && {{ className: {} }})", json::quote(&style_cn)));
                        }
                    }
                }
            }
        }

        if self.opts.emit_ir {
            self.calls_ir.push(CallIr {
                kind: "variants",
                origin: Origin::App,
                span: self.span_loc(call.span),
                entries: call_ir_entries,
            });
        }

        let expr = if args.is_empty() {
            "((__o = {}) => ({ className: \"\" }))".to_string()
        } else {
            format!("((__o = {{}}) => __merge({}))", args.join(", "))
        };
        Output { expression: expr, class_name: None, parts: None, hidden: false }
    }

    fn compile_static_style_expr(
        &mut self,
        expr: &'a Expression<'a>,
        origin: Origin,
        ir_entries: &mut Vec<EntryIr>,
    ) -> String {
        let layers = match self.layers_of(expr, origin) {
            Ok(l) => l,
            Err(EvalErr::Mistake(m)) => {
                self.report_mistake(m);
                return String::new();
            }
            Err(EvalErr::Unknown) => return String::new(),
        };
        let (names, trees, _vars, entries) = self.group(&layers, origin);
        ir_entries.extend(entries);
        let cn_expr = class_text(&names, &trees);
        if cn_expr.starts_with('"') && cn_expr.ends_with('"') {
            if let Ok(json::Json::Str(s)) = json::parse(&cn_expr) {
                return s;
            }
        }
        String::new()
    }

    // --- Core expression text extraction with inner style calls compiled ---
    fn text_of(&mut self, expr: &'a Expression<'a>) -> String {
        let mut inner_edits: Vec<Edit> = Vec::new();
        self.collect_inner_calls(expr, &mut inner_edits, 0);
        inner_edits.sort_by_key(|e| (e.start, e.end));
        let start = expr.span().start as usize;
        let end = (expr.span().end as usize).min(self.source.len());
        let mut out = String::new();
        let mut from = start;
        for e in inner_edits {
            if e.start >= from && e.end <= end {
                out.push_str(&self.source[from..e.start]);
                out.push_str(&e.text);
                from = e.end;
            }
        }
        if from <= end {
            out.push_str(&self.source[from..end]);
        }
        out
    }

    fn collect_inner_calls(&mut self, expr: &'a Expression<'a>, out: &mut Vec<Edit>, depth: usize) {
        if depth > MAX_AST_DEPTH {
            return;
        }
        if let Expression::CallExpression(c) = expr {
            if let Some((kind, _)) = self.api_of_callee(&c.callee) {
                let compiled = match kind {
                    ApiKind::Style | ApiKind::BaseStyle => self.compile_call(c),
                    ApiKind::Variants => self.compile_variants_call(c),
                    ApiKind::Keyframes => self.compile_keyframes_call(c),
                    ApiKind::Namespace => return,
                };
                out.push(Edit {
                    start: c.span.start as usize,
                    end: c.span.end as usize,
                    text: compiled.expression,
                });
                return;
            }
            self.collect_inner_calls(&c.callee, out, depth + 1);
            for a in &c.arguments {
                match a {
                    Argument::SpreadElement(s) => self.collect_inner_calls(&s.argument, out, depth + 1),
                    other => {
                        if let Some(e) = other.as_expression() {
                            self.collect_inner_calls(e, out, depth + 1);
                        }
                    }
                }
            }
            return;
        }
        match expr {
            Expression::ParenthesizedExpression(p) => self.collect_inner_calls(&p.expression, out, depth + 1),
            Expression::TSAsExpression(t) => self.collect_inner_calls(&t.expression, out, depth + 1),
            Expression::TSSatisfiesExpression(t) => self.collect_inner_calls(&t.expression, out, depth + 1),
            Expression::TSNonNullExpression(t) => self.collect_inner_calls(&t.expression, out, depth + 1),
            Expression::TSTypeAssertion(t) => self.collect_inner_calls(&t.expression, out, depth + 1),
            Expression::UnaryExpression(u) => self.collect_inner_calls(&u.argument, out, depth + 1),
            Expression::BinaryExpression(b) => {
                self.collect_inner_calls(&b.left, out, depth + 1);
                self.collect_inner_calls(&b.right, out, depth + 1);
            }
            Expression::LogicalExpression(l) => {
                self.collect_inner_calls(&l.left, out, depth + 1);
                self.collect_inner_calls(&l.right, out, depth + 1);
            }
            Expression::ConditionalExpression(c) => {
                self.collect_inner_calls(&c.test, out, depth + 1);
                self.collect_inner_calls(&c.consequent, out, depth + 1);
                self.collect_inner_calls(&c.alternate, out, depth + 1);
            }
            Expression::StaticMemberExpression(m) => self.collect_inner_calls(&m.object, out, depth + 1),
            Expression::ComputedMemberExpression(m) => {
                self.collect_inner_calls(&m.object, out, depth + 1);
                self.collect_inner_calls(&m.expression, out, depth + 1);
            }
            Expression::ObjectExpression(o) => {
                for p in &o.properties {
                    match p {
                        ObjectPropertyKind::SpreadProperty(s) => self.collect_inner_calls(&s.argument, out, depth + 1),
                        ObjectPropertyKind::ObjectProperty(prop) => {
                            if prop.computed {
                                if let Some(ke) = prop.key.as_expression() {
                                    self.collect_inner_calls(ke, out, depth + 1);
                                }
                            }
                            self.collect_inner_calls(&prop.value, out, depth + 1);
                        }
                    }
                }
            }
            Expression::ArrayExpression(a) => {
                for el in &a.elements {
                    match el {
                        ArrayExpressionElement::SpreadElement(s) => self.collect_inner_calls(&s.argument, out, depth + 1),
                        ArrayExpressionElement::Elision(_) => {}
                        other => {
                            if let Some(e) = other.as_expression() {
                                self.collect_inner_calls(e, out, depth + 1);
                            }
                        }
                    }
                }
            }
            Expression::TemplateLiteral(t) => {
                for e in &t.expressions {
                    self.collect_inner_calls(e, out, depth + 1);
                }
            }
            Expression::SequenceExpression(s) => {
                for e in &s.expressions {
                    self.collect_inner_calls(e, out, depth + 1);
                }
            }
            _ => {}
        }
    }

    fn under<T>(&mut self, guard: String, run: impl FnOnce(&mut Self) -> T) -> T {
        self.guards.push(guard);
        let res = run(self);
        self.guards.pop();
        res
    }

    fn constant<T>(&mut self, run: impl FnOnce(&mut Self) -> Result<T, EvalErr>) -> Result<Option<T>, Mistake> {
        self.strict += 1;
        let res = run(self);
        self.strict -= 1;
        match res {
            Ok(v) => Ok(Some(v)),
            Err(EvalErr::Unknown) => Ok(None),
            Err(EvalErr::Mistake(m)) => Err(m),
        }
    }

    fn repeatable(&mut self, expr: &'a Expression<'a>) -> Result<Test, EvalErr> {
        if self.strict > 0 {
            return Err(EvalErr::Unknown);
        }
        let inner = strip_ts_and_parens(expr);
        let text = self.text_of(inner);
        if is_pure(inner, self.source, 0) {
            let wrapped = if is_simple_ident_chain(&text) {
                text
            } else {
                format!("({text})")
            };
            return Ok(Test { text: wrapped, pure: true });
        }
        if has_await_or_yield(inner, 0) {
            return Err(EvalErr::Mistake(Mistake {
                code: "CW016",
                message: "await and yield cannot be inside a style. Put the value in a variable above.".to_string(),
                span: expr.span(),
                suggestion: None,
                fix: None,
            }));
        }
        let name = format!("__{}", self.counter);
        self.counter += 1;
        self.temps.push(TempVar {
            name: name.clone(),
            text,
            guard: self.guards.join(" && "),
        });
        Ok(Test { text: name, pure: true })
    }

    fn choices<T>(
        &mut self,
        expr: &'a Expression<'a>,
        mut read: impl FnMut(&mut Self, &'a Expression<'a>) -> Result<T, EvalErr>,
    ) -> Result<Option<Vec<(Test, T)>>, EvalErr> {
        let Expression::ComputedMemberExpression(m) = expr else {
            return Ok(None);
        };
        if m.optional {
            return Ok(None);
        }
        let obj_expr = follow(&m.object, self.scopes, self.opts.externals, &mut self.deps, 0);
        let Expression::ObjectExpression(obj) = obj_expr else {
            return Ok(None);
        };
        if obj.properties.len() > MAX_MAP_CHOICES {
            return Ok(None);
        }
        let mut names: Vec<String> = Vec::with_capacity(obj.properties.len());
        let mut init_exprs: Vec<&'a Expression<'a>> = Vec::with_capacity(obj.properties.len());
        for p in &obj.properties {
            let ObjectPropertyKind::ObjectProperty(prop) = p else {
                return Ok(None);
            };
            if prop.kind != PropertyKind::Init || prop.method {
                return Ok(None);
            }
            let Some(name) = static_prop_name(&prop.key) else {
                return Ok(None);
            };
            if names.contains(&name) {
                return Ok(None);
            }
            names.push(name);
            init_exprs.push(&prop.value);
        }
        let values = self
            .constant(|this| {
                let mut out = Vec::with_capacity(init_exprs.len());
                for e in &init_exprs {
                    out.push(read(this, e)?);
                }
                Ok(out)
            })
            .map_err(EvalErr::Mistake)?;
        let Some(values) = values else {
            return Ok(None);
        };
        let key = self.repeatable(&m.expression)?;
        let mut out = Vec::with_capacity(values.len());
        for (name, val) in names.into_iter().zip(values.into_iter()) {
            out.push((
                Test {
                    text: format!("({} == {})", key.text, json::quote(&name)),
                    pure: true,
                },
                val,
            ));
        }
        Ok(Some(out))
    }

    fn known_to_node(&self, val: Known, span: Span) -> Result<Node, Mistake> {
        match val {
            Known::Undefined | Known::Null | Known::Bool(false) => Ok(Node::Nothing),
            Known::Str(s) if s.is_empty() => Ok(Node::Nothing),
            Known::Arr(_) => Err(Mistake {
                code: "CW008",
                message: "A value cannot be a list.".to_string(),
                span,
                suggestion: None,
                fix: None,
            }),
            Known::Obj(entries) => {
                let mut out = Vec::with_capacity(entries.len());
                for (k, v) in entries {
                    out.push((
                        k,
                        Located {
                            node: self.known_to_node(v, span)?,
                            span,
                            key_span: None,
                            val_span: None,
                        },
                    ));
                }
                Ok(Node::Map(out))
            }
            Known::Bool(true) => Ok(Node::Value(StyleVal::BoolTrue)),
            Known::Num(n) => Ok(Node::Value(StyleVal::Num(n))),
            Known::Str(s) => Ok(Node::Value(StyleVal::Str(s))),
        }
    }

    fn value_of(&mut self, source_expr: &'a Expression<'a>, depth: usize) -> Result<Node, EvalErr> {
        if depth > 64 {
            return Err(EvalErr::Mistake(Mistake {
                code: "CW020",
                message: "Style value expression is nested too deeply.".to_string(),
                span: source_expr.span(),
                suggestion: None,
                fix: None,
            }));
        }
        let own = strip_ts_and_parens(source_expr);
        if let Expression::ObjectExpression(obj) = own {
            return Ok(Node::Map(self.object_of(obj, depth + 1)?));
        }
        if let Some(val) = evaluate(own, self.scopes, self.opts.externals, &mut self.deps, &self.const_overrides, 0) {
            return self.known_to_node(val, source_expr.span()).map_err(EvalErr::Mistake);
        }
        let followed = follow(own, self.scopes, self.opts.externals, &mut self.deps, 0);
        if matches!(followed, Expression::ObjectExpression(_)) {
            return Err(EvalErr::Mistake(Mistake {
                code: "CW014",
                message: "This object holds values only known while the app runs. Write them here.".to_string(),
                span: source_expr.span(),
                suggestion: None,
                fix: None,
            }));
        }
        if matches!(own, Expression::ArrayExpression(_)) {
            return Err(EvalErr::Mistake(Mistake {
                code: "CW008",
                message: "A value cannot be a list.".to_string(),
                span: source_expr.span(),
                suggestion: None,
                fix: None,
            }));
        }
        if let Expression::ConditionalExpression(c) = own {
            if let Some(ans) = evaluate(&c.test, self.scopes, self.opts.externals, &mut self.deps, &self.const_overrides, 0) {
                return self.value_of(if ans.is_truthy() { &c.consequent } else { &c.alternate }, depth + 1);
            }
            let test = self.repeatable(&c.test)?;
            let yes = self.under(test.text.clone(), |t| t.value_of(&c.consequent, depth + 1))?;
            let no = self.under(format!("!{}", test.text), |t| t.value_of(&c.alternate, depth + 1))?;
            return Ok(Node::If { test, yes: Box::new(yes), no: Box::new(no) });
        }
        if let Expression::LogicalExpression(l) = own {
            if l.operator == LogicalOperator::And && is_boolean_expr(&l.left) {
                let test = self.repeatable(&l.left)?;
                let yes = self.under(test.text.clone(), |t| t.value_of(&l.right, depth + 1))?;
                return Ok(Node::If { test, yes: Box::new(yes), no: Box::new(Node::Nothing) });
            }
        }
        if let Some(list) = self.choices(own, |t, e| t.value_of(e, depth + 1))? {
            let folded = list.into_iter().rev().fold(Node::Nothing, |no, (test, yes)| Node::If {
                test,
                yes: Box::new(yes),
                no: Box::new(no),
            });
            return Ok(folded);
        }
        let sure = matches!(own, Expression::TemplateLiteral(t) if t.quasis.iter().any(|q| {
            let s = q.value.cooked.as_ref().map(|c| c.as_str()).unwrap_or_else(|| q.value.raw.as_str());
            !s.trim().is_empty()
        }));
        let text = self.repeatable(own)?.text;
        Ok(Node::Dynamic { text, sure })
    }

    fn object_of(&mut self, obj: &'a ObjectExpression<'a>, depth: usize) -> Result<Vec<(String, Located)>, EvalErr> {
        if obj.properties.len() > MAX_OBJECT_PROPS {
            return Err(EvalErr::Mistake(Mistake {
                code: "CW020",
                message: format!("Style object exceeds maximum property count ({MAX_OBJECT_PROPS})."),
                span: obj.span,
                suggestion: None,
                fix: None,
            }));
        }
        let mut out: Vec<(String, Located)> = Vec::new();
        for p in &obj.properties {
            match p {
                ObjectPropertyKind::SpreadProperty(s) => {
                    let own = strip_ts_and_parens(&s.argument);
                    if let Expression::ObjectExpression(inner_obj) = own {
                        for (k, v) in self.object_of(inner_obj, depth + 1)? {
                            upsert_located(&mut out, k, v);
                        }
                        continue;
                    }
                    if let Some(inner) = evaluate(own, self.scopes, self.opts.externals, &mut self.deps, &self.const_overrides, 0) {
                        if inner.is_nothing() {
                            continue;
                        }
                        let node = self.known_to_node(inner, s.span).map_err(EvalErr::Mistake)?;
                        if let Node::Map(entries) = node {
                            for (k, v) in entries {
                                upsert_located(&mut out, k, v);
                            }
                            continue;
                        }
                    }
                    return Err(EvalErr::Mistake(Mistake {
                        code: "CW011",
                        message: "What is spread here is not known when the app is built. Pass it as another argument: style({ … }, other).".to_string(),
                        span: s.span,
                        suggestion: None,
                        fix: None,
                    }));
                }
                ObjectPropertyKind::ObjectProperty(prop) => {
                    if prop.kind != PropertyKind::Init || prop.method {
                        return Err(EvalErr::Mistake(Mistake {
                            code: "CW011",
                            message: "A style object holds values, not functions.".to_string(),
                            span: prop.span,
                            suggestion: None,
                            fix: None,
                        }));
                    }
                    let name = if prop.computed {
                        let ke = prop.key.as_expression();
                        let evaled = ke.and_then(|e| {
                            evaluate(e, self.scopes, self.opts.externals, &mut self.deps, &self.const_overrides, 0)
                        });
                        match evaled {
                            Some(Known::Str(s)) => Some(s),
                            _ => static_prop_name(&prop.key),
                        }
                    } else {
                        static_prop_name(&prop.key)
                    };
                    let Some(name) = name else {
                        return Err(EvalErr::Mistake(Mistake {
                            code: "CW011",
                            message: "The name of a property or condition has to be known when the app is built.".to_string(),
                            span: if prop.computed { prop.span } else { prop.key.span() },
                            suggestion: None,
                            fix: None,
                        }));
                    };
                    let node = self.value_of(&prop.value, depth + 1)?;
                    let loc = Located {
                        node,
                        span: prop.span,
                        key_span: if !prop.computed && !prop.shorthand { Some(prop.key.span()) } else { None },
                        val_span: Some(prop.value.span()),
                    };
                    upsert_located(&mut out, name, loc);
                }
            }
        }
        Ok(out)
    }

    fn layers_of(&mut self, source_expr: &'a Expression<'a>, origin: Origin) -> Result<Vec<Layer>, EvalErr> {
        let own = strip_ts_and_parens(source_expr);
        let other = |this: &mut Self| -> Result<Vec<Layer>, EvalErr> {
            if this.strict > 0 {
                return Err(EvalErr::Unknown);
            }
            Ok(vec![Layer::Other(this.text_of(own))])
        };

        if let Expression::ObjectExpression(obj) = own {
            let names: Vec<Option<String>> = obj
                .properties
                .iter()
                .map(|p| match p {
                    ObjectPropertyKind::ObjectProperty(prop) => static_prop_name(&prop.key),
                    _ => None,
                })
                .collect();
            let has_cls = names.iter().any(|n| matches!(n.as_deref(), Some("className" | "style")));
            if !has_cls {
                return Ok(vec![Layer::Object {
                    entries: self.object_of(obj, 0)?,
                    span: obj.span,
                }]);
            }
            if obj.properties.len() == 1 && names[0].as_deref() == Some("className") {
                if let ObjectPropertyKind::ObjectProperty(prop) = &obj.properties[0] {
                    if let Some(Known::Str(s)) = evaluate(&prop.value, self.scopes, self.opts.externals, &mut self.deps, &self.const_overrides, 0) {
                        if s.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b' ' | b':' | b'.' | b'-')) {
                            return Ok(vec![Layer::Names(s)]);
                        }
                    }
                }
            }
            return other(self);
        }

        if let Expression::CallExpression(call) = own {
            if let Some(call_origin) = self.origin_of_callee(&call.callee) {
                self.mark_callee_called(&call.callee);
                if call_origin == origin {
                    let mut out = Vec::new();
                    for a in &call.arguments {
                        let expr = self.check_argument(a).map_err(EvalErr::Mistake)?;
                        out.extend(self.layers_of(expr, origin)?);
                    }
                    return Ok(out);
                }
                return other(self);
            }
        }

        if let Some(val) = evaluate(own, self.scopes, self.opts.externals, &mut self.deps, &self.const_overrides, 0) {
            if val.is_nothing() {
                return Ok(Vec::new());
            }
            let node = self.known_to_node(val.clone(), source_expr.span()).map_err(EvalErr::Mistake)?;
            if let Node::Map(entries) = node {
                if entries.iter().any(|(n, _)| n == "className" || n == "style") {
                    return other(self);
                }
                return Ok(vec![Layer::Object { entries, span: source_expr.span() }]);
            }
            let disp = match val {
                Known::Str(s) => json::quote(&s),
                Known::Num(n) => crate::value::format_js_number(n),
                Known::Bool(b) => if b { "true" } else { "false" }.to_string(),
                _ => "value".to_string(),
            };
            return Err(EvalErr::Mistake(Mistake {
                code: "CW014",
                message: format!("{disp} is not a style. Pass an object."),
                span: source_expr.span(),
                suggestion: None,
                fix: None,
            }));
        }

        if let Expression::Identifier(id) = own {
            if let Some(raw_init) = self.scopes.raw_const_init(id.span.start) {
                let raw_bare = strip_ts_and_parens(raw_init);
                if let Expression::ObjectExpression(obj) = raw_bare {
                    let target_now = follow(own, self.scopes, self.opts.externals, &mut self.deps, 0);
                    let has_cls = obj.properties.iter().any(|p| match p {
                        ObjectPropertyKind::ObjectProperty(prop) => {
                            matches!(static_prop_name(&prop.key).as_deref(), Some("className" | "style"))
                        }
                        _ => false,
                    });
                    if target_now.span() == own.span() && !has_cls {
                        return Err(EvalErr::Mistake(Mistake {
                            code: "CW014",
                            message: "This object can change before it gets here. Add `as const` where it is written, or wrap it in style() there.".to_string(),
                            span: source_expr.span(),
                            suggestion: None,
                            fix: None,
                        }));
                    }
                }
            }
        }

        let target = follow(own, self.scopes, self.opts.externals, &mut self.deps, 0);
        if target.span() != own.span() {
            if let Expression::ObjectExpression(obj) = target {
                let has_cls = obj.properties.iter().any(|p| match p {
                    ObjectPropertyKind::ObjectProperty(prop) => {
                        matches!(static_prop_name(&prop.key).as_deref(), Some("className" | "style"))
                    }
                    _ => false,
                });
                if !has_cls {
                    return Err(EvalErr::Mistake(Mistake {
                        code: "CW014",
                        message: "This object holds values only known while the app runs. Wrap it in style() where it is written.".to_string(),
                        span: source_expr.span(),
                        suggestion: None,
                        fix: None,
                    }));
                }
            }
            if self.is_style_call(target) {
                if let Some(const_layers) = self.constant(|t| t.layers_of(target, origin)).map_err(EvalErr::Mistake)? {
                    return Ok(const_layers);
                }
            }
            return other(self);
        }

        if let Expression::ConditionalExpression(c) = own {
            let test = self.repeatable(&c.test)?;
            let yes = self.under(test.text.clone(), |t| t.layers_of(&c.consequent, origin))?;
            let no = self.under(format!("!{}", test.text), |t| t.layers_of(&c.alternate, origin))?;
            return Ok(self.pair(test, yes, no, origin));
        }

        if let Expression::LogicalExpression(l) = own {
            match l.operator {
                LogicalOperator::And => {
                    let test = self.repeatable(&l.left)?;
                    let yes = self.under(test.text.clone(), |t| t.layers_of(&l.right, origin))?;
                    return Ok(self.pair(test, yes, Vec::new(), origin));
                }
                LogicalOperator::Or | LogicalOperator::Coalesce => {
                    let left = self.repeatable(&l.left)?.text;
                    let found = if l.operator == LogicalOperator::Or {
                        left.clone()
                    } else {
                        format!("{left} != null")
                    };
                    let right_layers = self.under(format!("!({found})"), |t| t.layers_of(&l.right, origin))?;
                    let right_expr = self.side(&right_layers, origin);
                    return Ok(vec![Layer::Other(format!("({found} ? {left} : {right_expr})"))]);
                }
            }
        }

        if let Some(list) = self.choices(own, |t, e| t.layers_of(e, origin))? {
            let mut guarded_all = Vec::new();
            let mut all_ok = true;
            for (test, layers) in list {
                for l in layers {
                    if let Some(g) = guard_layer(l, &test, true) {
                        guarded_all.push(g);
                    } else {
                        all_ok = false;
                        break;
                    }
                }
                if !all_ok {
                    break;
                }
            }
            if all_ok {
                return Ok(guarded_all);
            }
        }

        other(self)
    }

    fn pair(&mut self, test: Test, yes: Vec<Layer>, no: Vec<Layer>, origin: Origin) -> Vec<Layer> {
        let mut guarded = Vec::with_capacity(yes.len() + no.len());
        let mut all_ok = true;
        for l in &yes {
            if let Some(g) = guard_layer(l.clone(), &test, true) {
                guarded.push(g);
            } else {
                all_ok = false;
                break;
            }
        }
        if all_ok {
            for l in &no {
                if let Some(g) = guard_layer(l.clone(), &test, false) {
                    guarded.push(g);
                } else {
                    all_ok = false;
                    break;
                }
            }
        }
        if all_ok {
            guarded
        } else {
            let yes_s = self.side(&yes, origin);
            if no.is_empty() {
                vec![Layer::Other(format!("({} && {yes_s})", test.text))]
            } else {
                let no_s = self.side(&no, origin);
                vec![Layer::Other(format!("({} ? {yes_s} : {no_s})", test.text))]
            }
        }
    }

    fn side(&mut self, layers: &[Layer], origin: Origin) -> String {
        if layers.len() == 1 {
            if let Layer::Other(ref t) = layers[0] {
                return t.clone();
            }
        }
        self.emit(layers, origin, &mut Vec::new()).expression
    }

    fn check_argument(&self, arg: &'a Argument<'a>) -> Result<&'a Expression<'a>, Mistake> {
        match arg {
            Argument::SpreadElement(s) => Err(Mistake {
                code: "CW011",
                message: "A list cannot be spread into style(). Pass each style by itself.".to_string(),
                span: s.span,
                suggestion: None,
                fix: None,
            }),
            other => other.as_expression().ok_or_else(|| Mistake {
                code: "CW011",
                message: "Invalid argument to style().".to_string(),
                span: arg.span(),
                suggestion: None,
                fix: None,
            }),
        }
    }

    fn group(
        &mut self,
        layers: &[Layer],
        origin: Origin,
    ) -> (Vec<String>, Vec<Tree>, Vec<(String, Tree)>, Vec<EntryIr>) {
        let mut names: Vec<String> = Vec::new();
        // Preserve insertion order of slots using Vec + index lookup.
        let mut slots: Vec<(String, SlotRecord)> = Vec::new();
        let mut ir_entries: Vec<EntryIr> = Vec::new();
        let mut active_meta: HashMap<String, ActiveEntryMeta> = HashMap::new();

        for (layer_idx, layer) in layers.iter().enumerate() {
            match layer {
                Layer::Names(s) => {
                    for part in s.split_whitespace() {
                        names.push(part.to_string());
                    }
                }
                Layer::Other(_) => {}
                Layer::Object { entries, span: layer_span } => {
                    let mut all: Vec<(Target, Located)> = Vec::new();
                    for (prop_name, loc) in entries {
                        match expand_writes(prop_name, loc) {
                            Ok(list) => all.extend(list),
                            Err(m) => self.report_mistake(m),
                        }
                    }
                    all.sort_by_key(|(t, _)| t.level);
                    for (target, value) in all {
                        if let Err(m) = self.write_slot(
                            &target,
                            &value,
                            origin,
                            layer_idx,
                            &mut slots,
                            &mut ir_entries,
                            &mut active_meta,
                        ) {
                            self.report_mistake(m);
                        }
                    }
                    let active_keys: Vec<String> = slots
                        .iter()
                        .filter(|(_, s)| {
                            let mut a = Vec::new();
                            atoms_in(&s.tree, &mut a);
                            !a.is_empty()
                        })
                        .map(|(_, s)| s.target.key())
                        .collect();
                    if let Err(e) = check_sides(active_keys.iter().map(String::as_str)) {
                        self.report_mistake(Mistake {
                            code: e.code,
                            message: e.message,
                            span: *layer_span,
                            suggestion: e.suggestion,
                            fix: None,
                        });
                    }
                }
            }
        }

        let mut variables: Vec<(String, Tree)> = Vec::new();
        let mut trees: Vec<Tree> = Vec::new();
        for (_, slot) in slots {
            let owned = atoms_owned(&slot.tree);
            self.atoms.extend(owned.iter().cloned());
            if has_value(&slot.tree) {
                if let Some(var_name) = owned.iter().find_map(|a| extract_css_var(&a.rule)) {
                    variables.push((var_name, slot.tree.clone()));
                }
            }
            trees.push(slot.tree);
        }
        (names, trees, variables, ir_entries)
    }

    #[allow(clippy::too_many_arguments)]
    fn write_slot(
        &mut self,
        target: &Target,
        value: &Located,
        origin: Origin,
        layer_idx: usize,
        slots: &mut Vec<(String, SlotRecord)>,
        ir_entries: &mut Vec<EntryIr>,
        active_meta: &mut HashMap<String, ActiveEntryMeta>,
    ) -> Result<(), Mistake> {
        let key = target.key();
        // Preserve insertion order for conditions, starting with base "".
        let mut cond_map: Vec<(String, Vec<String>)> = vec![(String::new(), Vec::new())];
        self.collect_conditions(&value.node, value.span, &mut cond_map)?;
        for (_, slot) in slots.iter() {
            if slot.target.key() == key {
                let conds = conditions_of(&slot.conditions, self.opts.config).map_err(|(msg, best)| Mistake {
                    code: "CW002",
                    message: msg,
                    span: value.span,
                    suggestion: best,
                    fix: None,
                })?;
                let ck = condition_key(&conds);
                upsert_cond_vec(&mut cond_map, ck, slot.conditions.clone());
            }
        }

        let mut next: Vec<(String, SlotRecord)> = Vec::with_capacity(cond_map.len());
        for (cond_name, cond_list) in cond_map {
            let id = format!("{key}|{cond_name}");
            let rest = slots
                .iter()
                .find(|(sid, _)| sid == &id)
                .map(|(_, s)| s.tree.clone())
                .unwrap_or(Tree::None);
            let new_tree = self.place(
                &value.node,
                value,
                target,
                &cond_name,
                &cond_list,
                rest.clone(),
                origin,
            )?;

            if self.opts.emit_ir && new_tree != rest {
                let conds = conditions_of(&cond_list, self.opts.config).unwrap_or_default();
                let reason_is_reset = new_tree == Tree::None;
                if let Some(prev) = active_meta.get(&id) {
                    let reason = if reason_is_reset {
                        "base-reset"
                    } else if prev.layer == layer_idx {
                        "more-specific"
                    } else {
                        "later-argument"
                    };
                    if let Some(prev_entry) = ir_entries.get_mut(prev.entry_idx) {
                        prev_entry.overridden_by = Some(OverrideIr {
                            reason,
                            property: target.name.clone(),
                            layer: layer_idx,
                            span: self.span_loc(value.span),
                        });
                    }
                }
                if let Some(val_ir) = tree_to_value_ir(&new_tree, target, value) {
                    let idx = ir_entries.len();
                    ir_entries.push(EntryIr {
                        property: target.name.clone(),
                        longhand: target.long.key.clone(),
                        css_properties: target.long.css.clone(),
                        pseudo: target.pseudo.clone(),
                        order: order_of(&conds),
                        conditions: conds,
                        origin,
                        level: target.level,
                        layer: layer_idx,
                        value: val_ir,
                        span: self.span_loc(value.span),
                        overridden_by: None,
                    });
                    active_meta.insert(
                        id.clone(),
                        ActiveEntryMeta {
                            entry_idx: idx,
                            layer: layer_idx,
                        },
                    );
                } else {
                    active_meta.remove(&id);
                }
            }

            next.push((
                id,
                SlotRecord {
                    target: target.clone(),
                    conditions: cond_list,
                    tree: new_tree,
                },
            ));
        }

        for (id, slot) in next {
            if let Some(existing) = slots.iter_mut().find(|(sid, _)| sid == &id) {
                existing.1 = slot;
            } else {
                slots.push((id, slot));
            }
        }
        Ok(())
    }

    fn collect_conditions(
        &self,
        node: &Node,
        span: Span,
        out: &mut Vec<(String, Vec<String>)>,
    ) -> Result<(), Mistake> {
        match node {
            Node::If { yes, no, .. } => {
                self.collect_conditions(yes, span, out)?;
                self.collect_conditions(no, span, out)?;
            }
            Node::Map(entries) => {
                let flat = flatten_entries(entries, &[], span)?;
                let keys = unique_cond_keys(&flat, self.opts.config, span)?;
                for (e, k) in flat.into_iter().zip(keys.into_iter()) {
                    upsert_cond_vec(out, k, e.names);
                }
            }
            _ => {}
        }
        Ok(())
    }

    #[allow(clippy::too_many_arguments)]
    fn place(
        &self,
        node: &Node,
        loc: &Located,
        target: &Target,
        name: &str,
        list: &[String],
        rest: Tree,
        origin: Origin,
    ) -> Result<Tree, Mistake> {
        match node {
            Node::Nothing => Ok(rest),
            Node::Value(_) | Node::Dynamic { .. } => {
                self.single(node, loc, target, list, name.is_empty(), rest, origin)
            }
            Node::If { test, yes, no } => {
                let y = self.place(yes, loc, target, name, list, rest.clone(), origin)?;
                let n = self.place(no, loc, target, name, list, rest, origin)?;
                Ok(branch(test.clone(), y, n))
            }
            Node::Map(entries) => {
                let flat = flatten_entries(entries, &[], loc.span)?;
                let keys = unique_cond_keys(&flat, self.opts.config, loc.span)?;
                let base_idx = keys.iter().position(|k| k.is_empty());
                let mine_idx = keys.iter().position(|k| k == name);
                if name.is_empty() {
                    return match base_idx {
                        Some(bi) => self.single(&flat[bi].value.node, &flat[bi].value, target, list, true, rest, origin),
                        None => Ok(rest),
                    };
                }
                let under = match base_idx {
                    Some(bi) => self.single(&flat[bi].value.node, &flat[bi].value, target, &[], false, rest, origin)?,
                    None => rest,
                };
                match mine_idx {
                    Some(mi) => self.single(&flat[mi].value.node, &flat[mi].value, target, list, true, under, origin),
                    None => Ok(under),
                }
            }
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn single(
        &self,
        node: &Node,
        loc: &Located,
        target: &Target,
        list: &[String],
        write: bool,
        rest: Tree,
        origin: Origin,
    ) -> Result<Tree, Mistake> {
        match node {
            Node::Nothing => Ok(rest),
            Node::Map(_) => Err(Mistake {
                code: "CW010",
                message: "Put the choice inside each condition: { hover: on ? a : b }.".to_string(),
                span: loc.span,
                suggestion: None,
                fix: None,
            }),
            Node::If { test, yes, no } => {
                let y = self.single(yes, loc, target, list, write, rest.clone(), origin)?;
                let n = self.single(no, loc, target, list, write, rest, origin)?;
                Ok(branch(test.clone(), y, n))
            }
            Node::Value(v) => {
                if *v == StyleVal::BoolTrue && target.name != "truncate" && target.name != "container" {
                    return Err(Mistake {
                        code: "CW008",
                        message: format!("{}: true is not a value.", target.name),
                        span: loc.span,
                        suggestion: None,
                        fix: None,
                    });
                }
                if !write {
                    return Ok(Tree::None);
                }
                let conds = conditions_of(list, self.opts.config).map_err(|(msg, best)| {
                    let fix = best.as_ref().and_then(|b| loc.key_span.map(|ks| (ks, b.clone())));
                    Mistake { code: "CW002", message: msg, span: loc.span, suggestion: best, fix }
                })?;
                if !matches_target(&conds, self.opts.target) {
                    return Ok(rest);
                }
                let (made, _) = make_atom(target, &conds, v, origin, self.opts.config, &self.extra_keyframes)
                    .map_err(|e| {
                        let fix = e.suggestion.as_ref().and_then(|s| {
                            loc.val_span.map(|vs| {
                                let replacement = if e.code == "CW004" && s.bytes().all(|b| b.is_ascii_digit() || b == b'.' || b == b'-') {
                                    s.clone()
                                } else {
                                    json::quote(s)
                                };
                                (vs, replacement)
                            })
                        });
                        Mistake { code: e.code, message: e.message, span: loc.span, suggestion: e.suggestion, fix }
                    })?;
                Ok(Tree::Leaf(Leaf { atom: made, value: None }))
            }
            Node::Dynamic { text, sure } => {
                let conds = conditions_of(list, self.opts.config).map_err(|(msg, best)| Mistake {
                    code: "CW002",
                    message: msg,
                    span: loc.span,
                    suggestion: best,
                    fix: None,
                })?;
                if !matches_target(&conds, self.opts.target) {
                    return Ok(rest);
                }
                let (made, _) = make_dynamic_atom(target, &conds, origin).map_err(|e| Mistake {
                    code: e.code,
                    message: e.message,
                    span: loc.span,
                    suggestion: e.suggestion,
                    fix: None,
                })?;
                let DynamicSpec::Allow { mode, ref path } = target.dynamic else {
                    return Ok(Tree::None);
                };
                let leaf = if write {
                    Tree::Leaf(Leaf {
                        atom: made,
                        value: Some(format!(
                            "__dyn({text}, {mode}, {}, {})",
                            json::quote(&self.opts.config.prefix),
                            json::quote(path)
                        )),
                    })
                } else {
                    Tree::None
                };
                if *sure {
                    return Ok(leaf);
                }
                let test_txt = if is_simple_ident_chain(text) {
                    format!("({text} || {text} === 0)")
                } else {
                    format!("__is({text})")
                };
                Ok(branch(Test { text: test_txt, pure: true }, leaf, rest))
            }
        }
    }

    fn emit(&mut self, layers: &[Layer], origin: Origin, call_ir_entries: &mut Vec<EntryIr>) -> Output {
        let mut runs: Vec<String> = Vec::new();
        let mut current: Vec<Layer> = Vec::new();
        let mut last: Option<Output> = None;

        let mut flush = |this: &mut Self, current: &mut Vec<Layer>, runs: &mut Vec<String>, last: &mut Option<Output>| {
            if current.is_empty() {
                return;
            }
            let (names, trees, variables, entries) = this.group(current, origin);
            call_ir_entries.extend(entries);
            let cn = class_text(&names, &trees);
            let style_txt = if variables.is_empty() {
                None
            } else {
                let pairs: Vec<String> = variables
                    .iter()
                    .map(|(vname, tree)| format!("{}: {}", json::quote(vname), variable_text(tree)))
                    .collect();
                Some(format!("{{ {} }}", pairs.join(", ")))
            };
            let body = match &style_txt {
                Some(st) => format!("{{ className: {cn}, style: {st} }}"),
                None => format!("{{ className: {cn} }}"),
            };
            let plain_cn = if style_txt.is_none() && is_json_string_literal(&cn) {
                json::parse(&cn).ok().and_then(|j| j.as_str().map(String::from))
            } else {
                None
            };
            *last = Some(Output {
                expression: format!("({body})"),
                class_name: plain_cn,
                parts: Some((cn, style_txt)),
                hidden: false,
            });
            runs.push(body);
            current.clear();
        };

        for layer in layers {
            if let Layer::Other(t) = layer {
                flush(self, &mut current, &mut runs, &mut last);
                runs.push(t.clone());
            } else {
                current.push(layer.clone());
            }
        }
        flush(self, &mut current, &mut runs, &mut last);

        if runs.is_empty() {
            return Output::empty();
        }
        if runs.len() > 1 || last.is_none() {
            Output {
                expression: format!("__merge({})", runs.join(", ")),
                class_name: None,
                parts: None,
                hidden: false,
            }
        } else {
            last.unwrap_or_else(Output::empty)
        }
    }

    fn hoist(&self, out: Output) -> Output {
        if self.temps.is_empty() {
            return out;
        }
        let first = &self.temps[0];
        let uses = out.expression.matches(&first.name).count();
        let q_count = out.expression.matches(" ? ").count();
        if self.temps.len() == 1 && uses == 1 && first.guard.is_empty() && q_count <= 1 {
            let swap = |s: &str| s.replace(&first.name, &format!("({})", first.text));
            return Output {
                expression: swap(&out.expression),
                class_name: out.class_name,
                parts: out.parts.map(|(c, s)| (swap(&c), s.map(|st| swap(&st)))),
                hidden: out.hidden,
            };
        }
        let lines: Vec<String> = self
            .temps
            .iter()
            .map(|t| {
                if t.guard.is_empty() {
                    format!("const {} = ({});", t.name, t.text)
                } else {
                    format!("const {} = {} ? ({}) : undefined;", t.name, t.guard, t.text)
                }
            })
            .collect();
        let hidden = out.parts.as_ref().is_none_or(|(_, s)| s.is_some());
        Output {
            expression: format!("(() => {{ {} return {}; }})()", lines.join(" "), out.expression),
            class_name: None,
            parts: None,
            hidden,
        }
    }

    fn compile_call(&mut self, call: &'a CallExpression<'a>) -> Output {
        if let Some(prev) = self.done.get(&call.span.start) {
            return prev.clone();
        }
        self.mark_callee_called(&call.callee);
        let Some(origin) = self.origin_of_callee(&call.callee) else {
            return Output::empty();
        };

        let outer_temps = std::mem::take(&mut self.temps);
        let outer_guards = std::mem::take(&mut self.guards);
        let outer_strict = self.strict;
        self.strict = 0;

        let mut layers = Vec::new();
        for a in &call.arguments {
            match self.check_argument(a) {
                Ok(expr) => match self.layers_of(expr, origin) {
                    Ok(ls) => layers.extend(ls),
                    Err(EvalErr::Mistake(m)) => self.report_mistake(m),
                    Err(EvalErr::Unknown) => {}
                },
                Err(m) => self.report_mistake(m),
            }
        }
        let mut call_ir_entries = Vec::new();
        let emitted = self.emit(&layers, origin, &mut call_ir_entries);
        let out = self.hoist(emitted);

        self.temps = outer_temps;
        self.guards = outer_guards;
        self.strict = outer_strict;

        if out.expression.contains("__is(") {
            self.helpers.insert("is");
        }
        if out.expression.contains("__dyn(") {
            self.helpers.insert("dyn");
        }
        if out.expression.contains("__merge(") {
            self.helpers.insert("merge");
        }

        if self.opts.emit_ir {
            self.calls_ir.push(CallIr {
                kind: if origin == Origin::App { "style" } else { "baseStyle" },
                origin,
                span: self.span_loc(call.span),
                entries: call_ir_entries,
            });
        }

        self.done.insert(call.span.start, out.clone());
        out
    }

    // --- AST traversal ---
    fn visit_stmts(&mut self, stmts: &'a [Statement<'a>], depth: usize) {
        if depth > MAX_AST_DEPTH {
            return;
        }
        for stmt in stmts {
            self.visit_stmt(stmt, depth + 1);
        }
    }

    fn visit_stmt(&mut self, stmt: &'a Statement<'a>, depth: usize) {
        if depth > MAX_AST_DEPTH {
            return;
        }
        match stmt {
            Statement::BlockStatement(b) => self.visit_stmts(&b.body, depth + 1),
            Statement::ExpressionStatement(e) => self.visit_expr(&e.expression, depth + 1),
            Statement::VariableDeclaration(v) => {
                for d in &v.declarations {
                    if let Some(init) = &d.init {
                        self.visit_expr(init, depth + 1);
                    }
                }
            }
            Statement::ExportDeclaration(e) => match &e.declaration {
                Declaration::VariableDeclaration(v) => {
                    for d in &v.declarations {
                        if let Some(init) = &d.init {
                            self.visit_expr(init, depth + 1);
                        }
                    }
                }
                Declaration::FunctionDeclaration(f) => self.visit_function(f, depth + 1),
                Declaration::ClassDeclaration(c) => self.visit_class(c, depth + 1),
                _ => {}
            },
            Statement::ExportDefaultDeclaration(e) => match &e.declaration {
                ExportDefaultDeclarationKind::FunctionDeclaration(f) => self.visit_function(f, depth + 1),
                ExportDefaultDeclarationKind::ClassDeclaration(c) => self.visit_class(c, depth + 1),
                other => {
                    if let Some(ex) = other.as_expression() {
                        self.visit_expr(ex, depth + 1);
                    }
                }
            },
            Statement::FunctionDeclaration(f) => self.visit_function(f, depth + 1),
            Statement::ClassDeclaration(c) => self.visit_class(c, depth + 1),
            Statement::ReturnStatement(r) => {
                if let Some(a) = &r.argument {
                    self.visit_expr(a, depth + 1);
                }
            }
            Statement::ThrowStatement(t) => self.visit_expr(&t.argument, depth + 1),
            Statement::IfStatement(i) => {
                self.visit_expr(&i.test, depth + 1);
                self.visit_stmt(&i.consequent, depth + 1);
                if let Some(alt) = &i.alternate {
                    self.visit_stmt(alt, depth + 1);
                }
            }
            Statement::SwitchStatement(sw) => {
                self.visit_expr(&sw.discriminant, depth + 1);
                for c in &sw.cases {
                    if let Some(t) = &c.test {
                        self.visit_expr(t, depth + 1);
                    }
                    self.visit_stmts(&c.consequent, depth + 1);
                }
            }
            Statement::ForStatement(f) => {
                if let Some(init) = &f.init {
                    match init {
                        ForStatementInit::VariableDeclaration(v) => {
                            for d in &v.declarations {
                                if let Some(e) = &d.init {
                                    self.visit_expr(e, depth + 1);
                                }
                            }
                        }
                        other => {
                            if let Some(e) = other.as_expression() {
                                self.visit_expr(e, depth + 1);
                            }
                        }
                    }
                }
                if let Some(t) = &f.test { self.visit_expr(t, depth + 1); }
                if let Some(u) = &f.update { self.visit_expr(u, depth + 1); }
                self.visit_stmt(&f.body, depth + 1);
            }
            Statement::ForInStatement(f) => {
                self.visit_expr(&f.right, depth + 1);
                self.visit_stmt(&f.body, depth + 1);
            }
            Statement::ForOfStatement(f) => {
                self.visit_expr(&f.right, depth + 1);
                self.visit_stmt(&f.body, depth + 1);
            }
            Statement::WhileStatement(w) => {
                self.visit_expr(&w.test, depth + 1);
                self.visit_stmt(&w.body, depth + 1);
            }
            Statement::DoWhileStatement(w) => {
                self.visit_stmt(&w.body, depth + 1);
                self.visit_expr(&w.test, depth + 1);
            }
            Statement::TryStatement(t) => {
                self.visit_stmts(&t.block.body, depth + 1);
                if let Some(h) = &t.handler {
                    self.visit_stmts(&h.body.body, depth + 1);
                }
                if let Some(f) = &t.finalizer {
                    self.visit_stmts(&f.body, depth + 1);
                }
            }
            Statement::LabeledStatement(l) => self.visit_stmt(&l.body, depth + 1),
            Statement::WithStatement(w) => {
                self.visit_expr(&w.object, depth + 1);
                self.visit_stmt(&w.body, depth + 1);
            }
            _ => {}
        }
    }

    fn visit_function(&mut self, f: &'a Function<'a>, depth: usize) {
        if depth > MAX_AST_DEPTH { return; }
        for p in &f.params.items {
            if let Some(init) = &p.initializer {
                self.visit_expr(init, depth + 1);
            }
        }
        if let Some(body) = &f.body {
            self.visit_stmts(&body.statements, depth + 1);
        }
    }

    fn visit_class(&mut self, c: &'a Class<'a>, depth: usize) {
        if depth > MAX_AST_DEPTH { return; }
        if let Some(h) = &c.heritage {
            self.visit_expr(&h.expression, depth + 1);
        }
        for el in &c.body.body {
            match el {
                ClassElement::StaticBlock(sb) => self.visit_stmts(&sb.body, depth + 1),
                ClassElement::MethodDefinition(m) => self.visit_function(&m.value, depth + 1),
                ClassElement::PropertyDefinition(p) => {
                    if let Some(v) = &p.value {
                        self.visit_expr(v, depth + 1);
                    }
                }
                _ => {}
            }
        }
    }

    fn visit_expr(&mut self, expr: &'a Expression<'a>, depth: usize) {
        if depth > MAX_AST_DEPTH {
            return;
        }
        if let Expression::CallExpression(c) = expr {
            if let Some((kind, _)) = self.api_of_callee(&c.callee) {
                let out = match kind {
                    ApiKind::Style | ApiKind::BaseStyle => self.compile_call(c),
                    ApiKind::Variants => self.compile_variants_call(c),
                    ApiKind::Keyframes => self.compile_keyframes_call(c),
                    ApiKind::Namespace => return,
                };
                self.edits.push(Edit {
                    start: c.span.start as usize,
                    end: c.span.end as usize,
                    text: out.expression,
                });
                return;
            }
            self.visit_expr(&c.callee, depth + 1);
            for a in &c.arguments {
                match a {
                    Argument::SpreadElement(s) => self.visit_expr(&s.argument, depth + 1),
                    other => {
                        if let Some(e) = other.as_expression() {
                            self.visit_expr(e, depth + 1);
                        }
                    }
                }
            }
            return;
        }
        match expr {
            Expression::JSXElement(el) => self.visit_jsx_element(el, depth + 1),
            Expression::JSXFragment(f) => {
                for ch in &f.children {
                    self.visit_jsx_child(ch, depth + 1);
                }
            }
            Expression::FunctionExpression(f) => self.visit_function(f, depth + 1),
            Expression::ArrowFunctionExpression(a) => {
                for p in &a.params.items {
                    if let Some(init) = &p.initializer {
                        self.visit_expr(init, depth + 1);
                    }
                }
                match &a.body {
                    ArrowFunctionBody::FunctionBody(b) => self.visit_stmts(&b.statements, depth + 1),
                    other => {
                        if let Some(e) = other.as_expression() {
                            self.visit_expr(e, depth + 1);
                        }
                    }
                }
            }
            Expression::ClassExpression(c) => self.visit_class(c, depth + 1),
            Expression::ParenthesizedExpression(p) => self.visit_expr(&p.expression, depth + 1),
            Expression::TSAsExpression(t) => self.visit_expr(&t.expression, depth + 1),
            Expression::TSSatisfiesExpression(t) => self.visit_expr(&t.expression, depth + 1),
            Expression::TSNonNullExpression(t) => self.visit_expr(&t.expression, depth + 1),
            Expression::TSTypeAssertion(t) => self.visit_expr(&t.expression, depth + 1),
            Expression::UnaryExpression(u) => self.visit_expr(&u.argument, depth + 1),
            Expression::BinaryExpression(b) => {
                self.visit_expr(&b.left, depth + 1);
                self.visit_expr(&b.right, depth + 1);
            }
            Expression::LogicalExpression(l) => {
                self.visit_expr(&l.left, depth + 1);
                self.visit_expr(&l.right, depth + 1);
            }
            Expression::ConditionalExpression(c) => {
                self.visit_expr(&c.test, depth + 1);
                self.visit_expr(&c.consequent, depth + 1);
                self.visit_expr(&c.alternate, depth + 1);
            }
            Expression::AssignmentExpression(a) => self.visit_expr(&a.right, depth + 1),
            Expression::SequenceExpression(s) => {
                for e in &s.expressions { self.visit_expr(e, depth + 1); }
            }
            Expression::StaticMemberExpression(m) => self.visit_expr(&m.object, depth + 1),
            Expression::ComputedMemberExpression(m) => {
                self.visit_expr(&m.object, depth + 1);
                self.visit_expr(&m.expression, depth + 1);
            }
            Expression::NewExpression(n) => {
                self.visit_expr(&n.callee, depth + 1);
                for a in &n.arguments {
                    match a {
                        Argument::SpreadElement(s) => self.visit_expr(&s.argument, depth + 1),
                        other => if let Some(e) = other.as_expression() { self.visit_expr(e, depth + 1); },
                    }
                }
            }
            Expression::ObjectExpression(o) => {
                for p in &o.properties {
                    match p {
                        ObjectPropertyKind::SpreadProperty(s) => self.visit_expr(&s.argument, depth + 1),
                        ObjectPropertyKind::ObjectProperty(prop) => {
                            if prop.computed {
                                if let Some(ke) = prop.key.as_expression() { self.visit_expr(ke, depth + 1); }
                            }
                            self.visit_expr(&prop.value, depth + 1);
                        }
                    }
                }
            }
            Expression::ArrayExpression(a) => {
                for el in &a.elements {
                    match el {
                        ArrayExpressionElement::SpreadElement(s) => self.visit_expr(&s.argument, depth + 1),
                        ArrayExpressionElement::Elision(_) => {}
                        other => if let Some(e) = other.as_expression() { self.visit_expr(e, depth + 1); },
                    }
                }
            }
            Expression::TemplateLiteral(t) => {
                for e in &t.expressions { self.visit_expr(e, depth + 1); }
            }
            Expression::TaggedTemplateExpression(t) => {
                self.visit_expr(&t.tag, depth + 1);
                for e in &t.quasi.expressions { self.visit_expr(e, depth + 1); }
            }
            Expression::AwaitExpression(a) => self.visit_expr(&a.argument, depth + 1),
            Expression::YieldExpression(y) => if let Some(a) = &y.argument { self.visit_expr(a, depth + 1); },
            Expression::ChainExpression(c) => match &c.expression {
                ChainElement::CallExpression(call) => {
                    self.visit_expr(&call.callee, depth + 1);
                    for a in &call.arguments {
                        if let Some(e) = a.as_expression() { self.visit_expr(e, depth + 1); }
                    }
                }
                ChainElement::StaticMemberExpression(m) => self.visit_expr(&m.object, depth + 1),
                ChainElement::ComputedMemberExpression(m) => {
                    self.visit_expr(&m.object, depth + 1);
                    self.visit_expr(&m.expression, depth + 1);
                }
                ChainElement::TSNonNullExpression(t) => self.visit_expr(&t.expression, depth + 1),
                _ => {}
            },
            _ => {}
        }
    }

    fn visit_jsx_element(&mut self, el: &'a JSXElement<'a>, depth: usize) {
        if depth > MAX_AST_DEPTH {
            return;
        }
        let attrs = &el.opening_element.attributes;
        for attr in attrs {
            match attr {
                JSXAttributeItem::SpreadAttribute(spread) => {
                    if let Expression::CallExpression(call) = &spread.argument {
                        if self.origin_of_callee(&call.callee).is_some() {
                            let out = self.compile_call(call);
                            // Check sibling className / style conflicts on the same JSX element.
                            for sibling in attrs {
                                if let JSXAttributeItem::Attribute(a) = sibling {
                                    if let JSXAttributeName::Identifier(id) = &a.name {
                                        if id.name.as_str() == "className" {
                                            self.report(
                                                "CW017",
                                                "This element has a className and a style(), and only one of them survives. Write style({ className: … }, { … }).".to_string(),
                                                a.span,
                                            );
                                        }
                                        let has_style = out.parts.as_ref().is_some_and(|(_, s)| s.is_some())
                                            || (out.hidden || (out.parts.is_none() && out.class_name.is_none()));
                                        if id.name.as_str() == "style" && has_style {
                                            self.report(
                                                "CW017",
                                                "This element has a style and a style() with values that change, and only one of them survives. Write style({ style: … }, { … }).".to_string(),
                                                a.span,
                                            );
                                        }
                                    }
                                }
                            }
                            let text = if let Some(ref cn) = out.class_name {
                                if cn.is_empty() {
                                    String::new()
                                } else {
                                    format!("className=\"{cn}\"")
                                }
                            } else if let Some((ref cn, ref st)) = out.parts {
                                match st {
                                    Some(s) => format!("className={{{cn}}} style={{{s}}}"),
                                    None => format!("className={{{cn}}}"),
                                }
                            } else {
                                format!("{{...{}}}", out.expression)
                            };
                            if self.opts.dev && self.opts.source_attributes && (text.starts_with("className=") || text.starts_with("{...")) {
                                let (_, line, _) = self.line_index.locate(spread.span.start as usize);
                                let rel = relative_display(self.opts.root, self.file_name);
                                self.dev_source_edits.push(Edit {
                                    start: spread.span.end as usize,
                                    end: spread.span.end as usize,
                                    text: format!(" data-style={}", json::quote(&format!("{rel}:{line}"))),
                                });
                            }
                            self.edits.push(Edit {
                                start: spread.span.start as usize,
                                end: spread.span.end as usize,
                                text,
                            });
                            continue;
                        }
                    }
                    self.visit_expr(&spread.argument, depth + 1);
                }
                JSXAttributeItem::Attribute(a) => {
                    if let Some(val) = &a.value {
                        match val {
                            JSXAttributeValue::ExpressionContainer(c) => {
                                if let Some(e) = c.expression.as_expression() {
                                    self.visit_expr(e, depth + 1);
                                }
                            }
                            JSXAttributeValue::Element(e) => self.visit_jsx_element(e, depth + 1),
                            JSXAttributeValue::Fragment(f) => {
                                for ch in &f.children { self.visit_jsx_child(ch, depth + 1); }
                            }
                            JSXAttributeValue::StringLiteral(_) => {}
                        }
                    }
                }
            }
        }
        for ch in &el.children {
            self.visit_jsx_child(ch, depth + 1);
        }
    }

    fn visit_jsx_child(&mut self, ch: &'a JSXChild<'a>, depth: usize) {
        match ch {
            JSXChild::Element(e) => self.visit_jsx_element(e, depth + 1),
            JSXChild::Fragment(f) => {
                for c in &f.children { self.visit_jsx_child(c, depth + 1); }
            }
            JSXChild::ExpressionContainer(c) => {
                if let Some(e) = c.expression.as_expression() {
                    self.visit_expr(e, depth + 1);
                }
            }
            JSXChild::Spread(s) => self.visit_expr(&s.expression, depth + 1),
            JSXChild::Text(_) => {}
        }
    }

    fn check_dangling_api_refs(&mut self, _program: &'a Program<'a>) {
        // Any reference to a named `style`/`baseStyle` import that was not invoked as a callee is reported.
        let mut uncalled: Vec<(u32, String)> = Vec::new();
        for &(span_start, decl_id) in &self.scopes.all_refs {
            if self.called_api_spans.contains(&span_start) {
                continue;
            }
            if let Some(&kind) = self.apis.get(&decl_id) {
                if matches!(kind, ApiKind::Style | ApiKind::BaseStyle) {
                    uncalled.push((span_start, self.scopes.decl(decl_id).name.clone()));
                }
            }
        }
        for (start, name) in uncalled {
            let end = start.saturating_add(name.len() as u32);
            self.report(
                "CW015",
                format!("Call {name}() where the style is written. Passed around, the compiler cannot follow it."),
                Span::new(start, end),
            );
        }
    }
}

fn is_valid_keyframe_stop(stop: &str) -> bool {
    for part in stop.split(',') {
        let p = part.trim();
        if p == "from" || p == "to" {
            continue;
        }
        let Some(num) = p.strip_suffix('%') else {
            return false;
        };
        if num.is_empty() || !num.bytes().all(|b| b.is_ascii_digit() || b == b'.') {
            return false;
        }
    }
    !stop.is_empty()
}

fn variant_lookup_expr(axis: &str, default_val: Option<&String>) -> String {
    let access = if axis.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'$')
        && !axis.bytes().next().is_some_and(|b| b.is_ascii_digit())
    {
        format!("__o.{axis}")
    } else {
        format!("__o[{}]", json::quote(axis))
    };
    match default_val {
        Some(d) => format!("String({access} ?? {})", json::quote(d)),
        None => format!("String({access})"),
    }
}

fn is_simple_ident_chain(text: &str) -> bool {
    !text.is_empty()
        && text
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'.' | b'$'))
}

fn is_json_string_literal(s: &str) -> bool {
    let b = s.as_bytes();
    if b.len() < 2 || b[0] != b'"' || b[b.len() - 1] != b'"' {
        return false;
    }
    let mut i = 1;
    while i + 1 < b.len() {
        if b[i] == b'\\' {
            i += 2;
            continue;
        }
        if b[i] == b'"' {
            return false;
        }
        i += 1;
    }
    i == b.len() - 1
}

fn upsert_located(out: &mut Vec<(String, Located)>, key: String, val: Located) {
    if let Some(existing) = out.iter_mut().find(|(k, _)| k == &key) {
        existing.1 = val;
    } else {
        out.push((key, val));
    }
}

fn upsert_cond_vec(out: &mut Vec<(String, Vec<String>)>, key: String, names: Vec<String>) {
    if let Some(existing) = out.iter_mut().find(|(k, _)| k == &key) {
        existing.1 = names;
    } else {
        out.push((key, names));
    }
}

fn when_located(test: &Test, val: Located, yes: bool) -> Located {
    let node = if yes {
        Node::If { test: test.clone(), yes: Box::new(val.node), no: Box::new(Node::Nothing) }
    } else {
        Node::If { test: test.clone(), yes: Box::new(Node::Nothing), no: Box::new(val.node) }
    };
    Located { node, span: val.span, key_span: val.key_span, val_span: val.val_span }
}

fn guard_layer(layer: Layer, test: &Test, yes: bool) -> Option<Layer> {
    let Layer::Object { entries, span } = layer else {
        return None;
    };
    let next = entries
        .into_iter()
        .map(|(name, val)| {
            if name.starts_with("::") {
                if let Node::Map(inner) = val.node {
                    let mapped = inner
                        .into_iter()
                        .map(|(n, v)| (n, when_located(test, v, yes)))
                        .collect();
                    return (name, Located { node: Node::Map(mapped), span: val.span, key_span: val.key_span, val_span: val.val_span });
                }
            }
            (name, when_located(test, val, yes))
        })
        .collect();
    Some(Layer::Object { entries: next, span })
}

fn expand_writes(name: &str, value: &Located) -> Result<Vec<(Target, Located)>, Mistake> {
    let mut out = Vec::new();
    if name.starts_with("::") {
        if !is_pseudo_element(name) {
            return Err(Mistake {
                code: "CW001",
                message: format!("There is no element \"{name}\". Known: {}.", PSEUDO_ELEMENTS.join(", ")),
                span: value.span,
                suggestion: None,
                fix: None,
            });
        }
        let Node::Map(ref inner) = value.node else {
            return Err(Mistake {
                code: "CW008",
                message: format!("\"{name}\" takes an object of styles."),
                span: value.span,
                suggestion: None,
                fix: None,
            });
        };
        for (prop, v) in inner {
            let tlist = targets(prop, name).map_err(|e| {
                let fix = e.suggestion.as_ref().and_then(|s| v.key_span.map(|ks| (ks, s.clone())));
                Mistake { code: e.code, message: e.message, span: v.span, suggestion: e.suggestion, fix }
            })?;
            for t in tlist {
                out.push((t, v.clone()));
            }
        }
    } else {
        let tlist = targets(name, "").map_err(|e| {
            let fix = e.suggestion.as_ref().and_then(|s| value.key_span.map(|ks| (ks, s.clone())));
            Mistake { code: e.code, message: e.message, span: value.span, suggestion: e.suggestion, fix }
        })?;
        for t in tlist {
            out.push((t, value.clone()));
        }
    }
    Ok(out)
}

fn flatten_entries(entries: &[(String, Located)], inside: &[String], span: Span) -> Result<Vec<FlatEntry>, Mistake> {
    if inside.len() > MAX_COND_DEPTH {
        return Err(Mistake {
            code: "CW010",
            message: "Conditions are nested more than six deep.".to_string(),
            span,
            suggestion: None,
            fix: None,
        });
    }
    let mut out = Vec::new();
    for (name, val) in entries {
        let mut names = inside.to_vec();
        if name != "default" {
            names.push(name.clone());
        }
        if let Node::Map(ref more) = val.node {
            out.extend(flatten_entries(more, &names, val.span)?);
        } else {
            out.push(FlatEntry { names, value: val.clone() });
        }
    }
    Ok(out)
}

fn unique_cond_keys(entries: &[FlatEntry], config: &Config, span: Span) -> Result<Vec<String>, Mistake> {
    let mut keys = Vec::with_capacity(entries.len());
    for e in entries {
        let conds = conditions_of(&e.names, config).map_err(|(msg, best)| {
            let fix = best.as_ref().and_then(|b| e.value.key_span.map(|ks| (ks, b.clone())));
            Mistake { code: "CW002", message: msg, span: e.value.span, suggestion: best, fix }
        })?;
        let key = condition_key(&conds);
        if keys.contains(&key) {
            let label = if e.names.is_empty() {
                "default".to_string()
            } else {
                e.names.join(" and ")
            };
            return Err(Mistake {
                code: "CW010",
                message: format!("\"{label}\" is set twice."),
                span,
                suggestion: None,
                fix: None,
            });
        }
        keys.push(key);
    }
    Ok(keys)
}

fn extract_css_var(rule: &str) -> Option<String> {
    let pos = rule.find("var(--x-")?;
    let rest = &rule[pos + 4..];
    let end = rest
        .find(|c: char| !(c.is_ascii_alphanumeric() || c == '_' || c == '-'))
        .unwrap_or(rest.len());
    if end > 0 {
        Some(rest[..end].to_string())
    } else {
        None
    }
}

fn tree_to_value_ir(tree: &Tree, target: &Target, loc: &Located) -> Option<ValueIr> {
    match tree {
        Tree::None => None,
        Tree::Leaf(leaf) => {
            if let Some(ref val_call) = leaf.value {
                let variable = extract_css_var(&leaf.atom.rule).unwrap_or_default();
                let (mode, path) = match &target.dynamic {
                    DynamicSpec::Allow { mode, path } => (*mode, path.clone()),
                    DynamicSpec::Refuse(_) => (2, String::new()),
                };
                Some(ValueIr::Dynamic {
                    expression: val_call.clone(),
                    variable,
                    mode,
                    path,
                    sure: false,
                    class_name: leaf.atom.class_name.clone(),
                })
            } else {
                let css_decl = leaf
                    .atom
                    .rule
                    .rfind('{')
                    .map(|i| leaf.atom.rule[i + 1..].trim_end_matches('}'))
                    .and_then(|d| d.split_once(':').map(|(_, v)| v.to_string()))
                    .unwrap_or_default();
                let raw = match &loc.node {
                    Node::Value(v) => v.as_display(),
                    _ => css_decl.clone(),
                };
                Some(ValueIr::Static {
                    raw,
                    css: css_decl,
                    class_name: leaf.atom.class_name.clone(),
                })
            }
        }
        Tree::Branch { test, yes, no } => Some(ValueIr::Branch {
            test: test.text.clone(),
            yes: tree_to_value_ir(yes, target, loc).map(Box::new),
            no: tree_to_value_ir(no, target, loc).map(Box::new),
        }),
    }
}

fn relative_display(root: &str, file: &str) -> String {
    let f = file.replace('\\', "/");
    if root.is_empty() {
        return f;
    }
    let r = root.replace('\\', "/");
    let r_trimmed = r.trim_end_matches('/');
    if let Some(rest) = f.strip_prefix(r_trimmed).and_then(|s| s.strip_prefix('/')) {
        rest.to_string()
    } else {
        f
    }
}
