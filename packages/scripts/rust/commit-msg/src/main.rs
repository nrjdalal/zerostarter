// Rust port of packages/scripts/src/commit-msg.ts: the same rules, read with JavaScript's regex, trim and UTF-16 length semantics
use std::process::{Command, ExitCode, Stdio};
use std::sync::LazyLock;

use regex::Regex;

const TYPES: [&str; 11] = [
    "build", "chore", "ci", "docs", "feat", "fix", "perf", "refactor", "revert", "style", "test",
];
const MAX: usize = 100;
const SCISSOR: &str = "------------------------ >8 ------------------------";

// JavaScript's \s, its `.` without the u or s flag, and \w
const S_IN: &str = r"\t\n\x0B\x0C\r \u{A0}\u{1680}\u{2000}-\u{200A}\u{2028}\u{2029}\u{202F}\u{205F}\u{3000}\u{FEFF}";

fn js(pattern: &str) -> Regex {
    let pattern = pattern
        .replace("{S}", &format!("[{S_IN}]"))
        .replace("{NS}", &format!("[^{S_IN}]"))
        .replace("{SIN}", S_IN)
        .replace("{D}", r"[^\n\r\u{2028}\u{2029}]")
        .replace("{W}", "[A-Za-z0-9_]");
    Regex::new(&pattern).unwrap()
}

macro_rules! re {
    ($name:ident, $pattern:expr) => {
        static $name: LazyLock<Regex> = LazyLock::new(|| js($pattern));
    };
}

re!(URL, r"(?-u:\b)https?://{NS}+");
re!(TRAILER_EMAIL, r"^[A-Za-z0-9_-]+:{S}{D}*<[^<>@{SIN}]+@[^<>@{SIN}]+>{S}*$");
re!(NOTE, r"^(?:\*{S}+)?(?i-u:BREAKING CHANGE|BREAKING-CHANGE):");
re!(FOOTER_TOKEN, r"^(?i-u:BREAKING CHANGE|[A-Za-z0-9_-]+)(?::{S}+|{S}+#){D}+");
re!(
    SEMVER,
    r"^v?(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-((?:0|[1-9][0-9]*|[0-9]*[a-zA-Z-][a-zA-Z0-9-]*)(?:\.(?:0|[1-9][0-9]*|[0-9]*[a-zA-Z-][a-zA-Z0-9-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$"
);
re!(GPG, r"^{S}*gpg:");
re!(HEADER_BANG, r"^({W}*)(?:\(({D}*)\))?!: ({D}*)$");
re!(HEADER, r"^({W}*)(?:\(({D}*)\))?!?: ({D}*)$");
re!(HEADER_BANG_U, r"^([\p{L}\p{M}\p{N}_]*)(?:\(({D}*)\))?!: ({D}*)$");
re!(HEADER_U, r"^([\p{L}\p{M}\p{N}_]*)(?:\(({D}*)\))?!?: ({D}*)$");
re!(CASED, r"(?i)^[\p{Ll}\p{Lu}\p{Lt}]");
re!(LMN, r"^[\p{L}\p{M}\p{N}]$");
re!(BREAKING_HEADER, r"^BREAKING[ -]CHANGE:");
re!(CHORE, r"^chore(?:\([^)]+\))?:");
re!(SKIP_BRACKET, r"\[(?i-u:skip|ci)(?:-|{S})(?i-u:ci|skip)\]");
re!(SKIP_PAREN, r"\((?i-u:skip|ci)(?:-|{S})(?i-u:ci|skip)\)");
re!(
    IGNORE_MERGE,
    r"^(?:Merge pull request|(?:Merge {D}*? into {D}*?|Merge branch {D}*?)(?:\r?\n|$))"
);
re!(IGNORE_TAG, r"^Merge tag {D}*?(?:\r?\n|$)");
re!(IGNORE_REVERT, r"^[Rr]evert ");
re!(IGNORE_REAPPLY, r"^[Rr]eapply ");
re!(IGNORE_FIXUP, r"^(?:amend|fixup|squash)!");
re!(IGNORE_MERGED, r"^(?:Merged {D}*?(?:in|into) |Merged PR {D}*: )");
re!(IGNORE_REMOTE, r"^Merge remote-tracking branch");
re!(IGNORE_AUTO, r"^Automatic merge");
re!(IGNORE_AUTO_MERGED, r"^Auto-merged {D}*? into ");

fn is_js_space(c: char) -> bool {
    matches!(c, '\t' | '\n' | '\u{B}' | '\u{C}' | '\r' | ' ' | '\u{A0}' | '\u{1680}' | '\u{2000}'..='\u{200A}' | '\u{2028}' | '\u{2029}' | '\u{202F}' | '\u{205F}' | '\u{3000}' | '\u{FEFF}')
}

fn js_trim(s: &str) -> &str {
    s.trim_matches(is_js_space)
}

fn u16_len(s: &str) -> usize {
    s.encode_utf16().count()
}

fn split_lines(s: &str) -> Vec<String> {
    s.split('\n').map(|l| l.strip_suffix('\r').unwrap_or(l).to_string()).collect()
}

fn trim_new_lines(s: &str) -> &str {
    s.trim_matches(|c| c == '\r' || c == '\n')
}

fn is_version(m: &str) -> bool {
    let first = m.split('\n').next().unwrap_or("");
    let v = CHORE.replace(first, "");
    let v = SKIP_BRACKET.replace(&v, "");
    let v = SKIP_PAREN.replace(&v, "");
    let v = js_trim(&v);
    u16_len(v) <= 256
        && SEMVER.captures(v).is_some_and(|c| {
            (1..4).all(|i| c[i].parse::<f64>().is_ok_and(|n| n <= 9007199254740991.0))
        })
}

fn ignored(m: &str) -> bool {
    [
        &*IGNORE_MERGE,
        &*IGNORE_TAG,
        &*IGNORE_REVERT,
        &*IGNORE_REAPPLY,
        &*IGNORE_FIXUP,
        &*IGNORE_MERGED,
        &*IGNORE_REMOTE,
        &*IGNORE_AUTO,
        &*IGNORE_AUTO_MERGED,
    ]
    .iter()
    .any(|re| re.is_match(m))
        || is_version(m)
}

fn header_parts(header: &str, unicode: bool) -> Option<(String, String)> {
    let (bang, plain) = if unicode {
        (&*HEADER_BANG_U, &*HEADER_U)
    } else {
        (&*HEADER_BANG, &*HEADER)
    };
    let c = bang.captures(header).or_else(|| plain.captures(header))?;
    Some((c[1].to_string(), c[3].to_string()))
}

fn append(src: Option<String>, line: &str) -> Option<String> {
    Some(match src {
        Some(s) if !s.is_empty() => format!("{s}\n{line}"),
        _ => line.to_string(),
    })
}

fn fits(text: &str) -> bool {
    split_lines(text)
        .iter()
        .all(|line| URL.is_match(line) || TRAILER_EMAIL.is_match(line) || u16_len(line) <= MAX)
}

fn is_lmn(c: Option<char>) -> bool {
    c.is_some_and(|c| LMN.is_match(c.encode_utf8(&mut [0; 4])))
}

fn is_terminator(c: char) -> bool {
    matches!(c, '\n' | '\r' | '\u{2028}' | '\u{2029}')
}

// /`.*?`|".*?"|(?<![\p{L}\p{M}\p{N}])'.*?'(?![\p{L}\p{M}\p{N}])/gu, replaced with nothing
fn strip_quoted(s: &str) -> String {
    let chars: Vec<char> = s.chars().collect();
    let mut out = String::new();
    let mut i = 0;
    'outer: while i < chars.len() {
        let c = chars[i];
        if c == '`' || c == '"' || (c == '\'' && !is_lmn(i.checked_sub(1).map(|p| chars[p]))) {
            let mut j = i + 1;
            while j < chars.len() && !is_terminator(chars[j]) {
                if chars[j] == c && (c != '\'' || !is_lmn(chars.get(j + 1).copied())) {
                    i = j + 1;
                    continue 'outer;
                }
                j += 1;
            }
        }
        out.push(c);
        i += 1;
    }
    out
}

fn upper_first_equal(text: &str) -> bool {
    let mut it = text.chars();
    match it.next() {
        None => true,
        Some(first) if (first as u32) > 0xFFFF => true,
        Some(first) => {
            let upper: String = first.to_uppercase().collect();
            format!("{upper}{}", it.as_str()) == text
        }
    }
}

struct Verdict {
    errors: Vec<String>,
    warnings: Vec<String>,
}

fn lint(message: &str, comment_char: &str) -> Verdict {
    let mut errors = vec![];
    let mut warnings = vec![];
    if js_trim(message).is_empty() || ignored(message.trim_end_matches(is_js_space)) {
        return Verdict { errors, warnings };
    }
    let raw = split_lines(trim_new_lines(message));
    let scissor = format!("{comment_char} {SCISSOR}");
    let cut = raw.iter().position(|l| *l == scissor).unwrap_or(raw.len());
    let lines: Vec<String> = raw[..cut]
        .iter()
        .filter(|l| !l.starts_with(comment_char) && !GPG.is_match(l))
        .cloned()
        .collect();
    let header = lines.first().filter(|h| !h.is_empty()).cloned();
    let mut body: Option<String> = None;
    let mut footer: Option<String> = None;
    let mut i = 1;

    fn notes(lines: &[String], i: &mut usize, footer: &mut Option<String>) -> bool {
        if *i >= lines.len() || !NOTE.is_match(&lines[*i]) {
            return false;
        }
        *footer = append(footer.take(), &lines[*i]);
        *i += 1;
        while *i < lines.len() {
            if notes(lines, i, footer) {
                return true;
            }
            let token = FOOTER_TOKEN.is_match(&lines[*i]);
            *footer = append(footer.take(), &lines[*i]);
            *i += 1;
            if token {
                break;
            }
        }
        true
    }

    let mut is_body = true;
    while i < lines.len() {
        if notes(&lines, &mut i, &mut footer) {
            is_body = false;
        }
        if i >= lines.len() {
            break;
        }
        let still_body = !FOOTER_TOKEN.is_match(&lines[i]) && is_body;
        if still_body {
            body = append(body, &lines[i]);
        } else {
            footer = append(footer, &lines[i]);
        }
        i += 1;
        if !still_body {
            is_body = false;
        }
    }
    let body = body.map(|b| trim_new_lines(&b).to_string());
    let footer = footer.map(|f| trim_new_lines(&f).to_string());
    if header.is_none() && body.is_none() && footer.is_none() {
        return Verdict { errors, warnings };
    }
    let body = body.filter(|b| !b.is_empty());
    let footer = footer.filter(|f| !f.is_empty());
    let to_lines = split_lines(message);
    if body.is_some() && to_lines.get(1).map(String::as_str) != Some("") {
        warnings.push("body must have leading blank line [body-leading-blank]".to_string());
    }
    if let Some(footer) = &footer {
        let first = split_lines(footer).into_iter().next().unwrap_or_default();
        let at = to_lines.iter().position(|l| *l == first).map_or(-1, |p| p as isize);
        let len = to_lines.len() as isize;
        let start = if at - 1 < 0 { (len + at - 1).max(0) } else { (at - 1).min(len) };
        if to_lines.get(start as usize).map(String::as_str) != Some("") {
            warnings.push("footer must have leading blank line [footer-leading-blank]".to_string());
        }
    }
    if body.as_deref().is_some_and(|b| !fits(b)) {
        errors.push(format!(
            "body's lines must not be longer than {MAX} characters [body-max-line-length]"
        ));
    }
    if footer.as_deref().is_some_and(|f| !fits(f)) {
        errors.push(format!(
            "footer's lines must not be longer than {MAX} characters [footer-max-line-length]"
        ));
    }
    match &header {
        Some(h) if u16_len(h) <= MAX => {}
        _ => errors.push(format!(
            "header must not be longer than {MAX} characters, current length is {} [header-max-length]",
            header.as_deref().map_or("undefined".to_string(), |h| u16_len(h).to_string())
        )),
    }
    if let Some(h) = &header {
        if js_trim(h) != h {
            errors.push("header must not be surrounded by whitespace [header-trim]".to_string());
        }
        if BREAKING_HEADER.is_match(h) {
            errors.push("header must not start with BREAKING CHANGE; mark breaking changes with ! after the type or a BREAKING CHANGE footer [header-breaking-change]".to_string());
        }
    }
    let parts = header.as_deref().and_then(|h| {
        header_parts(h, false).or_else(|| {
            if h.chars().any(|c| !c.is_ascii()) {
                header_parts(h, true)
            } else {
                None
            }
        })
    });
    let typ = parts.as_ref().map(|p| p.0.clone()).filter(|t| !t.is_empty());
    let subject = parts.as_ref().map(|p| p.1.clone()).filter(|s| !s.is_empty());
    if let Some(subject) = &subject {
        if CASED.is_match(subject.trim_start_matches(is_js_space)) {
            let stripped = strip_quoted(subject);
            if upper_first_equal(js_trim(&stripped)) {
                errors.push("subject must not be sentence-case, start-case, pascal-case, upper-case [subject-case]".to_string());
            }
        }
    }
    if subject.is_none() {
        errors.push("subject may not be empty [subject-empty]".to_string());
    }
    if let Some(h) = &header {
        let colon = h.find(':').map_or(-1, |b| u16_len(&h[..b]) as isize);
        let at_end = colon > 0 && colon == u16_len(h) as isize - 1;
        if !at_end && h.ends_with('.') && !h.ends_with("...") {
            errors.push("subject may not end with full stop [subject-full-stop]".to_string());
        }
    }
    if let Some(t) = &typ {
        if !t.starts_with(|c: char| c.is_ascii_digit()) && t.to_lowercase() != *t {
            errors.push("type must be lower-case [type-case]".to_string());
        }
    }
    match &typ {
        None => errors.push("type may not be empty [type-empty]".to_string()),
        Some(t) if !TYPES.contains(&t.as_str()) => errors.push(format!(
            "type must be one of [{}] [type-enum]",
            TYPES.join(", ")
        )),
        _ => {}
    }
    Verdict { errors, warnings }
}

fn main() -> ExitCode {
    let Some(file) = std::env::args().nth(1) else {
        eprintln!("usage: bun packages/scripts/src/commit-msg.ts <commit message file>");
        return ExitCode::from(1);
    };
    let comment_char = Command::new("git")
        .args(["config", "core.commentChar"])
        .stderr(Stdio::null())
        .output()
        .map(|o| String::from_utf8_lossy(&o.stdout).trim_matches(is_js_space).to_string())
        .unwrap_or_default();
    let comment_char = if comment_char.is_empty() { "#".to_string() } else { comment_char };
    let bytes = match std::fs::read(&file) {
        Ok(b) => b,
        Err(e) => {
            eprintln!("{e}");
            return ExitCode::from(1);
        }
    };
    let message = String::from_utf8_lossy(&bytes);
    let Verdict { errors, warnings } = lint(&message, &comment_char);
    for e in &errors {
        eprintln!("✖   {e}");
    }
    for w in &warnings {
        eprintln!("⚠   {w}");
    }
    if !errors.is_empty() {
        eprintln!("\n✖   found {} problems, {} warnings", errors.len(), warnings.len());
        return ExitCode::from(1);
    }
    ExitCode::SUCCESS
}
