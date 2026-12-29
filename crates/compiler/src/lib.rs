pub mod abi;
pub mod atoms;
pub mod compile;
pub mod conditions;
pub mod config;
pub mod diagnostics;
pub mod edits;
pub mod evaluate;
pub mod exports;
pub mod host;
pub mod ir;
pub mod json;
pub mod native;
pub mod native_color;
pub mod native_matrix;
pub mod properties;
pub mod scope;
pub mod sheet;
pub mod tree;
pub mod value;

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;
    use crate::compile::{compile, CompileOptions};
    use crate::config::Config;
    use crate::edits::apply_edits;
    use crate::evaluate::{ExternalConstants, Known};
    use crate::exports::extract_exports;
    use crate::sheet;

    fn sources() -> Vec<String> {
        vec!["cordwain".to_string(), "cordwain/style".to_string()]
    }

    fn compile_str(body: &str) -> String {
        let cfg = Config::default_config();
        let srcs = sources();
        let exts = ExternalConstants::new();
        let head = "import { style, baseStyle, variants, keyframes } from \"cordwain\";\n";
        let full = format!("{head}{body}");
        let opts = CompileOptions::simple(&cfg, &srcs, &exts);
        let res = compile(&full, "a.tsx", &opts);
        assert!(
            res.diagnostics.is_empty(),
            "unexpected diagnostics: {:?}",
            res.diagnostics
        );
        let (code, _) = apply_edits(&full, &res.edits, "a.tsx").expect("apply edits");
        code[head.len()..].to_string()
    }

    #[test]
    fn static_jsx_spread_becomes_class_name() {
        let cfg = Config::default_config();
        let srcs = sources();
        let exts = ExternalConstants::new();
        let code = "import { style } from \"cordwain\";\nconst A = () => <div {...style({ px: 4, bg: \"surface\" === \"x\" ? \"ink\" : \"control\" })} id=\"a\" />;\n";
        let opts = CompileOptions::simple(&cfg, &srcs, &exts);
        let res = compile(code, "a.tsx", &opts);
        assert!(res.diagnostics.is_empty());
        assert!(res.atoms.iter().any(|a| a.rule == ".x-ps-4:not(#_){padding-inline-start:4px}"));
        let out = compile_str(
            r#"const A = () => <div {...style({ px: 4, bg: "surface" === "x" ? "ink" : "control" })} id="a" />;"#,
        );
        assert_eq!(out, r#"const A = () => <div className="x-ps-4 x-pe-4 x-bg-control" id="a" />;"#);
    }

    #[test]
    fn namespace_import_compiles() {
        let cfg = Config::default_config();
        let srcs = sources();
        let exts = ExternalConstants::new();
        let code = r#"import * as c from "cordwain"; const s = c.style({ px: 8, bg: "accent" });"#;
        let opts = CompileOptions::simple(&cfg, &srcs, &exts);
        let res = compile(code, "a.tsx", &opts);
        assert!(res.diagnostics.is_empty(), "{:?}", res.diagnostics);
        let (out, _) = apply_edits(code, &res.edits, "a.tsx").expect("edits");
        assert!(out.contains(r#"className: "x-ps-8 x-pe-8 x-bg-accent""#), "got {out}");
    }

    #[test]
    fn cross_module_constants_and_dep_tracking() {
        let cfg = Config::default_config();
        let srcs = sources();
        let empty = ExternalConstants::new();
        let tokens_src = r#"export const PAD = 16; export const UNUSED = 99; export const TONE = { bg: "raised" } as const;"#;
        let exported = extract_exports(tokens_src, "tokens.ts", &cfg, &srcs, &empty);
        assert_eq!(exported.constants.get("PAD"), Some(&Known::Num(16.0)));

        let mut exts = ExternalConstants::new();
        exts.insert("./tokens".to_string(), exported.constants);
        let code = r#"import { style } from "cordwain"; import { PAD, TONE } from "./tokens"; const s = style({ p: PAD, ...TONE });"#;
        let opts = CompileOptions::simple(&cfg, &srcs, &exts);
        let res = compile(code, "card.tsx", &opts);
        assert!(res.diagnostics.is_empty(), "{:?}", res.diagnostics);
        let (out, _) = apply_edits(code, &res.edits, "card.tsx").expect("edits");
        assert!(out.contains("x-pt-16 x-pb-16 x-ps-16 x-pe-16 x-bg-raised"), "got {out}");
        let used = res.used_deps.get("./tokens").expect("recorded ./tokens dep");
        assert!(used.contains("PAD"));
        assert!(used.contains("TONE"));
        assert!(!used.contains("UNUSED"));
    }

    #[test]
    fn keyframes_and_animation() {
        let cfg = Config::default_config();
        let srcs = sources();
        let exts = ExternalConstants::new();
        let code = r#"import { style, keyframes } from "cordwain";
const spin = keyframes({ from: { rotate: "0deg" }, to: { rotate: "1turn" } });
const a = style({ animation: `${spin} 1s linear infinite` });"#;
        let opts = CompileOptions::simple(&cfg, &srcs, &exts);
        let res = compile(code, "anim.tsx", &opts);
        assert!(res.diagnostics.is_empty(), "{:?}", res.diagnostics);
        assert_eq!(res.keyframes.len(), 1);
        let kf = &res.keyframes[0];
        assert!(kf.name.starts_with("ui-kf-"));
        assert_eq!(kf.body, "from{rotate:0deg}to{rotate:1turn}");
        let mut kf_map = BTreeMap::new();
        kf_map.insert(kf.name.clone(), kf.body.clone());
        let css = sheet::print(&res.atoms, &cfg, &kf_map).expect("css");
        assert!(css.contains(&format!("@keyframes {}{{from{{rotate:0deg}}to{{rotate:1turn}}}}", kf.name)));
    }

    #[test]
    fn variants_and_slots() {
        let out = compile_str(r#"
const btn = variants({
  base: { r: "md", minH: 44 },
  size: { sm: { px: 10 }, md: { px: 14 } },
  tone: { plain: {}, danger: { bg: "danger", color: "on-danger" } },
  when: [{ size: "sm", tone: "danger", style: { fw: 600 } }],
  default: { size: "md", tone: "plain" },
});
"#);
        assert!(out.contains("__merge("), "got {out}");
        assert!(out.contains("x-r-md"), "got {out}");
        assert!(out.contains("x-fontWeight-600"), "got {out}");
    }

    #[test]
    fn diagnostics_include_code_suggestion_and_fix() {
        let cfg = Config::default_config();
        let srcs = sources();
        let exts = ExternalConstants::new();
        let code = "import { style } from \"cordwain\";\nstyle({ padding: 4, bg: \"acent\" });\n";
        let opts = CompileOptions::simple(&cfg, &srcs, &exts);
        let res = compile(code, "bad.tsx", &opts);
        assert_eq!(res.diagnostics.len(), 2);
        assert_eq!(res.diagnostics[0].code, "CW001");
        assert_eq!(res.diagnostics[0].suggestion.as_deref(), Some("p"));
        assert!(res.diagnostics[0].fix.is_some());
        assert_eq!(res.diagnostics[1].code, "CW003");
        assert_eq!(res.diagnostics[1].suggestion.as_deref(), Some("accent"));
        assert!(res.diagnostics[1].fix.is_some());
    }

    #[test]
    fn unicode_utf16_columns_and_offsets() {
        let cfg = Config::default_config();
        let srcs = sources();
        let exts = ExternalConstants::new();
        // Emoji '🎉' is 4 UTF-8 bytes, 2 UTF-16 code units.
        let code = "import { style } from \"cordwain\";\nconst x = \"🎉\"; style({ bg: \"acent\" });\n";
        let opts = CompileOptions::simple(&cfg, &srcs, &exts);
        let res = compile(code, "u.tsx", &opts);
        assert_eq!(res.diagnostics.len(), 1);
        // Line 2: `const x = "🎉"; style({ bg: "acent" });`
        // UTF-16 indices: `const x = "` (11) + `🎉` (2) + `"; style({ ` (11) = 24 -> 1-based col 25!
        assert_eq!(res.diagnostics[0].line, 2);
        assert_eq!(res.diagnostics[0].column, 25);
    }

    #[test]
    fn fuzz_never_panics_on_adversarial_inputs() {
        let cfg = Config::default_config();
        let srcs = sources();
        let exts = ExternalConstants::new();
        let opts = CompileOptions::simple(&cfg, &srcs, &exts);

        // Adversarial / malformed / deeply nested / unicode / injection / huge nesting inputs
        let mut cases: Vec<String> = vec![
            String::new(),
            "\0\0\0".to_string(),
            "import { style } from \"cordwain\"; style(".to_string(),
            "import { style } from \"cordwain\"; style({ ".repeat(200),
            format!("import {{ style }} from \"cordwain\"; const a = {}1{}; style({{ w: a }});", "(".repeat(300), ")".repeat(300)),
            format!("import {{ style }} from \"cordwain\"; style({{ bg: {} \"ink\" {} }});", "{ hover: ".repeat(30), "}".repeat(30)),
            format!("import {{ style }} from \"cordwain\"; style({{ bg: \"{}\" }});", "a".repeat(5000)),
            "import { style } from \"cordwain\"; const a = { b: a }; style({ w: a.b });".to_string(),
            "import { style } from \"cordwain\"; style({ display: \"none; } body { color: red\" });".to_string(),
            "import { style } from \"cordwain\"; style({ \"\\u0000\": 1, \"🎉\": { \"💥\": \"x\" } });".to_string(),
            "import { style, variants, keyframes } from \"cordwain\"; keyframes({ \"0%\": { bg: \"x\" }, \"bad\": 123 }); variants(123);".to_string(),
        ];

        // Deterministic PRNG fuzz corpus: 500 pseudo-random valid & broken snippets
        let mut seed: u64 = 0x5EED_C0DE_1234_5678;
        let mut next = || -> u64 {
            seed = seed.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
            seed >> 16
        };
        let tokens = [
            "style(", "baseStyle(", "variants(", "keyframes(", "{", "}", "[", "]", "(", ")", ":", ",",
            "bg", "p", "px", "hover", "dark", "default", "ink", "\"accent\"", "\"12\"", "0", "-4", "NaN",
            "true", "false", "null", "undefined", "?", "&&", "||", "??", "...", "::before", "<div ",
            "/>", "className=", "as const", "await ", "🎉", "/* */", ";", "\n", "a.b[c]", "`${x}`",
        ];
        for _ in 0..500 {
            let mut s = String::from("import { style, baseStyle, variants, keyframes } from \"cordwain\";\n");
            let count = (next() % 45) + 1;
            for _ in 0..count {
                let tok = tokens[(next() as usize) % tokens.len()];
                s.push_str(tok);
                if next() % 3 == 0 {
                    s.push(' ');
                }
            }
            cases.push(s);
        }

        for (i, input) in cases.iter().enumerate() {
            let _res = compile(input, &format!("fuzz_{i}.tsx"), &opts);
            let _exp = extract_exports(input, &format!("fuzz_{i}.tsx"), &cfg, &srcs, &exts);
        }
    }
}
