//! Diagnostics with stable codes, UTF-16 source locations, suggestions and fixes.

use std::fmt::Write as _;
use crate::json::{self, write_str};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Fix {
    /// UTF-16 start offset in source.
    pub start: usize,
    /// UTF-16 end offset in source.
    pub end: usize,
    pub text: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Severity {
    Error,
    Warning,
}

impl Severity {
    pub fn as_str(self) -> &'static str {
        match self {
            Severity::Error => "error",
            Severity::Warning => "warning",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Diagnostic {
    pub code: &'static str,
    pub severity: Severity,
    pub message: String,
    /// UTF-16 start offset.
    pub start: usize,
    /// UTF-16 end offset.
    pub end: usize,
    /// 1-based line number.
    pub line: usize,
    /// 1-based UTF-16 column number.
    pub column: usize,
    /// 1-based end line number.
    pub end_line: usize,
    /// 1-based UTF-16 end column number.
    pub end_column: usize,
    pub suggestion: Option<String>,
    pub fix: Option<Fix>,
}

/// Maps UTF-8 byte offsets from oxc spans to UTF-16 offsets and 1-based (line, column).
pub struct LineIndex<'a> {
    source: &'a str,
    is_ascii: bool,
    /// Byte offset of each line start.
    line_starts: Vec<usize>,
    /// Cumulative UTF-16 offset at each line start (only populated for non-ASCII files).
    line_utf16_starts: Vec<usize>,
}

impl<'a> LineIndex<'a> {
    pub fn new(source: &'a str) -> Self {
        let is_ascii = source.is_ascii();
        let mut line_starts = Vec::with_capacity(source.len() / 32 + 1);
        line_starts.push(0);
        if is_ascii {
            for (i, &b) in source.as_bytes().iter().enumerate() {
                if b == b'\n' {
                    line_starts.push(i + 1);
                }
            }
            return Self {
                source,
                is_ascii: true,
                line_starts,
                line_utf16_starts: Vec::new(),
            };
        }
        let mut line_utf16_starts = vec![0usize];
        let mut utf16 = 0usize;
        for (i, ch) in source.char_indices() {
            utf16 += ch.len_utf16();
            if ch == '\n' {
                line_starts.push(i + 1);
                line_utf16_starts.push(utf16);
            }
        }
        Self { source, is_ascii: false, line_starts, line_utf16_starts }
    }

    /// Returns `(utf16_offset, line_1based, col_1based_utf16)`.
    pub fn locate(&self, byte_offset: usize) -> (usize, usize, usize) {
        let clamped = byte_offset.min(self.source.len());
        let line_idx = match self.line_starts.binary_search(&clamped) {
            Ok(i) => i,
            Err(i) => i.saturating_sub(1),
        };
        let line_start = self.line_starts[line_idx];
        if self.is_ascii {
            let col = clamped - line_start;
            return (clamped, line_idx + 1, col + 1);
        }
        // Guard against non-char-boundary offsets gracefully.
        let mut safe_end = clamped;
        while safe_end > line_start && !self.source.is_char_boundary(safe_end) {
            safe_end -= 1;
        }
        let col_utf16: usize = self.source[line_start..safe_end]
            .chars()
            .map(char::len_utf16)
            .sum();
        let utf16_offset = self.line_utf16_starts[line_idx] + col_utf16;
        (utf16_offset, line_idx + 1, col_utf16 + 1)
    }

    #[inline]
    pub fn byte_to_utf16(&self, byte_offset: usize) -> usize {
        if self.is_ascii {
            byte_offset.min(self.source.len())
        } else {
            self.locate(byte_offset).0
        }
    }
}

/// Levenshtein edit distance for close-name suggestions.
pub fn edit_distance(a: &str, b: &str) -> usize {
    let a_chars: Vec<char> = a.chars().collect();
    let b_chars: Vec<char> = b.chars().collect();
    let mut row: Vec<usize> = (0..=b_chars.len()).collect();
    let mut next = vec![0usize; b_chars.len() + 1];
    for (i, ac) in a_chars.iter().enumerate() {
        next[0] = i + 1;
        for (j, bc) in b_chars.iter().enumerate() {
            let cost = usize::from(ac != bc);
            next[j + 1] = (row[j + 1] + 1).min(next[j] + 1).min(row[j] + cost);
        }
        std::mem::swap(&mut row, &mut next);
    }
    row[b_chars.len()]
}

/// Finds the closest name in `names`, returning `(formatted_suffix, suggested_name)`.
pub fn suggest<'a>(word: &str, names: impl IntoIterator<Item = &'a str>) -> (String, Option<String>) {
    if word.chars().count() > 40 {
        return (String::new(), None);
    }
    let word_lower = word.to_lowercase();
    let mut best: Option<String> = None;
    let mut score = 3usize.min(1usize.max(word.chars().count() / 2) + 1);
    for name in names {
        let d = edit_distance(&word_lower, &name.to_lowercase());
        if d < score {
            score = d;
            best = Some(name.to_string());
        }
    }
    match best {
        Some(name) => (format!(" Did you mean \"{name}\"?"), Some(name)),
        None => (String::new(), None),
    }
}

/// Renders a two-line source frame pointing at `diag`.
pub fn frame(source: &str, diag: &Diagnostic) -> String {
    let lines: Vec<&str> = source.split('\n').collect();
    let width = diag.line.to_string().len();
    let show = |n: usize| -> String {
        let raw = lines.get(n.saturating_sub(1)).copied().unwrap_or("");
        let cleaned: String = raw.replace('\t', " ").chars().take(160).collect();
        format!("{:>width$} | {}", n, cleaned, width = width)
    };
    let mut parts = Vec::with_capacity(3);
    if diag.line > 1 {
        parts.push(show(diag.line - 1));
    }
    parts.push(show(diag.line));
    parts.push(format!(
        "{} | {}^",
        " ".repeat(width),
        " ".repeat(diag.column.saturating_sub(1))
    ));
    parts.join("\n")
}

pub fn write_diagnostic_json(out: &mut String, file: Option<&str>, d: &Diagnostic) {
    out.push('{');
    out.push_str("\"code\":");
    write_str(out, d.code);
    out.push_str(",\"severity\":");
    write_str(out, d.severity.as_str());
    if let Some(f) = file {
        out.push_str(",\"file\":");
        write_str(out, f);
    }
    out.push_str(",\"message\":");
    write_str(out, &d.message);
    let _ = write!(
        out,
        ",\"start\":{},\"end\":{},\"line\":{},\"column\":{},\"endLine\":{},\"endColumn\":{}",
        d.start, d.end, d.line, d.column, d.end_line, d.end_column
    );
    if let Some(ref s) = d.suggestion {
        out.push_str(",\"suggestion\":");
        write_str(out, s);
    }
    if let Some(ref f) = d.fix {
        let _ = write!(out, ",\"fix\":{{\"start\":{},\"end\":{},\"text\":", f.start, f.end);
        write_str(out, &f.text);
        out.push('}');
    }
    out.push('}');
}

#[allow(dead_code)]
pub fn write_diagnostics_json(out: &mut String, file: Option<&str>, diags: &[Diagnostic]) {
    let _ = json::quote;
    out.push('[');
    for (i, d) in diags.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        write_diagnostic_json(out, file, d);
    }
    out.push(']');
}
