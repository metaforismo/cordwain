//! Lexical scope builder and const-object mutability analyzer over oxc AST.
//! Single-pass scope collection + reference resolution, O(1) lookup by IdentifierReference span start.

use std::collections::HashMap;
use oxc_ast::ast::*;
use oxc_span::GetSpan;

pub const MAX_AST_DEPTH: usize = 128;

pub type ScopeId = usize;
pub type DeclId = usize;

#[derive(Debug, Clone)]
pub enum DeclKind<'a> {
    ImportNamed {
        specifier: String,
        imported: String,
    },
    ImportNamespace {
        specifier: String,
    },
    ImportDefault {
        specifier: String,
    },
    Const {
        init: Option<&'a Expression<'a>>,
        frozen: bool,
    },
    Other,
}

#[derive(Debug, Clone)]
pub struct DeclInfo<'a> {
    pub name: &'a str,
    pub scope: ScopeId,
    pub kind: DeclKind<'a>,
    pub mutated: bool,
}

#[derive(Debug, Clone)]
struct Scope<'a> {
    parent: Option<ScopeId>,
    is_function: bool,
    bindings: Vec<(&'a str, DeclId)>,
}

pub struct Scopes<'a> {
    collect_components: bool,
    pub component_imports: Vec<(DeclId, oxc_span::Span)>,
    pub jsx_uses: Vec<(DeclId, &'a JSXOpeningElement<'a>)>,
    scopes: Vec<Scope<'a>>,
    pub decls: Vec<DeclInfo<'a>>,
    /// Maps `IdentifierReference.span.start` -> resolved `DeclId`.
    ref_to_decl: HashMap<u32, DeclId>,
    /// All spans of `IdentifierReference`s that refer to a declaration, for error/usage checks.
    pub all_refs: Vec<(u32, DeclId)>,
    /// Reader names treated as non-mutating consumers (e.g. imported style/baseStyle/variants/keyframes names).
    safe_readers: Vec<&'a str>,
}

impl<'a> Scopes<'a> {
    pub fn build(
        program: &'a Program<'a>,
        source: &'a str,
        is_source: &dyn Fn(&str) -> bool,
    ) -> Self {
        Self::collect(program, source, is_source, false)
    }

    pub fn collect(
        program: &'a Program<'a>,
        source: &'a str,
        is_source: &dyn Fn(&str) -> bool,
        collect_components: bool,
    ) -> Self {
        let mut scopes = Vec::with_capacity(16);
        scopes.push(Scope {
            parent: None,
            is_function: true,
            bindings: Vec::with_capacity(16),
        });
        let mut this = Self {
            collect_components,
            component_imports: Vec::new(),
            jsx_uses: Vec::new(),
            scopes,
            decls: Vec::with_capacity(32),
            ref_to_decl: HashMap::with_capacity(64),
            all_refs: Vec::with_capacity(64),
            safe_readers: vec!["style", "baseStyle", "variants", "keyframes"],
        };

        // Pass 1: collect top-level & nested declarations into lexical scopes.
        this.collect_stmts(&program.body, 0, 0, is_source);

        // Pass 2: resolve identifier references & check mutability of const object/array declarations.
        this.resolve_stmts(&program.body, 0, 0, source);

        this
    }

    pub fn lookup_span(&self, span_start: u32) -> Option<DeclId> {
        self.ref_to_decl.get(&span_start).copied()
    }

    pub fn decl(&self, id: DeclId) -> &DeclInfo<'a> {
        &self.decls[id]
    }

    pub fn is_mutated(&self, id: DeclId) -> bool {
        self.decls.get(id).is_some_and(|d| d.mutated)
    }

    pub fn const_init(&self, span_start: u32) -> Option<&'a Expression<'a>> {
        let id = self.lookup_span(span_start)?;
        let d = self.decl(id);
        match d.kind {
            DeclKind::Const { init: Some(expr), .. } if !d.mutated => Some(expr),
            _ => None,
        }
    }

    pub fn raw_const_init(&self, span_start: u32) -> Option<&'a Expression<'a>> {
        let id = self.lookup_span(span_start)?;
        match self.decl(id).kind {
            DeclKind::Const { init: Some(expr), .. } => Some(expr),
            _ => None,
        }
    }

    fn new_scope(&mut self, parent: ScopeId, is_function: bool) -> ScopeId {
        let id = self.scopes.len();
        self.scopes.push(Scope {
            parent: Some(parent),
            is_function,
            bindings: Vec::new(),
        });
        id
    }

    fn enclosing_function_scope(&self, mut scope: ScopeId) -> ScopeId {
        while !self.scopes[scope].is_function {
            if let Some(p) = self.scopes[scope].parent {
                scope = p;
            } else {
                break;
            }
        }
        scope
    }

    fn add_decl(&mut self, scope: ScopeId, name: &'a str, kind: DeclKind<'a>) -> DeclId {
        let id = self.decls.len();
        self.decls.push(DeclInfo {
            name,
            scope,
            kind,
            mutated: false,
        });
        self.scopes[scope].bindings.push((name, id));
        id
    }

    fn lookup_in(&self, mut scope: ScopeId, name: &str) -> Option<DeclId> {
        loop {
            for &(bname, id) in self.scopes[scope].bindings.iter().rev() {
                if bname == name {
                    return Some(id);
                }
            }
            scope = self.scopes[scope].parent?;
        }
    }

    fn bind_pattern(&mut self, pat: &BindingPattern<'a>, scope: ScopeId, depth: usize) {
        if depth > MAX_AST_DEPTH {
            return;
        }
        match pat {
            BindingPattern::BindingIdentifier(id) => {
                self.add_decl(scope, id.name.as_str(), DeclKind::Other);
            }
            BindingPattern::ObjectPattern(obj) => {
                for p in &obj.properties {
                    self.bind_pattern(&p.value, scope, depth + 1);
                }
                if let Some(rest) = &obj.rest {
                    self.bind_pattern(&rest.argument, scope, depth + 1);
                }
            }
            BindingPattern::ArrayPattern(arr) => {
                for elem in &arr.elements {
                    if let Some(e) = elem {
                        self.bind_pattern(e, scope, depth + 1);
                    }
                }
                if let Some(rest) = &arr.rest {
                    self.bind_pattern(&rest.argument, scope, depth + 1);
                }
            }
            BindingPattern::AssignmentPattern(a) => {
                self.bind_pattern(&a.left, scope, depth + 1);
            }
        }
    }

    fn collect_var_decl(&mut self, decl: &'a VariableDeclaration<'a>, scope: ScopeId, in_for_in_of: bool, depth: usize) {
        let target_scope = if decl.kind == VariableDeclarationKind::Var {
            self.enclosing_function_scope(scope)
        } else {
            scope
        };
        for d in &decl.declarations {
            if decl.kind == VariableDeclarationKind::Const && !in_for_in_of {
                if let BindingPattern::BindingIdentifier(id) = &d.id {
                    let frozen = d.init.as_ref().is_some_and(is_as_const);
                    self.add_decl(
                        target_scope,
                        id.name.as_str(),
                        DeclKind::Const {
                            init: d.init.as_ref(),
                            frozen,
                        },
                    );
                    continue;
                }
            }
            self.bind_pattern(&d.id, target_scope, depth + 1);
        }
    }

    fn collect_stmts(&mut self, stmts: &'a [Statement<'a>], scope: ScopeId, depth: usize, is_source: &dyn Fn(&str) -> bool) {
        if depth > MAX_AST_DEPTH {
            return;
        }
        // First pass in scope: hoist declarations (imports, var, let, const, function, class, enum).
        for stmt in stmts {
            self.collect_stmt_decls(stmt, scope, depth + 1, is_source);
        }
    }

    fn collect_stmt_decls(&mut self, stmt: &'a Statement<'a>, scope: ScopeId, depth: usize, is_source: &dyn Fn(&str) -> bool) {
        if depth > MAX_AST_DEPTH {
            return;
        }
        match stmt {
            Statement::ImportDeclaration(imp) => {
                if imp.import_kind == ImportOrExportKind::Type {
                    return;
                }
                let spec_str = imp.source.value.as_str().to_string();
                let source_match = is_source(&spec_str);
                if let Some(specifiers) = &imp.specifiers {
                    for spec in specifiers {
                        match spec {
                            ImportDeclarationSpecifier::ImportSpecifier(s) => {
                                if s.import_kind == ImportOrExportKind::Type {
                                    continue;
                                }
                                let imported = module_export_name(&s.imported);
                                let local = s.local.name.as_str();
                                if source_match
                                    && matches!(imported.as_str(), "style" | "baseStyle" | "variants" | "keyframes")
                                {
                                    if !self.safe_readers.contains(&local) {
                                        self.safe_readers.push(local);
                                    }
                                }
                                let binding = self.add_decl(
                                    scope,
                                    local,
                                    DeclKind::ImportNamed {
                                        specifier: spec_str.clone(),
                                        imported,
                                    },
                                );
                                if self.collect_components && spec_str == "cordwain" {
                                    self.component_imports.push((binding, s.local.span));
                                }
                            }
                            ImportDeclarationSpecifier::ImportDefaultSpecifier(s) => {
                                self.add_decl(
                                    scope,
                                    s.local.name.as_str(),
                                    DeclKind::ImportDefault {
                                        specifier: spec_str.clone(),
                                    },
                                );
                            }
                            ImportDeclarationSpecifier::ImportNamespaceSpecifier(s) => {
                                let local = s.local.name.as_str();
                                if source_match && !self.safe_readers.contains(&local) {
                                    self.safe_readers.push(local);
                                }
                                let binding = self.add_decl(
                                    scope,
                                    local,
                                    DeclKind::ImportNamespace {
                                        specifier: spec_str.clone(),
                                    },
                                );
                                if self.collect_components && spec_str == "cordwain" {
                                    self.component_imports.push((binding, s.local.span));
                                }
                            }
                        }
                    }
                }
            }
            Statement::ExportDeclaration(exp) => {
                self.collect_declaration(&exp.declaration, scope, depth + 1);
            }
            Statement::ExportDefaultDeclaration(exp) => match &exp.declaration {
                ExportDefaultDeclarationKind::FunctionDeclaration(f) => {
                    if let Some(id) = &f.id {
                        self.add_decl(scope, id.name.as_str(), DeclKind::Other);
                    }
                }
                ExportDefaultDeclarationKind::ClassDeclaration(c) => {
                    if let Some(id) = &c.id {
                        self.add_decl(scope, id.name.as_str(), DeclKind::Other);
                    }
                }
                _ => {}
            },
            Statement::VariableDeclaration(v) => {
                self.collect_var_decl(v, scope, false, depth + 1);
            }
            Statement::FunctionDeclaration(f) => {
                if let Some(id) = &f.id {
                    self.add_decl(scope, id.name.as_str(), DeclKind::Other);
                }
            }
            Statement::ClassDeclaration(c) => {
                if let Some(id) = &c.id {
                    self.add_decl(scope, id.name.as_str(), DeclKind::Other);
                }
            }
            Statement::TSEnumDeclaration(e) => {
                self.add_decl(scope, e.id.name.as_str(), DeclKind::Other);
            }
            // Hoist `var` out of control-flow blocks into the enclosing function scope.
            Statement::BlockStatement(b) => {
                for s in &b.body {
                    self.hoist_vars_from_stmt(s, scope, depth + 1);
                }
            }
            Statement::IfStatement(i) => {
                self.hoist_vars_from_stmt(&i.consequent, scope, depth + 1);
                if let Some(alt) = &i.alternate {
                    self.hoist_vars_from_stmt(alt, scope, depth + 1);
                }
            }
            Statement::ForStatement(f) => {
                if let Some(ForStatementInit::VariableDeclaration(v)) = &f.init {
                    if v.kind == VariableDeclarationKind::Var {
                        self.collect_var_decl(v, scope, false, depth + 1);
                    }
                }
                self.hoist_vars_from_stmt(&f.body, scope, depth + 1);
            }
            Statement::ForInStatement(f) => {
                if let ForStatementLeft::VariableDeclaration(v) = &f.left {
                    if v.kind == VariableDeclarationKind::Var {
                        self.collect_var_decl(v, scope, true, depth + 1);
                    }
                }
                self.hoist_vars_from_stmt(&f.body, scope, depth + 1);
            }
            Statement::ForOfStatement(f) => {
                if let ForStatementLeft::VariableDeclaration(v) = &f.left {
                    if v.kind == VariableDeclarationKind::Var {
                        self.collect_var_decl(v, scope, true, depth + 1);
                    }
                }
                self.hoist_vars_from_stmt(&f.body, scope, depth + 1);
            }
            Statement::WhileStatement(w) => self.hoist_vars_from_stmt(&w.body, scope, depth + 1),
            Statement::DoWhileStatement(w) => self.hoist_vars_from_stmt(&w.body, scope, depth + 1),
            Statement::SwitchStatement(sw) => {
                for c in &sw.cases {
                    for s in &c.consequent {
                        self.hoist_vars_from_stmt(s, scope, depth + 1);
                    }
                }
            }
            Statement::TryStatement(t) => {
                for s in &t.block.body {
                    self.hoist_vars_from_stmt(s, scope, depth + 1);
                }
                if let Some(h) = &t.handler {
                    for s in &h.body.body {
                        self.hoist_vars_from_stmt(s, scope, depth + 1);
                    }
                }
                if let Some(f) = &t.finalizer {
                    for s in &f.body {
                        self.hoist_vars_from_stmt(s, scope, depth + 1);
                    }
                }
            }
            Statement::LabeledStatement(l) => self.hoist_vars_from_stmt(&l.body, scope, depth + 1),
            Statement::WithStatement(w) => self.hoist_vars_from_stmt(&w.body, scope, depth + 1),
            _ => {}
        }
    }

    fn hoist_vars_from_stmt(&mut self, stmt: &'a Statement<'a>, scope: ScopeId, depth: usize) {
        if depth > MAX_AST_DEPTH {
            return;
        }
        match stmt {
            Statement::VariableDeclaration(v) if v.kind == VariableDeclarationKind::Var => {
                self.collect_var_decl(v, scope, false, depth + 1);
            }
            Statement::BlockStatement(b) => {
                for s in &b.body {
                    self.hoist_vars_from_stmt(s, scope, depth + 1);
                }
            }
            Statement::IfStatement(i) => {
                self.hoist_vars_from_stmt(&i.consequent, scope, depth + 1);
                if let Some(alt) = &i.alternate {
                    self.hoist_vars_from_stmt(alt, scope, depth + 1);
                }
            }
            Statement::ForStatement(f) => {
                if let Some(ForStatementInit::VariableDeclaration(v)) = &f.init {
                    if v.kind == VariableDeclarationKind::Var {
                        self.collect_var_decl(v, scope, false, depth + 1);
                    }
                }
                self.hoist_vars_from_stmt(&f.body, scope, depth + 1);
            }
            Statement::ForInStatement(f) => {
                if let ForStatementLeft::VariableDeclaration(v) = &f.left {
                    if v.kind == VariableDeclarationKind::Var {
                        self.collect_var_decl(v, scope, true, depth + 1);
                    }
                }
                self.hoist_vars_from_stmt(&f.body, scope, depth + 1);
            }
            Statement::ForOfStatement(f) => {
                if let ForStatementLeft::VariableDeclaration(v) = &f.left {
                    if v.kind == VariableDeclarationKind::Var {
                        self.collect_var_decl(v, scope, true, depth + 1);
                    }
                }
                self.hoist_vars_from_stmt(&f.body, scope, depth + 1);
            }
            Statement::WhileStatement(w) => self.hoist_vars_from_stmt(&w.body, scope, depth + 1),
            Statement::DoWhileStatement(w) => self.hoist_vars_from_stmt(&w.body, scope, depth + 1),
            Statement::SwitchStatement(sw) => {
                for c in &sw.cases {
                    for s in &c.consequent {
                        self.hoist_vars_from_stmt(s, scope, depth + 1);
                    }
                }
            }
            Statement::TryStatement(t) => {
                for s in &t.block.body {
                    self.hoist_vars_from_stmt(s, scope, depth + 1);
                }
                if let Some(h) = &t.handler {
                    for s in &h.body.body {
                        self.hoist_vars_from_stmt(s, scope, depth + 1);
                    }
                }
                if let Some(f) = &t.finalizer {
                    for s in &f.body {
                        self.hoist_vars_from_stmt(s, scope, depth + 1);
                    }
                }
            }
            Statement::LabeledStatement(l) => self.hoist_vars_from_stmt(&l.body, scope, depth + 1),
            _ => {}
        }
    }

    fn collect_declaration(&mut self, decl: &'a Declaration<'a>, scope: ScopeId, depth: usize) {
        match decl {
            Declaration::VariableDeclaration(v) => self.collect_var_decl(v, scope, false, depth + 1),
            Declaration::FunctionDeclaration(f) => {
                if let Some(id) = &f.id {
                    self.add_decl(scope, id.name.as_str(), DeclKind::Other);
                }
            }
            Declaration::ClassDeclaration(c) => {
                if let Some(id) = &c.id {
                    self.add_decl(scope, id.name.as_str(), DeclKind::Other);
                }
            }
            Declaration::TSEnumDeclaration(e) => {
                self.add_decl(scope, e.id.name.as_str(), DeclKind::Other);
            }
            _ => {}
        }
    }

    fn resolve_stmts(&mut self, stmts: &'a [Statement<'a>], scope: ScopeId, depth: usize, source: &'a str) {
        if depth > MAX_AST_DEPTH {
            return;
        }
        for stmt in stmts {
            self.resolve_stmt(stmt, scope, depth + 1, source);
        }
    }

    fn resolve_stmt(&mut self, stmt: &'a Statement<'a>, scope: ScopeId, depth: usize, source: &'a str) {
        if depth > MAX_AST_DEPTH {
            return;
        }
        match stmt {
            Statement::BlockStatement(b) => {
                let child = self.new_scope(scope, false);
                for s in &b.body {
                    self.collect_block_local_decl(s, child, depth + 1);
                }
                self.resolve_stmts(&b.body, child, depth + 1, source);
            }
            Statement::ExpressionStatement(e) => {
                self.resolve_expr(&e.expression, scope, Usage::Normal, depth + 1, source);
            }
            Statement::VariableDeclaration(v) => {
                for d in &v.declarations {
                    self.resolve_binding_defaults(&d.id, scope, depth + 1, source);
                    if let Some(init) = &d.init {
                        self.resolve_expr(init, scope, Usage::Normal, depth + 1, source);
                    }
                }
            }
            Statement::ExportDeclaration(exp) => match &exp.declaration {
                Declaration::VariableDeclaration(v) => {
                    for d in &v.declarations {
                        self.resolve_binding_defaults(&d.id, scope, depth + 1, source);
                        if let Some(init) = &d.init {
                            self.resolve_expr(init, scope, Usage::Normal, depth + 1, source);
                        }
                    }
                }
                Declaration::FunctionDeclaration(f) => self.resolve_function(f, scope, depth + 1, source),
                Declaration::ClassDeclaration(c) => self.resolve_class(c, scope, depth + 1, source),
                _ => {}
            },
            Statement::ExportDefaultDeclaration(exp) => match &exp.declaration {
                ExportDefaultDeclarationKind::FunctionDeclaration(f) => {
                    self.resolve_function(f, scope, depth + 1, source);
                }
                ExportDefaultDeclarationKind::ClassDeclaration(c) => {
                    self.resolve_class(c, scope, depth + 1, source);
                }
                other => {
                    if let Some(e) = other.as_expression() {
                        self.resolve_expr(e, scope, Usage::SafeRead, depth + 1, source);
                    }
                }
            },
            Statement::ExportNamedDeclaration(exp) => {
                for spec in &exp.specifiers {
                    if let ModuleExportName::IdentifierReference(id) = &spec.local {
                        if let Some(decl_id) = self.lookup_in(scope, id.name.as_str()) {
                            self.ref_to_decl.insert(id.span.start, decl_id);
                            self.all_refs.push((id.span.start, decl_id));
                        }
                    }
                }
            }
            Statement::FunctionDeclaration(f) => self.resolve_function(f, scope, depth + 1, source),
            Statement::ClassDeclaration(c) => self.resolve_class(c, scope, depth + 1, source),
            Statement::ReturnStatement(r) => {
                if let Some(arg) = &r.argument {
                    self.resolve_expr(arg, scope, Usage::Normal, depth + 1, source);
                }
            }
            Statement::ThrowStatement(t) => {
                self.resolve_expr(&t.argument, scope, Usage::Normal, depth + 1, source);
            }
            Statement::IfStatement(i) => {
                self.resolve_expr(&i.test, scope, Usage::Normal, depth + 1, source);
                self.resolve_stmt(&i.consequent, scope, depth + 1, source);
                if let Some(alt) = &i.alternate {
                    self.resolve_stmt(alt, scope, depth + 1, source);
                }
            }
            Statement::SwitchStatement(sw) => {
                self.resolve_expr(&sw.discriminant, scope, Usage::Normal, depth + 1, source);
                let child = self.new_scope(scope, false);
                for c in &sw.cases {
                    for s in &c.consequent {
                        self.collect_block_local_decl(s, child, depth + 1);
                    }
                }
                for c in &sw.cases {
                    if let Some(test) = &c.test {
                        self.resolve_expr(test, child, Usage::Normal, depth + 1, source);
                    }
                    self.resolve_stmts(&c.consequent, child, depth + 1, source);
                }
            }
            Statement::ForStatement(f) => {
                let child = self.new_scope(scope, false);
                if let Some(init) = &f.init {
                    match init {
                        ForStatementInit::VariableDeclaration(v) => {
                            if v.kind != VariableDeclarationKind::Var {
                                self.collect_var_decl(v, child, false, depth + 1);
                            }
                            for d in &v.declarations {
                                if let Some(e) = &d.init {
                                    self.resolve_expr(e, child, Usage::Normal, depth + 1, source);
                                }
                            }
                        }
                        other => {
                            if let Some(e) = other.as_expression() {
                                self.resolve_expr(e, child, Usage::Normal, depth + 1, source);
                            }
                        }
                    }
                }
                if let Some(t) = &f.test {
                    self.resolve_expr(t, child, Usage::Normal, depth + 1, source);
                }
                if let Some(u) = &f.update {
                    self.resolve_expr(u, child, Usage::Normal, depth + 1, source);
                }
                self.resolve_stmt(&f.body, child, depth + 1, source);
            }
            Statement::ForInStatement(f) => {
                let child = self.new_scope(scope, false);
                match &f.left {
                    ForStatementLeft::VariableDeclaration(v) => {
                        if v.kind != VariableDeclarationKind::Var {
                            self.collect_var_decl(v, child, true, depth + 1);
                        }
                    }
                    other => {
                        if let Some(at) = other.as_assignment_target() {
                            self.resolve_assign_target(at, child, depth + 1, source);
                        }
                    }
                }
                self.resolve_expr(&f.right, child, Usage::Normal, depth + 1, source);
                self.resolve_stmt(&f.body, child, depth + 1, source);
            }
            Statement::ForOfStatement(f) => {
                let child = self.new_scope(scope, false);
                match &f.left {
                    ForStatementLeft::VariableDeclaration(v) => {
                        if v.kind != VariableDeclarationKind::Var {
                            self.collect_var_decl(v, child, true, depth + 1);
                        }
                    }
                    other => {
                        if let Some(at) = other.as_assignment_target() {
                            self.resolve_assign_target(at, child, depth + 1, source);
                        }
                    }
                }
                self.resolve_expr(&f.right, child, Usage::Normal, depth + 1, source);
                self.resolve_stmt(&f.body, child, depth + 1, source);
            }
            Statement::WhileStatement(w) => {
                self.resolve_expr(&w.test, scope, Usage::Normal, depth + 1, source);
                self.resolve_stmt(&w.body, scope, depth + 1, source);
            }
            Statement::DoWhileStatement(w) => {
                self.resolve_stmt(&w.body, scope, depth + 1, source);
                self.resolve_expr(&w.test, scope, Usage::Normal, depth + 1, source);
            }
            Statement::TryStatement(t) => {
                let b_scope = self.new_scope(scope, false);
                for s in &t.block.body {
                    self.collect_block_local_decl(s, b_scope, depth + 1);
                }
                self.resolve_stmts(&t.block.body, b_scope, depth + 1, source);
                if let Some(h) = &t.handler {
                    let c_scope = self.new_scope(scope, false);
                    if let Some(param) = &h.param {
                        self.bind_pattern(&param.pattern, c_scope, depth + 1);
                    }
                    for s in &h.body.body {
                        self.collect_block_local_decl(s, c_scope, depth + 1);
                    }
                    self.resolve_stmts(&h.body.body, c_scope, depth + 1, source);
                }
                if let Some(f) = &t.finalizer {
                    let f_scope = self.new_scope(scope, false);
                    for s in &f.body {
                        self.collect_block_local_decl(s, f_scope, depth + 1);
                    }
                    self.resolve_stmts(&f.body, f_scope, depth + 1, source);
                }
            }
            Statement::LabeledStatement(l) => self.resolve_stmt(&l.body, scope, depth + 1, source),
            Statement::WithStatement(w) => {
                self.resolve_expr(&w.object, scope, Usage::Normal, depth + 1, source);
                self.resolve_stmt(&w.body, scope, depth + 1, source);
            }
            _ => {}
        }
    }

    fn collect_block_local_decl(&mut self, stmt: &'a Statement<'a>, scope: ScopeId, depth: usize) {
        if depth > MAX_AST_DEPTH {
            return;
        }
        match stmt {
            Statement::VariableDeclaration(v) if v.kind != VariableDeclarationKind::Var => {
                self.collect_var_decl(v, scope, false, depth + 1);
            }
            Statement::FunctionDeclaration(f) => {
                if let Some(id) = &f.id {
                    self.add_decl(scope, id.name.as_str(), DeclKind::Other);
                }
            }
            Statement::ClassDeclaration(c) => {
                if let Some(id) = &c.id {
                    self.add_decl(scope, id.name.as_str(), DeclKind::Other);
                }
            }
            Statement::TSEnumDeclaration(e) => {
                self.add_decl(scope, e.id.name.as_str(), DeclKind::Other);
            }
            _ => {}
        }
    }

    fn resolve_function(&mut self, f: &'a Function<'a>, scope: ScopeId, depth: usize, source: &'a str) {
        let fn_scope = self.new_scope(scope, true);
        if let Some(id) = &f.id {
            self.add_decl(fn_scope, id.name.as_str(), DeclKind::Other);
        }
        self.bind_formal_params(&f.params, fn_scope, depth + 1, source);
        if let Some(body) = &f.body {
            self.collect_stmts(&body.statements, fn_scope, depth + 1, &|_| false);
            self.resolve_stmts(&body.statements, fn_scope, depth + 1, source);
        }
    }

    fn resolve_arrow(&mut self, a: &'a ArrowFunctionExpression<'a>, scope: ScopeId, depth: usize, source: &'a str) {
        let fn_scope = self.new_scope(scope, true);
        self.bind_formal_params(&a.params, fn_scope, depth + 1, source);
        match &a.body {
            ArrowFunctionBody::FunctionBody(body) => {
                self.collect_stmts(&body.statements, fn_scope, depth + 1, &|_| false);
                self.resolve_stmts(&body.statements, fn_scope, depth + 1, source);
            }
            other => {
                if let Some(e) = other.as_expression() {
                    self.resolve_expr(e, fn_scope, Usage::Normal, depth + 1, source);
                }
            }
        }
    }

    fn bind_formal_params(&mut self, params: &'a FormalParameters<'a>, fn_scope: ScopeId, depth: usize, source: &'a str) {
        for p in &params.items {
            self.bind_pattern(&p.pattern, fn_scope, depth + 1);
            self.resolve_binding_defaults(&p.pattern, fn_scope, depth + 1, source);
            if let Some(init) = &p.initializer {
                self.resolve_expr(init, fn_scope, Usage::Normal, depth + 1, source);
            }
        }
        if let Some(rest) = &params.rest {
            self.bind_pattern(&rest.rest.argument, fn_scope, depth + 1);
        }
    }

    fn resolve_binding_defaults(&mut self, pat: &'a BindingPattern<'a>, scope: ScopeId, depth: usize, source: &'a str) {
        if depth > MAX_AST_DEPTH {
            return;
        }
        match pat {
            BindingPattern::ObjectPattern(o) => {
                for p in &o.properties {
                    if p.computed {
                        if let Some(e) = p.key.as_expression() {
                            self.resolve_expr(e, scope, Usage::Normal, depth + 1, source);
                        }
                    }
                    self.resolve_binding_defaults(&p.value, scope, depth + 1, source);
                }
            }
            BindingPattern::ArrayPattern(a) => {
                for elem in a.elements.iter().flatten() {
                    self.resolve_binding_defaults(elem, scope, depth + 1, source);
                }
            }
            BindingPattern::AssignmentPattern(a) => {
                self.resolve_binding_defaults(&a.left, scope, depth + 1, source);
                self.resolve_expr(&a.right, scope, Usage::Normal, depth + 1, source);
            }
            BindingPattern::BindingIdentifier(_) => {}
        }
    }

    fn resolve_class(&mut self, c: &'a Class<'a>, scope: ScopeId, depth: usize, source: &'a str) {
        if let Some(h) = &c.heritage {
            self.resolve_expr(&h.expression, scope, Usage::Normal, depth + 1, source);
        }
        let cls_scope = self.new_scope(scope, false);
        if let Some(id) = &c.id {
            self.add_decl(cls_scope, id.name.as_str(), DeclKind::Other);
        }
        for el in &c.body.body {
            match el {
                ClassElement::StaticBlock(sb) => {
                    let s_scope = self.new_scope(cls_scope, true);
                    self.collect_stmts(&sb.body, s_scope, depth + 1, &|_| false);
                    self.resolve_stmts(&sb.body, s_scope, depth + 1, source);
                }
                ClassElement::MethodDefinition(m) => {
                    self.resolve_function(&m.value, cls_scope, depth + 1, source);
                }
                ClassElement::PropertyDefinition(p) => {
                    if let Some(v) = &p.value {
                        self.resolve_expr(v, cls_scope, Usage::Normal, depth + 1, source);
                    }
                }
                _ => {}
            }
        }
    }

    fn mark_mutated_root(&mut self, expr: &Expression<'a>, scope: ScopeId) {
        let mut cur = strip_ts_and_parens(expr);
        loop {
            match cur {
                Expression::Identifier(id) => {
                    if let Some(decl_id) = self.lookup_in(scope, id.name.as_str()) {
                        self.decls[decl_id].mutated = true;
                    }
                    return;
                }
                Expression::StaticMemberExpression(m) => cur = strip_ts_and_parens(&m.object),
                Expression::ComputedMemberExpression(m) => cur = strip_ts_and_parens(&m.object),
                _ => return,
            }
        }
    }

    fn resolve_assign_target(&mut self, target: &'a AssignmentTarget<'a>, scope: ScopeId, depth: usize, source: &'a str) {
        if depth > MAX_AST_DEPTH {
            return;
        }
        match target {
            AssignmentTarget::AssignmentTargetIdentifier(id) => {
                if let Some(decl_id) = self.lookup_in(scope, id.name.as_str()) {
                    self.ref_to_decl.insert(id.span.start, decl_id);
                    self.all_refs.push((id.span.start, decl_id));
                    self.decls[decl_id].mutated = true;
                }
            }
            AssignmentTarget::StaticMemberExpression(m) => {
                self.mark_mutated_root(&m.object, scope);
                self.resolve_expr(&m.object, scope, Usage::Mutated, depth + 1, source);
            }
            AssignmentTarget::ComputedMemberExpression(m) => {
                self.mark_mutated_root(&m.object, scope);
                self.resolve_expr(&m.object, scope, Usage::Mutated, depth + 1, source);
                self.resolve_expr(&m.expression, scope, Usage::Normal, depth + 1, source);
            }
            AssignmentTarget::TSAsExpression(t) => self.resolve_expr(&t.expression, scope, Usage::Mutated, depth + 1, source),
            AssignmentTarget::TSSatisfiesExpression(t) => self.resolve_expr(&t.expression, scope, Usage::Mutated, depth + 1, source),
            AssignmentTarget::TSNonNullExpression(t) => self.resolve_expr(&t.expression, scope, Usage::Mutated, depth + 1, source),
            AssignmentTarget::TSTypeAssertion(t) => self.resolve_expr(&t.expression, scope, Usage::Mutated, depth + 1, source),
            AssignmentTarget::ArrayAssignmentTarget(a) => {
                for el in a.elements.iter().flatten() {
                    self.resolve_assign_maybe_default(el, scope, depth + 1, source);
                }
                if let Some(r) = &a.rest {
                    self.resolve_assign_target(&r.target, scope, depth + 1, source);
                }
            }
            AssignmentTarget::ObjectAssignmentTarget(o) => {
                for p in &o.properties {
                    match p {
                        AssignmentTargetProperty::AssignmentTargetPropertyIdentifier(pi) => {
                            if let Some(decl_id) = self.lookup_in(scope, pi.binding.name.as_str()) {
                                self.ref_to_decl.insert(pi.binding.span.start, decl_id);
                                self.all_refs.push((pi.binding.span.start, decl_id));
                                self.decls[decl_id].mutated = true;
                            }
                            if let Some(init) = &pi.init {
                                self.resolve_expr(init, scope, Usage::Normal, depth + 1, source);
                            }
                        }
                        AssignmentTargetProperty::AssignmentTargetPropertyProperty(pp) => {
                            self.resolve_assign_maybe_default(&pp.binding, scope, depth + 1, source);
                        }
                    }
                }
                if let Some(r) = &o.rest {
                    self.resolve_assign_target(&r.target, scope, depth + 1, source);
                }
            }
            _ => {}
        }
    }

    fn resolve_assign_maybe_default(&mut self, t: &'a AssignmentTargetMaybeDefault<'a>, scope: ScopeId, depth: usize, source: &'a str) {
        match t {
            AssignmentTargetMaybeDefault::AssignmentTargetWithDefault(d) => {
                self.resolve_assign_target(&d.binding, scope, depth + 1, source);
                self.resolve_expr(&d.init, scope, Usage::Normal, depth + 1, source);
            }
            other => {
                if let Some(at) = other.as_assignment_target() {
                    self.resolve_assign_target(at, scope, depth + 1, source);
                }
            }
        }
    }

    fn is_safe_reader_callee(&self, callee: &Expression<'a>, source: &str) -> bool {
        let bare = strip_ts_and_parens(callee);
        match bare {
            Expression::Identifier(id) => self.safe_readers.contains(&id.name.as_str()),
            Expression::StaticMemberExpression(m) => {
                let obj_txt = slice_span(source, m.object.span()).trim();
                let prop = m.property.name.as_str();
                if self.safe_readers.contains(&obj_txt)
                    && matches!(prop, "style" | "baseStyle" | "variants" | "keyframes")
                {
                    return true;
                }
                (obj_txt == "Object" && matches!(prop, "keys" | "entries" | "values" | "freeze"))
                    || (obj_txt == "JSON" && prop == "stringify")
            }
            _ => false,
        }
    }

    /// Checks if reading a chain of static member accesses from a `const` object yields a literal primitive.
    fn member_chain_is_primitive(&self, decl_id: DeclId, chain: &[Option<&str>]) -> bool {
        let DeclKind::Const { init: Some(init), .. } = self.decls[decl_id].kind else {
            return false;
        };
        let mut cur = strip_ts_and_parens(init);
        for key_opt in chain {
            let Some(key) = key_opt else {
                return false;
            };
            let Expression::ObjectExpression(obj) = cur else {
                return false;
            };
            let mut found = None;
            for p in &obj.properties {
                if let ObjectPropertyKind::ObjectProperty(prop) = p {
                    if static_prop_name(&prop.key).as_deref() == Some(*key) {
                        found = Some(strip_ts_and_parens(&prop.value));
                    }
                }
            }
            match found {
                Some(v) => cur = v,
                None => return false,
            }
        }
        !matches!(
            cur,
            Expression::ObjectExpression(_)
                | Expression::ArrayExpression(_)
                | Expression::Identifier(_)
        )
    }

    fn resolve_expr(&mut self, expr: &'a Expression<'a>, scope: ScopeId, usage: Usage, depth: usize, source: &'a str) {
        if depth > MAX_AST_DEPTH {
            return;
        }
        match expr {
            Expression::Identifier(id) => {
                if let Some(decl_id) = self.lookup_in(scope, id.name.as_str()) {
                    self.ref_to_decl.insert(id.span.start, decl_id);
                    self.all_refs.push((id.span.start, decl_id));
                    if let DeclKind::Const { init: Some(init), frozen } = self.decls[decl_id].kind {
                        if is_obj_or_arr(strip_ts_and_parens(init)) {
                            match usage {
                                Usage::Mutated => self.decls[decl_id].mutated = true,
                                Usage::Normal => {
                                    if !frozen {
                                        self.decls[decl_id].mutated = true;
                                    }
                                }
                                Usage::SafeRead => {}
                            }
                        }
                    }
                }
            }
            Expression::StaticMemberExpression(_) | Expression::ComputedMemberExpression(_) => {
                // Collect member chain from outermost to innermost so we can see if it reads a primitive on a const object.
                let mut chain_rev: Vec<Option<&str>> = Vec::new();
                let mut computed_exprs: Vec<&'a Expression<'a>> = Vec::new();
                let mut cur = expr;
                while let Expression::StaticMemberExpression(_) | Expression::ComputedMemberExpression(_) = cur {
                    match cur {
                        Expression::StaticMemberExpression(m) => {
                            chain_rev.push(Some(m.property.name.as_str()));
                            cur = strip_ts_and_parens(&m.object);
                        }
                        Expression::ComputedMemberExpression(m) => {
                            chain_rev.push(None);
                            computed_exprs.push(&m.expression);
                            cur = strip_ts_and_parens(&m.object);
                        }
                        _ => break,
                    }
                }
                for ce in computed_exprs {
                    self.resolve_expr(ce, scope, Usage::Normal, depth + 1, source);
                }
                if let Expression::Identifier(root_id) = cur {
                    if let Some(decl_id) = self.lookup_in(scope, root_id.name.as_str()) {
                        self.ref_to_decl.insert(root_id.span.start, decl_id);
                        self.all_refs.push((root_id.span.start, decl_id));
                        if let DeclKind::Const { init: Some(init), frozen } = self.decls[decl_id].kind {
                            if is_obj_or_arr(strip_ts_and_parens(init)) {
                                match usage {
                                    Usage::Mutated => self.decls[decl_id].mutated = true,
                                    Usage::SafeRead => {}
                                    Usage::Normal => {
                                        if !frozen {
                                            chain_rev.reverse();
                                            if !self.member_chain_is_primitive(decl_id, &chain_rev) {
                                                self.decls[decl_id].mutated = true;
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                } else {
                    self.resolve_expr(cur, scope, Usage::Normal, depth + 1, source);
                }
            }
            Expression::ParenthesizedExpression(p) => {
                self.resolve_expr(&p.expression, scope, usage, depth + 1, source);
            }
            Expression::TSAsExpression(t) => {
                self.resolve_expr(&t.expression, scope, usage, depth + 1, source);
            }
            Expression::TSSatisfiesExpression(t) => {
                self.resolve_expr(&t.expression, scope, usage, depth + 1, source);
            }
            Expression::TSNonNullExpression(t) => {
                self.resolve_expr(&t.expression, scope, usage, depth + 1, source);
            }
            Expression::TSTypeAssertion(t) => {
                self.resolve_expr(&t.expression, scope, usage, depth + 1, source);
            }
            Expression::TSInstantiationExpression(t) => {
                self.resolve_expr(&t.expression, scope, usage, depth + 1, source);
            }
            Expression::ConditionalExpression(c) => {
                self.resolve_expr(&c.test, scope, Usage::Normal, depth + 1, source);
                self.resolve_expr(&c.consequent, scope, usage, depth + 1, source);
                self.resolve_expr(&c.alternate, scope, usage, depth + 1, source);
            }
            Expression::LogicalExpression(l) => {
                let left_usage = if usage == Usage::SafeRead {
                    Usage::SafeRead
                } else {
                    Usage::Normal
                };
                self.resolve_expr(&l.left, scope, left_usage, depth + 1, source);
                self.resolve_expr(&l.right, scope, usage, depth + 1, source);
            }
            Expression::CallExpression(c) => {
                // Calling `x()` directly on a const identifier is safe for `x`, calling `x.m()` is not.
                let callee_usage = if matches!(strip_ts_and_parens(&c.callee), Expression::Identifier(_)) {
                    Usage::SafeRead
                } else {
                    Usage::Normal
                };
                self.resolve_expr(&c.callee, scope, callee_usage, depth + 1, source);
                let arg_usage = if self.is_safe_reader_callee(&c.callee, source) {
                    Usage::SafeRead
                } else {
                    Usage::Normal
                };
                for arg in &c.arguments {
                    match arg {
                        Argument::SpreadElement(s) => {
                            self.resolve_expr(&s.argument, scope, Usage::SafeRead, depth + 1, source);
                        }
                        other => {
                            if let Some(e) = other.as_expression() {
                                self.resolve_expr(e, scope, arg_usage, depth + 1, source);
                            }
                        }
                    }
                }
            }
            Expression::NewExpression(n) => {
                self.resolve_expr(&n.callee, scope, Usage::Normal, depth + 1, source);
                for arg in &n.arguments {
                    match arg {
                        Argument::SpreadElement(s) => {
                            self.resolve_expr(&s.argument, scope, Usage::SafeRead, depth + 1, source);
                        }
                        other => {
                            if let Some(e) = other.as_expression() {
                                self.resolve_expr(e, scope, Usage::Normal, depth + 1, source);
                            }
                        }
                    }
                }
            }
            Expression::ObjectExpression(o) => {
                for p in &o.properties {
                    match p {
                        ObjectPropertyKind::SpreadProperty(s) => {
                            self.resolve_expr(&s.argument, scope, Usage::SafeRead, depth + 1, source);
                        }
                        ObjectPropertyKind::ObjectProperty(prop) => {
                            if prop.computed {
                                if let Some(ke) = prop.key.as_expression() {
                                    self.resolve_expr(ke, scope, Usage::Normal, depth + 1, source);
                                }
                            }
                            self.resolve_expr(&prop.value, scope, Usage::Normal, depth + 1, source);
                        }
                    }
                }
            }
            Expression::ArrayExpression(a) => {
                for el in &a.elements {
                    match el {
                        ArrayExpressionElement::SpreadElement(s) => {
                            self.resolve_expr(&s.argument, scope, Usage::SafeRead, depth + 1, source);
                        }
                        ArrayExpressionElement::Elision(_) => {}
                        other => {
                            if let Some(e) = other.as_expression() {
                                self.resolve_expr(e, scope, Usage::Normal, depth + 1, source);
                            }
                        }
                    }
                }
            }
            Expression::AssignmentExpression(a) => {
                self.resolve_assign_target(&a.left, scope, depth + 1, source);
                self.resolve_expr(&a.right, scope, Usage::Normal, depth + 1, source);
            }
            Expression::UpdateExpression(u) => {
                match &u.argument {
                    SimpleAssignmentTarget::AssignmentTargetIdentifier(id) => {
                        if let Some(decl_id) = self.lookup_in(scope, id.name.as_str()) {
                            self.ref_to_decl.insert(id.span.start, decl_id);
                            self.all_refs.push((id.span.start, decl_id));
                            self.decls[decl_id].mutated = true;
                        }
                    }
                    SimpleAssignmentTarget::StaticMemberExpression(m) => {
                        self.mark_mutated_root(&m.object, scope);
                        self.resolve_expr(&m.object, scope, Usage::Mutated, depth + 1, source);
                    }
                    SimpleAssignmentTarget::ComputedMemberExpression(m) => {
                        self.mark_mutated_root(&m.object, scope);
                        self.resolve_expr(&m.object, scope, Usage::Mutated, depth + 1, source);
                        self.resolve_expr(&m.expression, scope, Usage::Normal, depth + 1, source);
                    }
                    _ => {}
                }
            }
            Expression::UnaryExpression(u) => {
                let inner_usage = if u.operator == UnaryOperator::Delete {
                    self.mark_mutated_root(&u.argument, scope);
                    Usage::Mutated
                } else {
                    Usage::SafeRead
                };
                self.resolve_expr(&u.argument, scope, inner_usage, depth + 1, source);
            }
            Expression::BinaryExpression(b) => {
                self.resolve_expr(&b.left, scope, Usage::Normal, depth + 1, source);
                self.resolve_expr(&b.right, scope, Usage::Normal, depth + 1, source);
            }
            Expression::SequenceExpression(s) => {
                for e in &s.expressions {
                    self.resolve_expr(e, scope, Usage::Normal, depth + 1, source);
                }
            }
            Expression::TemplateLiteral(t) => {
                for e in &t.expressions {
                    self.resolve_expr(e, scope, Usage::Normal, depth + 1, source);
                }
            }
            Expression::TaggedTemplateExpression(t) => {
                self.resolve_expr(&t.tag, scope, Usage::Normal, depth + 1, source);
                for e in &t.quasi.expressions {
                    self.resolve_expr(e, scope, Usage::Normal, depth + 1, source);
                }
            }
            Expression::AwaitExpression(a) => {
                self.resolve_expr(&a.argument, scope, Usage::Normal, depth + 1, source);
            }
            Expression::YieldExpression(y) => {
                if let Some(arg) = &y.argument {
                    self.resolve_expr(arg, scope, Usage::Normal, depth + 1, source);
                }
            }
            Expression::ChainExpression(c) => match &c.expression {
                ChainElement::CallExpression(call) => {
                    self.resolve_expr(&call.callee, scope, Usage::Normal, depth + 1, source);
                    for arg in &call.arguments {
                        if let Some(e) = arg.as_expression() {
                            self.resolve_expr(e, scope, Usage::Normal, depth + 1, source);
                        }
                    }
                }
                ChainElement::StaticMemberExpression(m) => {
                    self.resolve_expr(&m.object, scope, Usage::Normal, depth + 1, source);
                }
                ChainElement::ComputedMemberExpression(m) => {
                    self.resolve_expr(&m.object, scope, Usage::Normal, depth + 1, source);
                    self.resolve_expr(&m.expression, scope, Usage::Normal, depth + 1, source);
                }
                ChainElement::TSNonNullExpression(t) => {
                    self.resolve_expr(&t.expression, scope, Usage::Normal, depth + 1, source);
                }
                _ => {}
            },
            Expression::FunctionExpression(f) => self.resolve_function(f, scope, depth + 1, source),
            Expression::ArrowFunctionExpression(a) => self.resolve_arrow(a, scope, depth + 1, source),
            Expression::ClassExpression(c) => self.resolve_class(c, scope, depth + 1, source),
            Expression::JSXElement(el) => self.resolve_jsx_element(el, scope, depth + 1, source),
            Expression::JSXFragment(fr) => {
                for ch in &fr.children {
                    self.resolve_jsx_child(ch, scope, depth + 1, source);
                }
            }
            Expression::PrivateFieldExpression(p) => {
                self.resolve_expr(&p.object, scope, Usage::Normal, depth + 1, source);
            }
            Expression::PrivateInExpression(p) => {
                self.resolve_expr(&p.right, scope, Usage::Normal, depth + 1, source);
            }
            Expression::ImportExpression(i) => {
                self.resolve_expr(&i.source, scope, Usage::Normal, depth + 1, source);
            }
            _ => {}
        }
    }

    fn resolve_jsx_element(&mut self, el: &'a JSXElement<'a>, scope: ScopeId, depth: usize, source: &'a str) {
        if depth > MAX_AST_DEPTH {
            return;
        }
        if let JSXElementName::IdentifierReference(id) = &el.opening_element.name {
            if let Some(decl_id) = self.lookup_in(scope, id.name.as_str()) {
                self.ref_to_decl.insert(id.span.start, decl_id);
                self.all_refs.push((id.span.start, decl_id));
            }
        }
        if self.collect_components {
            let opening = &el.opening_element;
            let binding = match &opening.name {
                JSXElementName::IdentifierReference(id) => self.lookup_span(id.span.start),
                JSXElementName::MemberExpression(member) => match &member.object {
                    JSXMemberExpressionObject::IdentifierReference(id) => self.lookup_in(scope, id.name.as_str()),
                    _ => None,
                },
                _ => None,
            };
            if let Some(id) = binding {
                let matches_import = match (&self.decl(id).kind, &opening.name) {
                    (DeclKind::ImportNamed { specifier, .. }, JSXElementName::IdentifierReference(_))
                    | (DeclKind::ImportNamespace { specifier }, JSXElementName::MemberExpression(_)) => specifier == "cordwain",
                    _ => false,
                };
                if matches_import {
                    self.jsx_uses.push((id, opening));
                }
            }
        }
        for attr in &el.opening_element.attributes {
            match attr {
                JSXAttributeItem::Attribute(a) => {
                    if let Some(val) = &a.value {
                        match val {
                            JSXAttributeValue::ExpressionContainer(c) => {
                                if let Some(e) = c.expression.as_expression() {
                                    self.resolve_expr(e, scope, Usage::Normal, depth + 1, source);
                                }
                            }
                            JSXAttributeValue::Element(e) => self.resolve_jsx_element(e, scope, depth + 1, source),
                            JSXAttributeValue::Fragment(f) => {
                                for ch in &f.children {
                                    self.resolve_jsx_child(ch, scope, depth + 1, source);
                                }
                            }
                            JSXAttributeValue::StringLiteral(_) => {}
                        }
                    }
                }
                JSXAttributeItem::SpreadAttribute(s) => {
                    self.resolve_expr(&s.argument, scope, Usage::SafeRead, depth + 1, source);
                }
            }
        }
        for ch in &el.children {
            self.resolve_jsx_child(ch, scope, depth + 1, source);
        }
    }

    fn resolve_jsx_child(&mut self, ch: &'a JSXChild<'a>, scope: ScopeId, depth: usize, source: &'a str) {
        match ch {
            JSXChild::Element(e) => self.resolve_jsx_element(e, scope, depth + 1, source),
            JSXChild::Fragment(f) => {
                for c in &f.children {
                    self.resolve_jsx_child(c, scope, depth + 1, source);
                }
            }
            JSXChild::ExpressionContainer(c) => {
                if let Some(e) = c.expression.as_expression() {
                    self.resolve_expr(e, scope, Usage::Normal, depth + 1, source);
                }
            }
            JSXChild::Spread(s) => {
                self.resolve_expr(&s.expression, scope, Usage::SafeRead, depth + 1, source);
            }
            JSXChild::Text(_) => {}
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Usage {
    Normal,
    SafeRead,
    Mutated,
}

pub fn strip_ts_and_parens<'a>(mut expr: &'a Expression<'a>) -> &'a Expression<'a> {
    loop {
        match expr {
            Expression::ParenthesizedExpression(p) => expr = &p.expression,
            Expression::TSAsExpression(t) => expr = &t.expression,
            Expression::TSSatisfiesExpression(t) => expr = &t.expression,
            Expression::TSNonNullExpression(t) => expr = &t.expression,
            Expression::TSTypeAssertion(t) => expr = &t.expression,
            Expression::TSInstantiationExpression(t) => expr = &t.expression,
            _ => return expr,
        }
    }
}

fn is_as_const(expr: &Expression<'_>) -> bool {
    if let Expression::TSAsExpression(t) = expr {
        if let TSType::TSTypeReference(tr) = &t.type_annotation {
            if let TSTypeName::IdentifierReference(id) = &tr.type_name {
                return id.name.as_str() == "const";
            }
        }
    }
    false
}

pub fn is_obj_or_arr(expr: &Expression<'_>) -> bool {
    matches!(expr, Expression::ObjectExpression(_) | Expression::ArrayExpression(_))
}

pub fn module_export_name(name: &ModuleExportName<'_>) -> String {
    match name {
        ModuleExportName::IdentifierName(i) => i.name.as_str().to_string(),
        ModuleExportName::IdentifierReference(i) => i.name.as_str().to_string(),
        ModuleExportName::StringLiteral(s) => s.value.as_str().to_string(),
    }
}

pub fn static_prop_name(key: &PropertyKey<'_>) -> Option<String> {
    match key {
        PropertyKey::StaticIdentifier(id) => Some(id.name.as_str().to_string()),
        PropertyKey::StringLiteral(s) => Some(s.value.as_str().to_string()),
        PropertyKey::NumericLiteral(n) => Some(crate::value::format_js_number(n.value)),
        PropertyKey::TemplateLiteral(t) if t.expressions.is_empty() => {
            t.quasis.first().map(|q| {
                q.value
                    .cooked
                    .as_ref()
                    .map(|c| c.as_str())
                    .unwrap_or_else(|| q.value.raw.as_str())
                    .to_string()
            })
        }
        other => {
            if let Some(expr) = other.as_expression() {
                match strip_ts_and_parens(expr) {
                    Expression::StringLiteral(s) => Some(s.value.as_str().to_string()),
                    Expression::TemplateLiteral(t) if t.expressions.is_empty() => {
                        t.quasis.first().map(|q| {
                            q.value
                                .cooked
                                .as_ref()
                                .map(|c| c.as_str())
                                .unwrap_or_else(|| q.value.raw.as_str())
                                .to_string()
                        })
                    }
                    _ => None,
                }
            } else {
                None
            }
        }
    }
}

pub fn slice_span<'a>(source: &'a str, span: oxc_span::Span) -> &'a str {
    let start = (span.start as usize).min(source.len());
    let end = (span.end as usize).min(source.len()).max(start);
    if source.is_char_boundary(start) && source.is_char_boundary(end) {
        &source[start..end]
    } else {
        ""
    }
}
