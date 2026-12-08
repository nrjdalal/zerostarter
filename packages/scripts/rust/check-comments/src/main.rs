// Rust port of packages/scripts/src/check-comments.ts: the same scan over UTF-16 units, the same git calls and the same output
use std::collections::{BTreeMap, HashMap, HashSet};
use std::hash::{DefaultHasher, Hash, Hasher};
use std::path::{Path, PathBuf};
use std::process::{Command, ExitCode, Stdio};
use std::sync::LazyLock;

use regex::Regex;

const SKIPPED: [&str; 1] = ["web/next/src/components/ui/"];

static SCANNED: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\.(?:js|jsonc|mjs|ts|tsx)$").unwrap());
// group 1 is a directive, which skips a block comment of any length; a KEEP ORDER: or WHY: marker skips a one-line comment alone
static SKIP: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(&format!(
        r"^(?:{S}*(oxlint-|eslint-|@ts-|prettier-ignore|biome-ignore|#(?:end)?region|/{S}*<reference)| (?:KEEP ORDER|WHY): [^{N}])",
        S = JS_SPACE,
        N = &JS_SPACE[1..JS_SPACE.len() - 1]
    ))
    .unwrap()
});

const JS_SPACE: &str = r"[\t\n\x0B\x0C\r \u{A0}\u{1680}\u{2000}-\u{200A}\u{2028}\u{2029}\u{202F}\u{205F}\u{3000}\u{FEFF}]";
const SLASH: u16 = b'/' as u16;
const STAR: u16 = b'*' as u16;
const NL: u16 = b'\n' as u16;
const BACKSLASH: u16 = b'\\' as u16;

fn skip_string(text: &[u16], from: usize) -> usize {
    let quote = text[from];
    let mut at = from + 1;
    while at < text.len() && text[at] != quote && text[at] != NL {
        at += if text[at] == BACKSLASH { 2 } else { 1 };
    }
    at + 1
}

fn skip_template(text: &[u16], from: usize) -> usize {
    let mut at = from + 1;
    let mut depth = 0;
    while at < text.len() {
        let c = text[at];
        if c == BACKSLASH {
            at += 2;
        } else if c == b'$' as u16 && text.get(at + 1) == Some(&(b'{' as u16)) {
            depth += 1;
            at += 2;
        } else if c == b'}' as u16 && depth > 0 {
            depth -= 1;
            at += 1;
        } else if c == b'`' as u16 && depth == 0 {
            return at + 1;
        } else {
            at += 1;
        }
    }
    at
}

fn find(text: &[u16], needle: &[u16], from: usize) -> Option<usize> {
    (from..text.len().saturating_sub(needle.len() - 1)).find(|&i| text[i..].starts_with(needle))
}

fn comment_lines(text: &str) -> usize {
    let text: Vec<u16> = text.encode_utf16().collect();
    let newlines: Vec<usize> = text.iter().enumerate().filter(|(_, c)| **c == NL).map(|(i, _)| i).collect();
    let line_at = |to: usize| newlines.partition_point(|&p| p < to);
    let s = |a: usize, b: usize| String::from_utf16_lossy(&text[a.min(text.len())..b.min(text.len())]);
    let mut lines = HashSet::new();
    let mut at = 0;
    while at < text.len() {
        let c = text[at];
        let next = text.get(at + 1).copied();
        if c == SLASH && next == Some(SLASH) {
            let stop = find(&text, &[NL], at).unwrap_or(text.len());
            let body = s(at + 2, stop);
            if !SKIP.is_match(&body) {
                lines.insert(line_at(at));
            }
            at = stop;
        } else if c == SLASH && next == Some(STAR) {
            let close = find(&text, &[STAR, SLASH], at + 2);
            let stop = close.map_or(text.len(), |c| c + 2);
            let body = s(at, stop);
            let inner = s(at + 2, if close.is_some() { stop - 2 } else { stop });
            let skip = SKIP.captures(&inner).is_some_and(|c| c.get(1).is_some() || !body.contains('\n'));
            if !body.contains("Apache License") && !skip {
                let first = line_at(at);
                for line in first..first + body.split('\n').count() {
                    lines.insert(line);
                }
            }
            at = stop;
        } else if c == b'"' as u16 || c == b'\'' as u16 {
            at = skip_string(&text, at);
        } else if c == b'`' as u16 {
            at = skip_template(&text, at);
        } else {
            at += if c == BACKSLASH { 2 } else { 1 };
        }
    }
    lines.len()
}

fn is_js_space(c: char) -> bool {
    matches!(c, '\t' | '\n' | '\u{B}' | '\u{C}' | '\r' | ' ' | '\u{A0}' | '\u{1680}' | '\u{2000}'..='\u{200A}' | '\u{2028}' | '\u{2029}' | '\u{202F}' | '\u{205F}' | '\u{3000}' | '\u{FEFF}')
}

fn git(root: &Path, args: &[&str]) -> Option<String> {
    let out = Command::new("git").arg("-C").arg(root).args(args).stderr(Stdio::null()).output().ok()?;
    out.status
        .success()
        .then(|| String::from_utf8_lossy(&out.stdout).trim_matches(is_js_space).to_string())
}

fn read_text(path: &Path) -> Option<String> {
    std::fs::read(path).ok().map(|b| String::from_utf8_lossy(&b).into_owned())
}

fn scan_files(root: &Path, files: &[String]) -> BTreeMap<String, usize> {
    let mut sorted = files.to_vec();
    sorted.sort();
    let mut found = BTreeMap::new();
    for file in sorted {
        if !SCANNED.is_match(&file) || SKIPPED.iter().any(|p| file.starts_with(p)) {
            continue;
        }
        let path = root.join(&file);
        if !path.is_file() {
            continue;
        }
        let count = comment_lines(&read_text(&path).unwrap_or_default());
        if count > 0 {
            found.insert(file, count);
        }
    }
    found
}

fn check_counts(found: &BTreeMap<String, usize>, base: &HashMap<String, usize>) -> Vec<String> {
    let mut out: Vec<String> = found
        .iter()
        .filter(|(f, c)| **c > base.get(*f).copied().unwrap_or(0))
        .map(|(f, c)| {
            let lines = format!("{c} comment line{}", if *c == 1 { "" } else { "s" });
            format!("{f}: {lines}, {} on canary", base.get(f).copied().unwrap_or(0))
        })
        .collect();
    out.sort_by(|a, b| a.encode_utf16().cmp(b.encode_utf16()));
    out
}

fn resolve_base(root: &Path) -> Option<String> {
    if git(root, &["rev-parse", "--verify", "-q", "origin/canary"]).is_none() {
        git(root, &["fetch", "-q", "origin", "canary"]);
    }
    let tip = git(root, &["rev-parse", "--verify", "-q", "origin/canary"])?;
    Some(git(root, &["merge-base", "HEAD", "origin/canary"]).unwrap_or(tip))
}

fn renamed_files(root: &Path, base: &str) -> HashMap<String, String> {
    let mut renames = HashMap::new();
    for line in git(root, &["diff", "-M", "--name-status", base]).unwrap_or_default().split('\n') {
        let mut parts = line.split('\t');
        if let (Some(status), Some(from), Some(to)) = (parts.next(), parts.next(), parts.next()) {
            if status.starts_with('R') && !from.is_empty() && !to.is_empty() {
                renames.insert(to.to_string(), from.to_string());
            }
        }
    }
    renames
}

// The cache is keyed by this source's own hash, so it never shares a file with the TS script's
fn base_counts(root: &Path, files: &[String], base: &str, renames: &HashMap<String, String>) -> HashMap<String, usize> {
    let sha = git(root, &["rev-parse", base]).unwrap_or_else(|| base.to_string());
    let mut hasher = DefaultHasher::new();
    include_str!("main.rs").hash(&mut hasher);
    let cache: PathBuf = root.join(".generated").join(format!("comment-counts-{sha}-rs{:x}.json", hasher.finish()));
    let mut known: BTreeMap<String, usize> = read_text(&cache)
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default();
    let mut added = false;
    let mut counts = HashMap::new();
    for file in files {
        let from = renames.get(file).unwrap_or(file);
        if !known.contains_key(from) {
            let text = git(root, &["show", &format!("{sha}:{from}")]).unwrap_or_default();
            known.insert(from.clone(), comment_lines(&text));
            added = true;
        }
        counts.insert(file.clone(), known[from]);
    }
    if added {
        let _ = std::fs::create_dir_all(cache.parent().unwrap());
        let _ = std::fs::write(&cache, serde_json::to_string(&known).unwrap());
    }
    counts
}

fn main() -> ExitCode {
    let root = std::env::current_dir().unwrap();
    if !root.join(".gitpickignore").is_file() {
        println!("check-comments: no .gitpickignore, so this is a fork, skipped");
        return ExitCode::SUCCESS;
    }
    let Some(base) = resolve_base(&root) else {
        println!("check-comments: no origin/canary to compare with, skipped");
        return ExitCode::SUCCESS;
    };
    let tracked: Vec<String> = git(&root, &["ls-files"])
        .unwrap_or_default()
        .split('\n')
        .filter(|l| !l.is_empty())
        .map(String::from)
        .collect();
    let found = scan_files(&root, &tracked);
    let files: Vec<String> = found.keys().cloned().collect();
    let problems = check_counts(&found, &base_counts(&root, &files, &base, &renamed_files(&root, &base)));
    for p in &problems {
        eprintln!("{p}");
    }
    if problems.is_empty() { ExitCode::SUCCESS } else { ExitCode::from(1) }
}
