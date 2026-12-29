//! Native CLI binary for Cordwain: `cordwain check` and `cordwain explain` (with `--json`).

use std::collections::{BTreeMap, BTreeSet};
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process;
use std::time::Instant;

use cordwain_compiler::compile::{compile, CompileOptions};
use cordwain_compiler::config::Config;
use cordwain_compiler::diagnostics::{frame, write_diagnostic_json, Diagnostic};
use cordwain_compiler::edits::{apply_edits, Edit};
use cordwain_compiler::evaluate::ExternalConstants;
use cordwain_compiler::exports::extract_exports;
use cordwain_compiler::ir::{write_call_ir, CallIr, IR_VERSION};
use cordwain_compiler::json::{self, write_str};
use cordwain_compiler::native_matrix::platform_matrix_json;

const HELP: &str = "Cordwain compiler CLI\n\n  cordwain check [paths...] [--json] [--fix] [--config file.json] [--target web|native|ios|android|host]\n  cordwain explain <file>:<line>[:<col>] [--json] [--ir] [--config file.json] [--target web|native|ios|android|host]\n  cordwain matrix [--json]\n";

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    if args.is_empty() || matches!(args[0].as_str(), "-h" | "--help") {
        print!("{HELP}");
        process::exit(0);
    }
    match args[0].as_str() {
        "check" => run_check(&args[1..]),
        "explain" => run_explain(&args[1..]),
        "matrix" => {
            println!("{}", platform_matrix_json());
        }
        "bench-internal" => run_bench(&args[1..]),
        other => {
            eprintln!("Unknown command \"{other}\".\n\n{HELP}");
            process::exit(2);
        }
    }
}

fn load_config(path: Option<&str>) -> Config {
    let Some(p) = path else {
        return Config::default_config();
    };
    let text = match fs::read_to_string(p) {
        Ok(t) => t,
        Err(e) => {
            eprintln!("Could not read config \"{p}\": {e}");
            process::exit(2);
        }
    };
    let parsed = match json::parse(&text) {
        Ok(v) => v,
        Err(e) => {
            eprintln!("Invalid config JSON \"{p}\": {e}");
            process::exit(2);
        }
    };
    match Config::from_json(&parsed) {
        Ok(c) => c,
        Err(e) => {
            eprintln!("Invalid config \"{p}\": {e}");
            process::exit(2);
        }
    }
}

fn is_source_file(path: &Path) -> bool {
    let Some(ext) = path.extension().and_then(|e| e.to_str()) else {
        return false;
    };
    matches!(ext, "ts" | "tsx" | "mts" | "cts" | "js" | "jsx" | "mjs" | "cjs")
}

fn collect_files(paths: &[String], out: &mut Vec<PathBuf>) {
    for raw in paths {
        let p = PathBuf::from(raw);
        walk_path(&p, out);
    }
    out.sort();
    out.dedup();
}

fn walk_path(path: &Path, out: &mut Vec<PathBuf>) {
    let Ok(meta) = fs::symlink_metadata(path) else {
        return;
    };
    if meta.file_type().is_symlink() {
        return;
    }
    if meta.is_file() {
        if is_source_file(path) {
            out.push(path.to_path_buf());
        }
        return;
    }
    if meta.is_dir() {
        let Ok(entries) = fs::read_dir(path) else {
            return;
        };
        let mut children: Vec<PathBuf> = Vec::new();
        for entry in entries.flatten() {
            let name = entry.file_name();
            let name_s = name.to_string_lossy();
            if name_s == "node_modules" || name_s == "dist" || name_s == "target" || name_s.starts_with('.') {
                continue;
            }
            children.push(entry.path());
        }
        children.sort();
        for c in children {
            walk_path(&c, out);
        }
    }
}

fn resolve_relative_file(from_file: &Path, specifier: &str) -> Option<PathBuf> {
    if !specifier.starts_with('.') {
        return None;
    }
    let dir = from_file.parent()?;
    let base = dir.join(specifier);
    let candidates = [
        base.clone(),
        base.with_extension("ts"),
        base.with_extension("tsx"),
        base.with_extension("js"),
        base.with_extension("jsx"),
        base.join("index.ts"),
        base.join("index.tsx"),
        base.join("index.js"),
    ];
    for c in candidates {
        if c.is_file() {
            return fs::canonicalize(&c).ok().or(Some(c));
        }
    }
    None
}

fn gather_externals_for(
    file: &Path,
    source: &str,
    config: &Config,
    sources: &[String],
    export_cache: &mut BTreeMap<PathBuf, BTreeMap<String, cordwain_compiler::evaluate::Known>>,
) -> ExternalConstants {
    let mut externals = ExternalConstants::new();
    // Fast scan for relative import specifiers in `from "./..."` / `from '../...'`.
    for line in source.lines() {
        if !line.contains("from") {
            continue;
        }
        let mut rest = line;
        while let Some(pos) = rest.find("from") {
            rest = &rest[pos + 4..];
            let trimmed = rest.trim_start();
            let quote_ch = match trimmed.as_bytes().first() {
                Some(b'"') => '"',
                Some(b'\'') => '\'',
                _ => continue,
            };
            let after = &trimmed[1..];
            let Some(end) = after.find(quote_ch) else {
                continue;
            };
            let spec = &after[..end];
            if !spec.starts_with('.') {
                continue;
            }
            if let Some(target_path) = resolve_relative_file(file, spec) {
                let constants = if let Some(cached) = export_cache.get(&target_path) {
                    cached.clone()
                } else {
                    let dep_src = fs::read_to_string(&target_path).unwrap_or_default();
                    let empty = ExternalConstants::new();
                    let extracted = extract_exports(
                        &dep_src,
                        &target_path.to_string_lossy(),
                        config,
                        sources,
                        &empty,
                    );
                    export_cache.insert(target_path.clone(), extracted.constants.clone());
                    extracted.constants
                };
                if !constants.is_empty() {
                    externals.insert(spec.to_string(), constants);
                }
            }
        }
    }
    externals
}

fn default_sources() -> Vec<String> {
    vec!["cordwain".to_string(), "cordwain/style".to_string()]
}

fn run_check(args: &[String]) {
    let mut json_mode = false;
    let mut fix_mode = false;
    let mut config_path: Option<String> = None;
    let mut target = "web".to_string();
    let mut sources = default_sources();
    let mut paths: Vec<String> = Vec::new();

    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--json" => json_mode = true,
            "--fix" => fix_mode = true,
            "--config" => {
                i += 1;
                config_path = args.get(i).cloned();
            }
            "--target" => {
                i += 1;
                if let Some(t) = args.get(i) {
                    target = t.clone();
                }
            }
            "--source" => {
                i += 1;
                if let Some(s) = args.get(i) {
                    sources.push(s.clone());
                }
            }
            a if a.starts_with("--") => {
                eprintln!("Unknown flag \"{a}\".");
                process::exit(2);
            }
            p => paths.push(p.to_string()),
        }
        i += 1;
    }
    if paths.is_empty() {
        paths.push(".".to_string());
    }

    let config = load_config(config_path.as_deref());
    let mut files = Vec::new();
    collect_files(&paths, &mut files);

    let mut export_cache = BTreeMap::new();
    let mut all_diags: Vec<(String, Diagnostic, String)> = Vec::new();
    let mut fixed_count = 0usize;

    let threads = std::thread::available_parallelism()
        .map(|n| n.get().min(8))
        .unwrap_or(1);
    if !fix_mode && files.len() >= 16 && threads > 1 {
        let chunk_size = files.len().div_ceil(threads);
        let parts: Vec<Vec<(String, Diagnostic, String)>> = std::thread::scope(|s| {
            let mut handles = Vec::with_capacity(threads);
            for chunk in files.chunks(chunk_size) {
                let cfg_ref = &config;
                let srcs_ref = &sources;
                let target_ref = target.as_str();
                handles.push(s.spawn(move || {
                    let mut local_cache = BTreeMap::new();
                    let mut local_diags = Vec::new();
                    for file in chunk {
                        let Ok(src) = fs::read_to_string(file) else {
                            continue;
                        };
                        let file_str = file.to_string_lossy().to_string();
                        let externals = gather_externals_for(file, &src, cfg_ref, srcs_ref, &mut local_cache);
                        let opts = CompileOptions {
                            config: cfg_ref,
                            sources: srcs_ref,
                            target: target_ref,
                            dev: false,
                            source_attributes: false,
                            root: "",
                            helpers_import: "virtual:cordwain/helpers",
                            insert_import: "virtual:cordwain/insert",
                            module_id: &file_str,
                            emit_code: false,
                            emit_map: false,
                            emit_ir: false,
                            externals: &externals,
                        };
                        let res = compile(&src, &file_str, &opts);
                        if !res.diagnostics.is_empty() {
                            for d in res.diagnostics {
                                local_diags.push((file_str.clone(), d, src.clone()));
                            }
                        }
                    }
                    local_diags
                }));
            }
            handles.into_iter().map(|h| h.join().unwrap_or_default()).collect()
        });
        for part in parts {
            all_diags.extend(part);
        }
    } else {
        for file in &files {
            let Ok(src) = fs::read_to_string(file) else {
                continue;
            };
            let file_str = file.to_string_lossy().to_string();
            let externals = gather_externals_for(file, &src, &config, &sources, &mut export_cache);
            let opts = CompileOptions {
                config: &config,
                sources: &sources,
                target: &target,
                dev: false,
                source_attributes: false,
                root: "",
                helpers_import: "virtual:cordwain/helpers",
                insert_import: "virtual:cordwain/insert",
                module_id: &file_str,
                emit_code: false,
                emit_map: false,
                emit_ir: false,
                externals: &externals,
            };
            let mut res = compile(&src, &file_str, &opts);

            if fix_mode && !res.diagnostics.is_empty() {
                // Convert UTF-16 fix ranges back to UTF-8 byte offsets and apply non-overlapping fixes.
                let byte_of_u16 = |u16_off: usize| -> usize {
                    let mut cur_u16 = 0usize;
                    for (bi, ch) in src.char_indices() {
                        if cur_u16 == u16_off {
                            return bi;
                        }
                        cur_u16 += ch.len_utf16();
                    }
                    src.len()
                };
                let mut edits: Vec<Edit> = Vec::new();
                let mut last_end = 0usize;
                let mut fixes: Vec<(usize, usize, String)> = res
                    .diagnostics
                    .iter()
                    .filter_map(|d| d.fix.as_ref().map(|f| (byte_of_u16(f.start), byte_of_u16(f.end), f.text.clone())))
                    .collect();
                fixes.sort_by_key(|(s, e, _)| (*s, *e));
                for (s, e, text) in fixes {
                    if s >= last_end && e <= src.len() {
                        edits.push(Edit { start: s, end: e, text });
                        last_end = e;
                    }
                }
                if !edits.is_empty() {
                    if let Ok((updated, _)) = apply_edits(&src, &edits, &file_str) {
                        if fs::write(file, &updated).is_ok() {
                            fixed_count += edits.len();
                            res = compile(&updated, &file_str, &opts);
                            for d in res.diagnostics {
                                all_diags.push((file_str.clone(), d, updated.clone()));
                            }
                            continue;
                        }
                    }
                }
            }

            for d in res.diagnostics {
                all_diags.push((file_str.clone(), d, src.clone()));
            }
        }
    }

    let ok = all_diags.is_empty();
    if json_mode {
        let mut out = format!(
            "{{\"ok\":{},\"files\":{},\"fixed\":{},\"diagnostics\":[",
            if ok { "true" } else { "false" },
            files.len(),
            fixed_count
        );
        for (idx, (f, d, _)) in all_diags.iter().enumerate() {
            if idx > 0 {
                out.push(',');
            }
            write_diagnostic_json(&mut out, Some(f), d);
        }
        out.push_str("]}\n");
        print!("{out}");
    } else if ok {
        println!(
            "Checked {} files: no errors{}.",
            files.len(),
            if fixed_count > 0 { format!(" ({fixed_count} fixed)") } else { String::new() }
        );
    } else {
        for (f, d, src) in &all_diags {
            println!("{f}:{}:{} [{}] {}", d.line, d.column, d.code, d.message);
            println!("{}\n", frame(src, d));
        }
        println!("Found {} problem(s) across {} files.", all_diags.len(), files.len());
    }
    process::exit(if ok { 0 } else { 1 });
}

fn parse_location(spec: &str) -> Option<(String, usize, Option<usize>)> {
    // Handles `path/to/file.tsx:12` or `path/to/file.tsx:12:5` (also Windows drive letters).
    let parts: Vec<&str> = spec.rsplitn(3, ':').collect();
    if parts.len() >= 2 {
        if let Ok(last_num) = parts[0].parse::<usize>() {
            if parts.len() == 3 {
                if let Ok(mid_num) = parts[1].parse::<usize>() {
                    return Some((parts[2].to_string(), mid_num, Some(last_num)));
                }
            }
            let file_part = if parts.len() == 3 {
                format!("{}:{}", parts[2], parts[1])
            } else {
                parts[1].to_string()
            };
            return Some((file_part, last_num, None));
        }
    }
    Some((spec.to_string(), 0, None))
}

fn run_explain(args: &[String]) {
    let mut json_mode = false;
    let mut ir_mode = false;
    let mut config_path: Option<String> = None;
    let mut target = "web".to_string();
    let mut sources = default_sources();
    let mut loc_arg: Option<String> = None;

    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--json" => json_mode = true,
            "--ir" => ir_mode = true,
            "--config" => {
                i += 1;
                config_path = args.get(i).cloned();
            }
            "--target" => {
                i += 1;
                if let Some(t) = args.get(i) {
                    target = t.clone();
                }
            }
            "--source" => {
                i += 1;
                if let Some(s) = args.get(i) {
                    sources.push(s.clone());
                }
            }
            a if a.starts_with("--") => {
                eprintln!("Unknown flag \"{a}\".");
                process::exit(2);
            }
            p => loc_arg = Some(p.to_string()),
        }
        i += 1;
    }

    let Some(raw_loc) = loc_arg else {
        eprintln!("Missing file:line argument.\n\n{HELP}");
        process::exit(2);
    };
    let Some((file_str, line, col)) = parse_location(&raw_loc) else {
        eprintln!("Invalid location \"{raw_loc}\".");
        process::exit(2);
    };
    let src = match fs::read_to_string(&file_str) {
        Ok(s) => s,
        Err(e) => {
            eprintln!("Could not read \"{file_str}\": {e}");
            process::exit(2);
        }
    };
    let config = load_config(config_path.as_deref());
    let mut export_cache = BTreeMap::new();
    let externals = gather_externals_for(Path::new(&file_str), &src, &config, &sources, &mut export_cache);
    let opts = CompileOptions {
        config: &config,
        sources: &sources,
        target: &target,
        dev: false,
        source_attributes: false,
        root: "",
        helpers_import: "virtual:cordwain/helpers",
        insert_import: "virtual:cordwain/insert",
        module_id: &file_str,
        emit_code: false,
        emit_map: false,
        emit_ir: true,
        externals: &externals,
    };
    let res = compile(&src, &file_str, &opts);
    let matched: Vec<&CallIr> = res
        .calls_ir
        .iter()
        .filter(|c| {
            if line == 0 {
                return true;
            }
            let hits_call = c.span.line == line && col.is_none_or(|cc| c.span.column <= cc);
            hits_call || c.entries.iter().any(|e| e.span.line == line)
        })
        .collect();

    if json_mode {
        let mut out = format!("{{\"irVersion\":{IR_VERSION},\"file\":");
        write_str(&mut out, &file_str);
        out.push_str(",\"target\":");
        write_str(&mut out, &target);
        out.push_str(&format!(",\"line\":{line},\"calls\":["));
        for (idx, c) in matched.iter().enumerate() {
            if idx > 0 {
                out.push(',');
            }
            write_call_ir(&mut out, c);
        }
        out.push_str("],\"diagnostics\":[");
        for (idx, d) in res.diagnostics.iter().enumerate() {
            if idx > 0 {
                out.push(',');
            }
            write_diagnostic_json(&mut out, Some(&file_str), d);
        }
        out.push_str("]}\n");
        print!("{out}");
    } else if ir_mode {
        let mut out = format!("{{\"irVersion\":{IR_VERSION},\"file\":");
        write_str(&mut out, &file_str);
        out.push_str(",\"target\":");
        write_str(&mut out, &target);
        out.push_str(",\"calls\":[");
        for (idx, c) in matched.iter().enumerate() {
            if idx > 0 {
                out.push(',');
            }
            write_call_ir(&mut out, c);
        }
        out.push_str("]}\n");
        print!("{out}");
    } else if matched.is_empty() {
        println!("No Cordwain call found at {file_str}:{line}.");
    } else {
        for c in &matched {
            println!("{} ({}, target={}) at {}:{}:{}", c.kind, c.origin.as_str(), target, file_str, c.span.line, c.span.column);
            for e in &c.entries {
                let conds: Vec<&str> = e.conditions.iter().map(|cn| cn.name.as_str()).collect();
                let cond_txt = if conds.is_empty() {
                    String::new()
                } else {
                    format!(" [{}]", conds.join("+"))
                };
                let status = match &e.overridden_by {
                    None => "WON".to_string(),
                    Some(ov) => format!("LOST ({} to {} in layer {})", ov.reason, ov.property, ov.layer),
                };
                println!(
                    "  {} -> {}{}{}  ({})  [{}]",
                    e.property,
                    e.css_properties.join(", "),
                    if e.pseudo.is_empty() { "" } else { &e.pseudo },
                    cond_txt,
                    format_value_brief(&e.value),
                    status
                );
            }
        }
    }
    let _ = BTreeSet::<String>::new();
}

fn format_value_brief(v: &cordwain_compiler::ir::ValueIr) -> String {
    match v {
        cordwain_compiler::ir::ValueIr::Static { css, class_name, .. } => format!("{css} ({class_name})"),
        cordwain_compiler::ir::ValueIr::Dynamic { variable, class_name, .. } => format!("var({variable}) ({class_name})"),
        cordwain_compiler::ir::ValueIr::Branch { test, yes, no } => format!(
            "{test} ? {} : {}",
            yes.as_deref().map(format_value_brief).unwrap_or_else(|| "none".to_string()),
            no.as_deref().map(format_value_brief).unwrap_or_else(|| "none".to_string())
        ),
    }
}

/// Internal native benchmark helper: compiles all `.tsx` files in a directory cold (1 thread + parallel), then one file 50×.
fn run_bench(args: &[String]) {
    let Some(dir) = args.first() else {
        eprintln!("Usage: cordwain bench-internal <dir>");
        process::exit(2);
    };
    let mut files = Vec::new();
    collect_files(&[dir.clone()], &mut files);
    let loaded: Vec<(String, String)> = files
        .iter()
        .filter_map(|p| Some((p.to_string_lossy().to_string(), fs::read_to_string(p).ok()?)))
        .collect();
    let cfg = Config::default_config();
    let srcs = default_sources();
    let exts = ExternalConstants::new();

    let t0 = Instant::now();
    let mut total_atoms = 0usize;
    for (name, code) in &loaded {
        let mut opts = CompileOptions::simple(&cfg, &srcs, &exts);
        opts.emit_code = true;
        opts.emit_map = true;
        let res = compile(code, name, &opts);
        if !res.diagnostics.is_empty() {
            eprintln!("error in {name}: {:?}", res.diagnostics[0]);
            process::exit(1);
        }
        total_atoms += res.atoms.len();
    }
    let cold_ms = t0.elapsed().as_secs_f64() * 1000.0;

    let threads = std::thread::available_parallelism()
        .map(|n| n.get().min(8))
        .unwrap_or(1)
        .min(loaded.len().max(1));
    let tp0 = Instant::now();
    let parallel_atoms = if threads > 1 && loaded.len() >= 16 {
        let chunk_size = loaded.len().div_ceil(threads);
        let counts: Vec<usize> = std::thread::scope(|s| {
            let mut handles = Vec::with_capacity(threads);
            for chunk in loaded.chunks(chunk_size) {
                let cfg_ref = &cfg;
                let srcs_ref = &srcs;
                let exts_ref = &exts;
                handles.push(s.spawn(move || {
                    let mut sum = 0usize;
                    for (name, code) in chunk {
                        let mut opts = CompileOptions::simple(cfg_ref, srcs_ref, exts_ref);
                        opts.emit_code = true;
                        opts.emit_map = true;
                        let res = compile(code, name, &opts);
                        sum += res.atoms.len();
                    }
                    sum
                }));
            }
            handles.into_iter().map(|h| h.join().unwrap_or(0)).collect()
        });
        counts.into_iter().sum()
    } else {
        total_atoms
    };
    let cold_parallel_ms = tp0.elapsed().as_secs_f64() * 1000.0;

    let sample = &loaded[42.min(loaded.len().saturating_sub(1))];
    let mut single_times = Vec::with_capacity(50);
    for _ in 0..50 {
        let s0 = Instant::now();
        let mut opts = CompileOptions::simple(&cfg, &srcs, &exts);
        opts.emit_code = true;
        opts.emit_map = true;
        let _ = compile(&sample.1, &sample.0, &opts);
        single_times.push(s0.elapsed().as_secs_f64() * 1000.0);
    }
    single_times.sort_by(|a, b| a.total_cmp(b));
    let median = single_times[single_times.len() / 2];
    let min = single_times[0];
    println!(
        "{{\"modules\":{},\"totalAtoms\":{},\"parallelAtoms\":{},\"threads\":{},\"coldMs\":{:.1},\"coldParallelMs\":{:.1},\"singleMedianMs\":{:.3},\"singleMinMs\":{:.3}}}",
        loaded.len(),
        total_atoms,
        parallel_atoms,
        threads,
        cold_ms,
        cold_parallel_ms,
        median,
        min
    );
}
