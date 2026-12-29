//! Intermediate Representation (IR v1) matching docs/ir.md.

use crate::atoms::Origin;
use crate::conditions::Condition;
use crate::json::write_str;

pub const IR_VERSION: u32 = 1;

#[derive(Debug, Clone)]
pub struct SpanLoc {
    pub start: usize,
    pub end: usize,
    pub line: usize,
    pub column: usize,
}

#[derive(Debug, Clone)]
pub enum ValueIr {
    Static {
        raw: String,
        css: String,
        class_name: String,
    },
    Dynamic {
        expression: String,
        variable: String,
        mode: u8,
        path: String,
        sure: bool,
        class_name: String,
    },
    Branch {
        test: String,
        yes: Option<Box<ValueIr>>,
        no: Option<Box<ValueIr>>,
    },
}

#[derive(Debug, Clone)]
pub struct OverrideIr {
    pub reason: &'static str, // "more-specific" | "later-argument" | "base-reset"
    pub property: String,
    pub layer: usize,
    pub span: SpanLoc,
}

#[derive(Debug, Clone)]
pub struct EntryIr {
    pub property: String,
    pub longhand: String,
    pub css_properties: Vec<String>,
    pub pseudo: String,
    pub conditions: Vec<Condition>,
    pub origin: Origin,
    pub level: i8,
    pub layer: usize,
    pub order: String,
    pub value: ValueIr,
    pub span: SpanLoc,
    pub overridden_by: Option<OverrideIr>,
}

#[derive(Debug, Clone)]
pub struct CallIr {
    pub kind: &'static str, // "style" | "baseStyle" | "variants" | "keyframes"
    pub origin: Origin,
    pub span: SpanLoc,
    pub entries: Vec<EntryIr>,
}

#[derive(Debug, Clone)]
pub struct KeyframeIr {
    pub name: String,
    pub body: String,
    pub span: SpanLoc,
}

fn write_span(out: &mut String, s: &SpanLoc) {
    out.push_str(&format!(
        "{{\"start\":{},\"end\":{},\"line\":{},\"column\":{}}}",
        s.start, s.end, s.line, s.column
    ));
}

fn write_condition(out: &mut String, c: &Condition) {
    out.push_str("{\"name\":");
    write_str(out, &c.name);
    out.push_str(",\"rank\":");
    write_str(out, &c.rank);
    out.push_str(",\"pseudo\":");
    match &c.pseudo {
        Some(p) => write_str(out, p),
        None => out.push_str("null"),
    }
    out.push_str(",\"ancestor\":");
    match &c.ancestor {
        Some(a) => write_str(out, a),
        None => out.push_str("null"),
    }
    out.push_str(",\"at\":");
    match &c.at {
        Some(a) => write_str(out, a),
        None => out.push_str("null"),
    }
    out.push_str(",\"platform\":");
    match &c.platform {
        Some(p) => write_str(out, p),
        None => out.push_str("null"),
    }
    out.push('}');
}

fn write_value(out: &mut String, v: &ValueIr) {
    match v {
        ValueIr::Static { raw, css, class_name } => {
            out.push_str("{\"kind\":\"static\",\"raw\":");
            write_str(out, raw);
            out.push_str(",\"css\":");
            write_str(out, css);
            out.push_str(",\"className\":");
            write_str(out, class_name);
            out.push('}');
        }
        ValueIr::Dynamic { expression, variable, mode, path, sure, class_name } => {
            out.push_str("{\"kind\":\"dynamic\",\"expression\":");
            write_str(out, expression);
            out.push_str(",\"variable\":");
            write_str(out, variable);
            out.push_str(&format!(",\"mode\":{mode},\"path\":"));
            write_str(out, path);
            out.push_str(&format!(",\"sure\":{},\"className\":", if *sure { "true" } else { "false" }));
            write_str(out, class_name);
            out.push('}');
        }
        ValueIr::Branch { test, yes, no } => {
            out.push_str("{\"kind\":\"branch\",\"test\":");
            write_str(out, test);
            out.push_str(",\"yes\":");
            match yes {
                Some(y) => write_value(out, y),
                None => out.push_str("null"),
            }
            out.push_str(",\"no\":");
            match no {
                Some(n) => write_value(out, n),
                None => out.push_str("null"),
            }
            out.push('}');
        }
    }
}

pub fn write_call_ir(out: &mut String, call: &CallIr) {
    out.push_str("{\"kind\":");
    write_str(out, call.kind);
    out.push_str(",\"origin\":");
    write_str(out, call.origin.as_str());
    out.push_str(",\"span\":");
    write_span(out, &call.span);
    out.push_str(",\"entries\":[");
    for (i, e) in call.entries.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str("{\"property\":");
        write_str(out, &e.property);
        out.push_str(",\"longhand\":");
        write_str(out, &e.longhand);
        out.push_str(",\"cssProperties\":[");
        for (j, cp) in e.css_properties.iter().enumerate() {
            if j > 0 {
                out.push(',');
            }
            write_str(out, cp);
        }
        out.push_str("],\"pseudo\":");
        write_str(out, &e.pseudo);
        out.push_str(",\"conditions\":[");
        for (j, c) in e.conditions.iter().enumerate() {
            if j > 0 {
                out.push(',');
            }
            write_condition(out, c);
        }
        out.push_str("],\"priority\":{\"origin\":");
        write_str(out, e.origin.as_str());
        out.push_str(&format!(",\"level\":{},\"layer\":{},\"order\":", e.level, e.layer));
        write_str(out, &e.order);
        out.push_str("},\"value\":");
        write_value(out, &e.value);
        out.push_str(",\"span\":");
        write_span(out, &e.span);
        out.push_str(",\"status\":");
        write_str(out, if e.overridden_by.is_some() { "overridden" } else { "active" });
        out.push_str(",\"overriddenBy\":");
        match &e.overridden_by {
            Some(ov) => {
                out.push_str("{\"reason\":");
                write_str(out, ov.reason);
                out.push_str(",\"property\":");
                write_str(out, &ov.property);
                out.push_str(&format!(",\"layer\":{},\"span\":", ov.layer));
                write_span(out, &ov.span);
                out.push('}');
            }
            None => out.push_str("null"),
        }
        out.push('}');
    }
    out.push_str("]}");
}

pub fn write_keyframes_ir(out: &mut String, kfs: &[KeyframeIr]) {
    out.push('[');
    for (i, kf) in kfs.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str("{\"name\":");
        write_str(out, &kf.name);
        out.push_str(",\"body\":");
        write_str(out, &kf.body);
        out.push_str(",\"span\":");
        write_span(out, &kf.span);
        out.push('}');
    }
    out.push(']');
}
