//! Source edit application and VLQ v3 SourceMap generation (UTF-16 column accurate).

use crate::json::write_str;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Edit {
    /// UTF-8 byte start offset in source.
    pub start: usize,
    /// UTF-8 byte end offset in source.
    pub end: usize,
    pub text: String,
}

#[derive(Debug, Clone)]
pub struct SourceMap {
    pub file: String,
    pub source_content: String,
    pub mappings: String,
}

impl SourceMap {
    pub fn write_json(&self, out: &mut String) {
        out.push_str("{\"version\":3,\"file\":");
        write_str(out, &self.file);
        out.push_str(",\"sources\":[");
        write_str(out, &self.file);
        out.push_str("],\"sourcesContent\":[");
        write_str(out, &self.source_content);
        out.push_str("],\"names\":[],\"mappings\":");
        write_str(out, &self.mappings);
        out.push('}');
    }
}

const VLQ_DIGITS: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

fn push_vlq(out: &mut String, value: i64) {
    let mut n: u64 = if value < 0 {
        (((-value) as u64) << 1) | 1
    } else {
        (value as u64) << 1
    };
    loop {
        let digit = (n & 31) as usize;
        n >>= 5;
        let idx = if n > 0 { digit | 32 } else { digit };
        out.push(VLQ_DIGITS[idx] as char);
        if n == 0 {
            break;
        }
    }
}

fn is_word_char(ch: char) -> bool {
    ch.is_ascii_alphanumeric() || ch == '_' || ch == '$'
}

struct MapWriter<'a> {
    code: &'a str,
    is_ascii: bool,
    line_starts: Vec<usize>,
    cur_line: usize,
    out: String,
    mappings: String,
    col: i64,
    last_col: i64,
    last_src_line: i64,
    last_src_col: i64,
    first: bool,
}

impl<'a> MapWriter<'a> {
    fn new(code: &'a str) -> Self {
        let mut line_starts = Vec::with_capacity(code.len() / 32 + 1);
        line_starts.push(0);
        for (i, &b) in code.as_bytes().iter().enumerate() {
            if b == b'\n' {
                line_starts.push(i + 1);
            }
        }
        Self {
            code,
            is_ascii: code.is_ascii(),
            line_starts,
            cur_line: 0,
            out: String::with_capacity(code.len() + 256),
            mappings: String::with_capacity(code.len() / 2),
            col: 0,
            last_col: 0,
            last_src_line: 0,
            last_src_col: 0,
            first: true,
        }
    }

    #[inline]
    fn position(&mut self, offset: usize) -> (i64, i64) {
        let clamped = offset.min(self.code.len());
        while self.cur_line + 1 < self.line_starts.len()
            && self.line_starts[self.cur_line + 1] <= clamped
        {
            self.cur_line += 1;
        }
        while self.line_starts[self.cur_line] > clamped {
            self.cur_line -= 1;
        }
        let ls = self.line_starts[self.cur_line];
        if self.is_ascii {
            return (self.cur_line as i64, (clamped - ls) as i64);
        }
        let mut safe_end = clamped;
        while safe_end > ls && !self.code.is_char_boundary(safe_end) {
            safe_end -= 1;
        }
        let col_u16: usize = self.code[ls..safe_end].chars().map(char::len_utf16).sum();
        (self.cur_line as i64, col_u16 as i64)
    }

    fn mark(&mut self, offset: usize, col_now: i64) {
        let (sl, sc) = self.position(offset);
        if !self.first {
            self.mappings.push(',');
        }
        push_vlq(&mut self.mappings, col_now - self.last_col);
        self.mappings.push('A');
        push_vlq(&mut self.mappings, sl - self.last_src_line);
        push_vlq(&mut self.mappings, sc - self.last_src_col);
        self.last_col = col_now;
        self.last_src_line = sl;
        self.last_src_col = sc;
        self.first = false;
    }

    fn write_piece(&mut self, text: &str, src_from: Option<usize>) {
        let mut at = 0usize;
        loop {
            let nl = text[at..].find('\n').map(|p| at + p);
            let piece = match nl {
                Some(end) => &text[at..=end],
                None => &text[at..],
            };
            if !piece.is_empty() {
                if let Some(from) = src_from {
                    let start_col = self.col;
                    let mut p_u16 = 0i64;
                    let mut chars = piece.char_indices().peekable();
                    while let Some((ci, ch)) = chars.next() {
                        if is_word_char(ch) {
                            self.mark(from + at + ci, start_col + p_u16);
                            p_u16 += ch.len_utf16() as i64;
                            while let Some(&(_, next_ch)) = chars.peek() {
                                if is_word_char(next_ch) {
                                    p_u16 += next_ch.len_utf16() as i64;
                                    chars.next();
                                } else {
                                    break;
                                }
                            }
                        } else if !ch.is_whitespace() {
                            self.mark(from + at + ci, start_col + p_u16);
                            p_u16 += ch.len_utf16() as i64;
                        } else {
                            p_u16 += ch.len_utf16() as i64;
                        }
                    }
                    self.col = start_col + p_u16;
                } else {
                    self.col += piece.chars().map(char::len_utf16).sum::<usize>() as i64;
                }
            }
            match nl {
                None => break,
                Some(end) => {
                    self.mappings.push(';');
                    self.col = 0;
                    self.last_col = 0;
                    self.first = true;
                    at = end + 1;
                }
            }
        }
        self.out.push_str(text);
    }
}

/// Fast path when no source map is requested: pure slice splice with zero VLQ work.
pub fn apply_edits_only(code: &str, edits: &[Edit]) -> Result<String, String> {
    let mut sorted: Vec<&Edit> = edits.iter().collect();
    sorted.sort_by_key(|e| (e.start, e.end));
    let mut out = String::with_capacity(code.len() + 256);
    let mut from = 0usize;
    for edit in sorted {
        if edit.start < from || edit.end > code.len() || edit.start > edit.end {
            return Err("Two edits overlap or are out of bounds.".to_string());
        }
        out.push_str(&code[from..edit.start]);
        out.push_str(&edit.text);
        from = edit.end;
    }
    out.push_str(&code[from..]);
    Ok(out)
}

/// Applies non-overlapping UTF-8 edits and produces a v3 SourceMap with UTF-16 columns.
pub fn apply_edits(code: &str, edits: &[Edit], source_name: &str) -> Result<(String, SourceMap), String> {
    let mut sorted: Vec<&Edit> = edits.iter().collect();
    sorted.sort_by_key(|e| (e.start, e.end));

    let mut writer = MapWriter::new(code);
    let mut from = 0usize;
    for edit in sorted {
        if edit.start < from || edit.end > code.len() || edit.start > edit.end {
            return Err("Two edits overlap or are out of bounds.".to_string());
        }
        writer.write_piece(&code[from..edit.start], Some(from));
        if !edit.text.is_empty() {
            if edit.start < code.len() {
                let col = writer.col;
                writer.mark(edit.start, col);
            }
            writer.write_piece(&edit.text, None);
        }
        from = edit.end;
    }
    writer.write_piece(&code[from..], Some(from));

    Ok((
        writer.out,
        SourceMap {
            file: source_name.to_string(),
            source_content: code.to_string(),
            mappings: writer.mappings,
        },
    ))
}
