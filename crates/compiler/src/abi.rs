//! Compact ABI for both WASM (`cdylib`) and JSON serialization.
//! Frame format for source-bearing calls:
//!   [meta_len: u32 LE][meta_json: UTF-8][source_len: u32 LE][source: UTF-8]
//! This avoids JSON-escaping large source files across the JS/WASM boundary.

use std::collections::BTreeMap;
use std::fmt::Write as _;
use std::sync::{Arc, Mutex, OnceLock};

use crate::atoms::Atom;
use crate::compile::{compile, Compilation, CompileOptions};
use crate::config::Config;
use crate::diagnostics::write_diagnostics_json;
use crate::evaluate::{ExternalConstants, Known};
use crate::exports::extract_exports;
use crate::host::write_host_bundle_json;
use crate::ir::{write_call_ir, write_keyframes_ir, IR_VERSION};
use crate::json::{self, write_str, Json};
use crate::native::write_native_table_module;
use crate::native_matrix::platform_matrix_json;
use crate::sheet;

pub const ABI_VERSION: u32 = 1;

static CONFIGS: OnceLock<Mutex<Vec<Arc<Config>>>> = OnceLock::new();
static LAST_LEN: OnceLock<Mutex<usize>> = OnceLock::new();

fn configs() -> &'static Mutex<Vec<Arc<Config>>> {
    CONFIGS.get_or_init(|| Mutex::new(vec![Arc::new(Config::default_config())]))
}

fn set_last_len(n: usize) {
    if let Ok(mut g) = LAST_LEN.get_or_init(|| Mutex::new(0)).lock() {
        *g = n;
    }
}

pub fn get_last_len() -> usize {
    LAST_LEN
        .get_or_init(|| Mutex::new(0))
        .lock()
        .map(|g| *g)
        .unwrap_or(0)
}

pub fn register_config(config_json: &str) -> Result<u32, String> {
    let parsed = json::parse(config_json)?;
    let cfg = Config::from_json(&parsed)?;
    let mut list = configs().lock().map_err(|_| "lock poisoned".to_string())?;
    let id = list.len() as u32;
    list.push(Arc::new(cfg));
    Ok(id)
}

pub fn get_config_arc(id: u32) -> Arc<Config> {
    configs()
        .lock()
        .ok()
        .and_then(|list| list.get(id as usize).cloned())
        .unwrap_or_else(|| Arc::new(Config::default_config()))
}

pub fn parse_externals(val: Option<&Json>) -> ExternalConstants {
    let mut out = ExternalConstants::new();
    let Some(obj) = val.and_then(Json::as_obj) else {
        return out;
    };
    for (spec, exports_val) in obj {
        if let Some(eobj) = exports_val.as_obj() {
            let mut map = BTreeMap::new();
            for (k, v) in eobj {
                map.insert(k.clone(), Known::from_json(v));
            }
            out.insert(spec.clone(), map);
        }
    }
    out
}

pub fn parse_frame(input: &[u8]) -> Result<(&str, &str), String> {
    if input.len() < 8 {
        return Err("truncated request frame".to_string());
    }
    let meta_len = u32::from_le_bytes([input[0], input[1], input[2], input[3]]) as usize;
    let meta_end = 4usize.checked_add(meta_len).ok_or("overflow")?;
    if meta_end + 4 > input.len() {
        return Err("truncated meta section".to_string());
    }
    let meta = std::str::from_utf8(&input[4..meta_end]).map_err(|_| "invalid utf-8 meta")?;
    let src_len = u32::from_le_bytes([
        input[meta_end],
        input[meta_end + 1],
        input[meta_end + 2],
        input[meta_end + 3],
    ]) as usize;
    let src_start = meta_end + 4;
    let src_end = src_start.checked_add(src_len).ok_or("overflow")?;
    if src_end > input.len() {
        return Err("truncated source section".to_string());
    }
    let source = std::str::from_utf8(&input[src_start..src_end]).map_err(|_| "invalid utf-8 source")?;
    Ok((meta, source))
}

pub fn write_atom_json(out: &mut String, a: &Atom) {
    out.push_str("{\"className\":");
    write_str(out, &a.class_name);
    out.push_str(",\"order\":");
    write_str(out, &a.order);
    out.push_str(",\"at\":[");
    for (i, at) in a.at.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        write_str(out, at);
    }
    out.push_str("],\"rule\":");
    write_str(out, &a.rule);
    out.push('}');
}

fn write_position(out: &mut String, name: &str, span: &crate::ir::SpanLoc) {
    out.push_str("{\"name\":");
    write_str(out, name);
    let _ = write!(out, ",\"start\":{},\"end\":{},\"line\":{},\"column\":{}",
        span.start, span.end, span.line, span.column);
}

pub fn compilation_to_json(file: &str, target: &str, res: &Compilation, emit_ir: bool) -> String {
    let cap = 512
        + res.atoms.len() * 140
        + res.edits_utf16.len() * 64
        + res.code.as_ref().map_or(0, |c| c.len() + c.len() / 8)
        + res.map.as_ref().map_or(0, |m| m.mappings.len() + m.source_content.len() + 128);
    let mut out = String::with_capacity(cap);
    out.push_str("{\"edits\":[");
    for (i, e) in res.edits_utf16.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let _ = write!(out, "{{\"start\":{},\"end\":{},\"text\":", e.start, e.end);
        write_str(&mut out, &e.text);
        out.push('}');
    }
    out.push_str("],\"atoms\":[");
    for (i, a) in res.atoms.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        write_atom_json(&mut out, a);
    }
    out.push_str("],\"keyframes\":");
    write_keyframes_ir(&mut out, &res.keyframes);
    out.push_str(",\"problems\":");
    write_diagnostics_json(&mut out, Some(file), &res.diagnostics);
    out.push_str(",\"helpers\":[");
    for (i, h) in res.helpers.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        write_str(&mut out, h);
    }
    let _ = write!(out, "],\"head\":{}", res.head_utf16);
    if let Some(ref code) = res.code {
        out.push_str(",\"code\":");
        write_str(&mut out, code);
    }
    if let Some(ref map) = res.map {
        out.push_str(",\"map\":");
        map.write_json(&mut out);
    }
    if !res.native_tables.is_empty() {
        out.push_str(",\"nativeTables\":");
        out.push_str(&write_native_table_module(&res.native_tables));
    }
    if let Some(ref hb) = res.host_bundle {
        out.push_str(",\"hostBundle\":");
        write_host_bundle_json(&mut out, hb);
    }
    out.push_str(",\"usedDeps\":{");
    for (i, (spec, names)) in res.used_deps.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        write_str(&mut out, spec);
        out.push_str(":[");
        for (j, n) in names.iter().enumerate() {
            if j > 0 {
                out.push(',');
            }
            write_str(&mut out, n);
        }
        out.push(']');
    }
    out.push('}');
    if matches!(target, "native" | "ios" | "android" | "host") {
        for (key, records) in [("componentImports", &res.component_imports), ("jsxUses", &res.jsx_uses)] {
            let _ = write!(out, ",\"{key}\":[");
            for (i, record) in records.iter().enumerate() {
                if i > 0 { out.push(','); }
                write_position(&mut out, &record.name, &record.span);
                let _ = write!(out, ",\"binding\":{}", record.binding);
                if !record.attributes.is_empty() {
                    out.push_str(",\"attributes\":[");
                    for (j, (name, span)) in record.attributes.iter().enumerate() {
                        if j > 0 { out.push(','); }
                        write_position(&mut out, name, span);
                        out.push('}');
                    }
                    out.push(']');
                }
                out.push('}');
            }
            out.push(']');
        }
    }
    if emit_ir {
        let _ = write!(out, ",\"ir\":{{\"irVersion\":{IR_VERSION},\"file\":");
        write_str(&mut out, file);
        out.push_str(",\"target\":");
        write_str(&mut out, target);
        out.push_str(",\"calls\":[");
        for (i, c) in res.calls_ir.iter().enumerate() {
            if i > 0 {
                out.push(',');
            }
            write_call_ir(&mut out, c);
        }
        out.push_str("]}");
    }
    out.push('}');
    out
}

pub fn handle_compile_frame(frame: &[u8]) -> String {
    let (meta_str, source) = match parse_frame(frame) {
        Ok(p) => p,
        Err(e) => return format!("{{\"error\":{}}}", json::quote(&e)),
    };
    let meta = match json::parse(meta_str) {
        Ok(m) => m,
        Err(e) => return format!("{{\"error\":{}}}", json::quote(&e)),
    };
    let config_id = meta.get("configId").and_then(Json::as_f64).unwrap_or(0.0) as u32;
    let config = if let Some(cfg_obj) = meta.get("config") {
        Arc::new(Config::from_json(cfg_obj).unwrap_or_else(|_| (*get_config_arc(config_id)).clone()))
    } else {
        get_config_arc(config_id)
    };
    let file = meta.get("file").and_then(Json::as_str).unwrap_or("module.tsx");
    let target = meta.get("target").and_then(Json::as_str).unwrap_or("web");
    let sources: Vec<String> = meta
        .get("sources")
        .and_then(Json::as_arr)
        .map(|a| a.iter().filter_map(Json::as_str).map(String::from).collect())
        .unwrap_or_else(|| vec!["cordwain".to_string(), "cordwain/style".to_string()]);
    let dev = meta.get("dev").and_then(Json::as_bool).unwrap_or(false);
    let source_attributes = meta.get("sourceAttributes").and_then(Json::as_bool).unwrap_or(false);
    let root = meta.get("root").and_then(Json::as_str).unwrap_or("");
    let helpers_import = meta
        .get("helpersImport")
        .and_then(Json::as_str)
        .unwrap_or("virtual:cordwain/helpers");
    let insert_import = meta
        .get("insertImport")
        .and_then(Json::as_str)
        .unwrap_or("virtual:cordwain/insert");
    let module_id = meta.get("moduleId").and_then(Json::as_str).unwrap_or(file);
    let emit_code = meta.get("emitCode").and_then(Json::as_bool).unwrap_or(false);
    let emit_map = meta.get("emitMap").and_then(Json::as_bool).unwrap_or(false);
    let emit_ir = meta.get("emitIr").and_then(Json::as_bool).unwrap_or(false);
    let externals = parse_externals(meta.get("externals"));

    let opts = CompileOptions {
        config: &config,
        sources: &sources,
        target,
        dev,
        source_attributes,
        root,
        helpers_import,
        insert_import,
        module_id,
        emit_code,
        emit_map,
        emit_ir,
        externals: &externals,
    };
    let res = compile(source, file, &opts);
    compilation_to_json(file, target, &res, emit_ir)
}

pub fn handle_explain_frame(frame: &[u8]) -> String {
    let (meta_str, source) = match parse_frame(frame) {
        Ok(p) => p,
        Err(e) => return format!("{{\"error\":{}}}", json::quote(&e)),
    };
    let meta = match json::parse(meta_str) {
        Ok(m) => m,
        Err(e) => return format!("{{\"error\":{}}}", json::quote(&e)),
    };
    let config_id = meta.get("configId").and_then(Json::as_f64).unwrap_or(0.0) as u32;
    let config = if let Some(cfg_obj) = meta.get("config") {
        Arc::new(Config::from_json(cfg_obj).unwrap_or_else(|_| (*get_config_arc(config_id)).clone()))
    } else {
        get_config_arc(config_id)
    };
    let file = meta.get("file").and_then(Json::as_str).unwrap_or("module.tsx");
    let target = meta.get("target").and_then(Json::as_str).unwrap_or("web");
    let line = meta.get("line").and_then(Json::as_f64).unwrap_or(0.0) as usize;
    let column = meta.get("column").and_then(Json::as_f64).map(|n| n as usize);
    let sources: Vec<String> = meta
        .get("sources")
        .and_then(Json::as_arr)
        .map(|a| a.iter().filter_map(Json::as_str).map(String::from).collect())
        .unwrap_or_else(|| vec!["cordwain".to_string(), "cordwain/style".to_string()]);
    let externals = parse_externals(meta.get("externals"));
    let opts = CompileOptions {
        config: &config,
        sources: &sources,
        target,
        dev: false,
        source_attributes: false,
        root: "",
        helpers_import: "virtual:cordwain/helpers",
        insert_import: "virtual:cordwain/insert",
        module_id: file,
        emit_code: false,
        emit_map: false,
        emit_ir: true,
        externals: &externals,
    };
    let res = compile(source, file, &opts);
    // Select call matching line (and optional column), or all calls if line == 0.
    let matched: Vec<_> = res
        .calls_ir
        .iter()
        .filter(|c| {
            if line == 0 {
                return true;
            }
            if c.span.line == line {
                if let Some(col) = column {
                    return c.span.column <= col;
                }
                return true;
            }
            false
        })
        .collect();
    let chosen: Vec<_> = if !matched.is_empty() {
        matched
    } else if line > 0 {
        // Fallback: call whose entries touch `line`
        res.calls_ir
            .iter()
            .filter(|c| c.entries.iter().any(|e| e.span.line == line))
            .collect()
    } else {
        Vec::new()
    };

    let mut out = format!("{{\"irVersion\":{IR_VERSION},\"file\":");
    write_str(&mut out, file);
    out.push_str(",\"target\":");
    write_str(&mut out, target);
    out.push_str(&format!(",\"line\":{line},\"calls\":["));
    for (i, c) in chosen.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        write_call_ir(&mut out, c);
    }
    out.push_str("],\"diagnostics\":");
    write_diagnostics_json(&mut out, Some(file), &res.diagnostics);
    out.push('}');
    out
}

pub fn handle_extract_exports_frame(frame: &[u8]) -> String {
    let (meta_str, source) = match parse_frame(frame) {
        Ok(p) => p,
        Err(e) => return format!("{{\"error\":{}}}", json::quote(&e)),
    };
    let meta = match json::parse(meta_str) {
        Ok(m) => m,
        Err(e) => return format!("{{\"error\":{}}}", json::quote(&e)),
    };
    let config_id = meta.get("configId").and_then(Json::as_f64).unwrap_or(0.0) as u32;
    let config = get_config_arc(config_id);
    let file = meta.get("file").and_then(Json::as_str).unwrap_or("module.ts");
    let sources: Vec<String> = meta
        .get("sources")
        .and_then(Json::as_arr)
        .map(|a| a.iter().filter_map(Json::as_str).map(String::from).collect())
        .unwrap_or_else(|| vec!["cordwain".to_string(), "cordwain/style".to_string()]);
    let externals = parse_externals(meta.get("externals"));
    let exported = extract_exports(source, file, &config, &sources, &externals);
    exported.to_json_string()
}

pub fn handle_print_css_json(req_str: &str) -> String {
    let req = match json::parse(req_str) {
        Ok(r) => r,
        Err(e) => return format!("{{\"error\":{}}}", json::quote(&e)),
    };
    let config_id = req.get("configId").and_then(Json::as_f64).unwrap_or(0.0) as u32;
    let config = if let Some(cfg_obj) = req.get("config") {
        Arc::new(Config::from_json(cfg_obj).unwrap_or_else(|_| (*get_config_arc(config_id)).clone()))
    } else {
        get_config_arc(config_id)
    };
    let include_tokens = req.get("tokens").and_then(Json::as_bool).unwrap_or(false);
    let mut atoms = Vec::new();
    if let Some(arr) = req.get("atoms").and_then(Json::as_arr) {
        for item in arr {
            let Some(o) = item.as_obj() else { continue };
            let class_name = o.get("className").and_then(Json::as_str).unwrap_or("").to_string();
            let order = o.get("order").and_then(Json::as_str).unwrap_or("").to_string();
            let rule = o.get("rule").and_then(Json::as_str).unwrap_or("").to_string();
            let at = o
                .get("at")
                .and_then(Json::as_arr)
                .map(|a| a.iter().filter_map(Json::as_str).map(String::from).collect())
                .unwrap_or_default();
            if !class_name.is_empty() {
                atoms.push(Atom { class_name, order, at, rule });
            }
        }
    }
    let mut extra_kf = BTreeMap::new();
    if let Some(kfs) = req.get("keyframes").and_then(Json::as_arr) {
        for item in kfs {
            if let (Some(n), Some(b)) = (
                item.get("name").and_then(Json::as_str),
                item.get("body").and_then(Json::as_str),
            ) {
                extra_kf.insert(n.to_string(), b.to_string());
            }
        }
    }
    match sheet::print(&atoms, &config, &extra_kf) {
        Ok(mut css) => {
            // Also include any standalone keyframes declared with keyframes().
            let mut standalone_kf = String::new();
            for (name, body) in &extra_kf {
                let rule = format!("@keyframes {name}{{{body}}}");
                if !css.contains(&rule) {
                    standalone_kf.push_str(&rule);
                    standalone_kf.push('\n');
                }
            }
            if !standalone_kf.is_empty() {
                css = format!("{standalone_kf}{css}");
            }
            let full = if include_tokens {
                format!("{}{css}", config.theme_css())
            } else {
                css
            };
            format!("{{\"css\":{}}}", json::quote(&full))
        }
        Err(e) => format!("{{\"error\":{}}}", json::quote(&e)),
    }
}

// --- WASM C-ABI exports (no wasm-bindgen bloat) ---

fn write_result_bytes(bytes: &[u8]) -> *mut u8 {
    set_last_len(bytes.len());
    if bytes.is_empty() {
        return std::ptr::null_mut();
    }
    let mut boxed = bytes.to_vec().into_boxed_slice();
    let ptr = boxed.as_mut_ptr();
    std::mem::forget(boxed);
    ptr
}

fn write_result_string(s: String) -> *mut u8 {
    let bytes = s.into_bytes();
    set_last_len(bytes.len());
    if bytes.is_empty() {
        return std::ptr::null_mut();
    }
    let mut boxed = bytes.into_boxed_slice();
    let ptr = boxed.as_mut_ptr();
    std::mem::forget(boxed);
    ptr
}

#[unsafe(no_mangle)]
pub extern "C" fn abi_version() -> u32 {
    ABI_VERSION
}

#[unsafe(no_mangle)]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    if len == 0 {
        return std::ptr::null_mut();
    }
    let mut buf = vec![0u8; len].into_boxed_slice();
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn dealloc(ptr: *mut u8, len: usize) {
    if ptr.is_null() || len == 0 {
        return;
    }
    let slice = std::ptr::slice_from_raw_parts_mut(ptr, len);
    let _ = unsafe { Box::from_raw(slice) };
}

#[unsafe(no_mangle)]
pub extern "C" fn result_len() -> usize {
    get_last_len()
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn set_config(ptr: *const u8, len: usize) -> i32 {
    if ptr.is_null() {
        return -1;
    }
    let slice = unsafe { std::slice::from_raw_parts(ptr, len) };
    let Ok(s) = std::str::from_utf8(slice) else {
        return -1;
    };
    match register_config(s) {
        Ok(id) => id as i32,
        Err(_) => -1,
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn compile_module(ptr: *const u8, len: usize) -> *mut u8 {
    if ptr.is_null() {
        return write_result_bytes(br#"{"error":"null pointer"}"#);
    }
    let slice = unsafe { std::slice::from_raw_parts(ptr, len) };
    let out = handle_compile_frame(slice);
    write_result_string(out)
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn explain_module(ptr: *const u8, len: usize) -> *mut u8 {
    if ptr.is_null() {
        return write_result_bytes(br#"{"error":"null pointer"}"#);
    }
    let slice = unsafe { std::slice::from_raw_parts(ptr, len) };
    let out = handle_explain_frame(slice);
    write_result_string(out)
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn extract_module_exports(ptr: *const u8, len: usize) -> *mut u8 {
    if ptr.is_null() {
        return write_result_bytes(br#"{"error":"null pointer"}"#);
    }
    let slice = unsafe { std::slice::from_raw_parts(ptr, len) };
    let out = handle_extract_exports_frame(slice);
    write_result_string(out)
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn print_stylesheet(ptr: *const u8, len: usize) -> *mut u8 {
    if ptr.is_null() {
        return write_result_bytes(br#"{"error":"null pointer"}"#);
    }
    let slice = unsafe { std::slice::from_raw_parts(ptr, len) };
    let Ok(s) = std::str::from_utf8(slice) else {
        return write_result_bytes(br#"{"error":"invalid utf-8"}"#);
    };
    let out = handle_print_css_json(s);
    write_result_string(out)
}

#[unsafe(no_mangle)]
pub extern "C" fn platform_matrix() -> *mut u8 {
    write_result_string(platform_matrix_json())
}
