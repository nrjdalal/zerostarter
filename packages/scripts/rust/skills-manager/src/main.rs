// Rust port of packages/scripts/src/skills-manager.ts: the same AGENTS.md tables from .agents/skills/*/SKILL.md, still formatted by `bun fmt`, and the same --check and --outdated
use std::cmp::Ordering;
use std::path::{Path, PathBuf};
use std::process::{Command, ExitCode, Stdio};
use std::sync::LazyLock;

use icu_collator::{Collator, CollatorBorrowed, CollatorPreferences, options::CollatorOptions};
use sha2::{Digest, Sha256};
use yaml_rust2::{Yaml, YamlLoader};

const UPSTREAM_REF: &str = "main";

static COLLATOR: LazyLock<CollatorBorrowed<'static>> =
    LazyLock::new(|| Collator::try_new(CollatorPreferences::default(), CollatorOptions::default()).unwrap());

fn locale_compare(a: &str, b: &str) -> Ordering {
    COLLATOR.compare(a, b)
}

struct Skill {
    name: String,
    summary: String,
    source: String,
    dir: String,
    file: PathBuf,
}

fn is_js_space(c: char) -> bool {
    matches!(c, '\t' | '\n' | '\u{B}' | '\u{C}' | '\r' | ' ' | '\u{A0}' | '\u{1680}' | '\u{2000}'..='\u{200A}' | '\u{2028}' | '\u{2029}' | '\u{202F}' | '\u{205F}' | '\u{3000}' | '\u{FEFF}')
}

fn is_key(c: char) -> bool {
    c.is_ascii_alphanumeric() || c == '_' || c == '-'
}

// /^([a-z0-9_-]+): (.*: .*)$/i
fn unquoted_colon(line: &str) -> Option<(&str, &str)> {
    let end = line.find(|c: char| !is_key(c))?;
    let (key, rest) = line.split_at(end);
    let value = rest.strip_prefix(": ")?;
    let plain = !value.contains(['\n', '\r', '\u{2028}', '\u{2029}']) && value.contains(": ");
    (!key.is_empty() && plain).then_some((key, value))
}

fn frontmatter(text: &str) -> Result<Vec<(String, String)>, String> {
    let lines: Vec<&str> = text.split('\n').collect();
    if lines[0] != "---" {
        return Err("missing frontmatter".into());
    }
    let end = lines.iter().skip(1).position(|l| *l == "---").map(|p| p + 1).ok_or("unterminated frontmatter")?;
    for line in &lines[1..end] {
        if let Some((key, value)) = unquoted_colon(line) {
            if !value.starts_with(['"', '\'']) {
                return Err(format!(
                    "frontmatter \"{key}\" has an unquoted colon; wrap the value in quotes, since strict YAML like GitHub's rejects it: {}",
                    line.trim_matches(is_js_space)
                ));
            }
        }
    }
    let docs = YamlLoader::load_from_str(&lines[1..end].join("\n")).map_err(|e| e.to_string())?;
    let mut fm = vec![];
    if let Some(Yaml::Hash(map)) = docs.first() {
        for (k, v) in map {
            if let (Some(k), Yaml::String(v)) = (k.as_str(), v) {
                fm.retain(|(key, _): &(String, String)| key != k);
                fm.push((k.to_string(), v.clone()));
            }
        }
    }
    Ok(fm)
}

// description.split(/\.\s+(?=Use\b|Triggers\b|Prefer\b)/)[0].replace(/\.?$/, ".")
fn summary_of(description: &str) -> String {
    let mut cut = description.len();
    for (i, _) in description.match_indices('.') {
        let rest = &description[i + 1..];
        let after = rest.trim_start_matches(is_js_space);
        if after.len() == rest.len() {
            continue;
        }
        let hit = ["Use", "Triggers", "Prefer"].iter().any(|w| {
            after.strip_prefix(w).is_some_and(|tail| !tail.starts_with(|c: char| c.is_ascii_alphanumeric() || c == '_'))
        });
        if hit {
            cut = i;
            break;
        }
    }
    let head = &description[..cut];
    if head.ends_with('.') { head.to_string() } else { format!("{head}.") }
}

fn is_vendored(source: &str) -> bool {
    !source.contains('/') && source != "local"
}

fn read_skills(skills_dir: &Path) -> Result<Vec<Skill>, String> {
    let mut skills = vec![];
    let mut entries: Vec<_> = std::fs::read_dir(skills_dir).map_err(|e| e.to_string())?.flatten().collect();
    entries.sort_by_key(|e| e.file_name());
    for entry in entries {
        let dir = entry.file_name().to_string_lossy().into_owned();
        let file = entry.path().join("SKILL.md");
        if dir.starts_with('.') || !file.is_file() {
            continue;
        }
        let text = std::fs::read_to_string(&file).map_err(|e| e.to_string())?;
        let fm = frontmatter(&text)?;
        let get = |k: &str| fm.iter().find(|(key, _)| key == k).map(|(_, v)| v.clone()).filter(|v| !v.is_empty());
        let (Some(name), Some(description), Some(source)) = (get("name"), get("description"), get("source")) else {
            return Err(format!("{dir}/SKILL.md: frontmatter needs name, description, and source"));
        };
        skills.push(Skill { summary: summary_of(&description), name, source, dir, file });
    }
    skills.sort_by(|a, b| locale_compare(&a.name, &b.name));
    Ok(skills)
}

fn table(skills: &[&Skill]) -> String {
    let mut lines = vec!["| Skill | Description |".to_string(), "| --- | --- |".to_string()];
    lines.extend(skills.iter().map(|s| format!("| [{}](.agents/skills/{}/SKILL.md) | {} |", s.name, s.dir, s.summary)));
    lines.join("\n")
}

// String.prototype.replace's $-patterns in the replacement, with $1 and $2 the two markers
fn expand(replacement: &str, whole: &str, groups: [&str; 2], before: &str, after: &str) -> String {
    let mut out = String::new();
    let mut chars = replacement.chars().peekable();
    while let Some(c) = chars.next() {
        if c != '$' {
            out.push(c);
            continue;
        }
        match chars.peek().copied() {
            Some('$') => { chars.next(); out.push('$'); }
            Some('&') => { chars.next(); out.push_str(whole); }
            Some('`') => { chars.next(); out.push_str(before); }
            Some('\'') => { chars.next(); out.push_str(after); }
            Some(d @ ('1' | '2')) => { chars.next(); out.push_str(groups[(d as u8 - b'1') as usize]); }
            _ => out.push('$'),
        }
    }
    out
}

fn replace_region(doc: &str, id: &str, body: &str) -> Result<String, String> {
    let open = format!("<!-- skills:{id} -->");
    let close = format!("<!-- /skills:{id} -->");
    let missing = || format!("AGENTS.md is missing the skills:{id} markers");
    let start = doc.find(&open).ok_or_else(missing)?;
    let end = start + open.len() + doc[start + open.len()..].find(&close).ok_or_else(missing)? + close.len();
    let replacement = expand(&format!("$1\n\n{body}\n\n$2"), &doc[start..end], [&open, &close], &doc[..start], &doc[end..]);
    Ok(format!("{}{replacement}{}", &doc[..start], &doc[end..]))
}

fn format(root: &Path, doc: &str) -> Result<String, String> {
    let tmp = root.join(".skills.agents.tmp.md");
    let result = (|| {
        std::fs::write(&tmp, doc).map_err(|e| e.to_string())?;
        let status = Command::new("bun").arg("fmt").arg(&tmp).stdout(Stdio::null()).stderr(Stdio::null()).status().map_err(|e| e.to_string())?;
        if !status.success() {
            return Err(format!("bun fmt failed with exit code {}", status.code().unwrap_or(1)));
        }
        std::fs::read_to_string(&tmp).map_err(|e| e.to_string())
    })();
    let _ = std::fs::remove_file(&tmp);
    result
}

fn render(root: &Path, skills_dir: &Path, agents: &Path) -> Result<String, String> {
    let skills = read_skills(skills_dir)?;
    let doc = std::fs::read_to_string(agents).map_err(|e| e.to_string())?;
    let custom: Vec<&Skill> = skills.iter().filter(|s| !is_vendored(&s.source)).collect();
    let vendored: Vec<&Skill> = skills.iter().filter(|s| is_vendored(&s.source)).collect();
    let doc = replace_region(&doc, "custom", &table(&custom))?;
    let doc = replace_region(&doc, "vendored", &table(&vendored))?;
    format(root, &doc)
}

fn digest(text: &str) -> String {
    let hash = Sha256::digest(text.replace("\r\n", "\n").as_bytes());
    hash.iter().map(|b| format!("{b:02x}")).collect::<String>()[..12].to_string()
}

fn outdated(skills_dir: &Path) -> Result<(), String> {
    let skills = read_skills(skills_dir)?;
    let ledger: serde_json::Value = std::fs::read_to_string(skills_dir.join(".sync.json"))
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default();
    for s in &skills {
        let repo = s.source.strip_prefix("https://github.com/").or_else(|| s.source.strip_prefix("http://github.com/")).unwrap_or(&s.source).trim_end_matches('/');
        if !repo.contains('/') {
            let what = if s.source == "local" { "local, no upstream".to_string() } else { format!("vendored ({})", s.source) };
            println!("  {}: {what}", s.name);
            continue;
        }
        let Some(entry) = ledger.get(&s.dir).filter(|e| !e.is_null()) else {
            println!("  {}: untracked (customized here, or synced before tracking existed)", s.name);
            continue;
        };
        let reference = entry.get("ref").and_then(|r| r.as_str()).unwrap_or(UPSTREAM_REF);
        let url = format!("https://raw.githubusercontent.com/{repo}/{reference}/.agents/skills/{}/SKILL.md", s.dir);
        let response = ureq::get(&url).config().http_status_as_error(false).build().call().map_err(|e| e.to_string())?;
        let status = response.status().as_u16();
        if status == 404 {
            println!("  {}: not in {} (local-only or renamed upstream)", s.name, s.source);
            continue;
        }
        if !(200..300).contains(&status) {
            println!("  {}: upstream fetch failed (HTTP {status})", s.name);
            continue;
        }
        let upstream = response.into_body().read_to_string().map_err(|e| e.to_string())?;
        let field = |k: &str| entry.get(k).and_then(|v| v.as_str()).map(String::from);
        let behind = Some(digest(&upstream)) != field("upstream");
        let local = std::fs::read_to_string(&s.file).map_err(|e| e.to_string())?;
        let edited = Some(digest(&local)) != field("written");
        let suffix = if edited { ", edited here (sync keeps your version)" } else { "" };
        println!("  {}: {}{suffix}", s.name, if behind { "DIFFERS from upstream" } else { "up to date" });
    }
    Ok(())
}

fn run() -> Result<ExitCode, String> {
    let root = std::env::current_dir().map_err(|e| e.to_string())?;
    let skills_dir = root.join(".agents/skills");
    let agents = root.join("AGENTS.md");
    match std::env::args().nth(1).as_deref() {
        Some("--outdated") => outdated(&skills_dir)?,
        Some("--check") => {
            let want = render(&root, &skills_dir, &agents)?;
            if std::fs::read_to_string(&agents).map_err(|e| e.to_string())? != want {
                eprintln!("AGENTS.md skills tables are stale. Run: bun packages/scripts/src/skills-manager.ts");
                return Ok(ExitCode::from(1));
            }
            println!("AGENTS.md skills tables are up to date.");
        }
        _ => {
            let doc = render(&root, &skills_dir, &agents)?;
            std::fs::write(&agents, doc).map_err(|e| e.to_string())?;
            println!("Wrote AGENTS.md skills tables.");
        }
    }
    Ok(ExitCode::SUCCESS)
}

fn main() -> ExitCode {
    run().unwrap_or_else(|e| {
        eprintln!("error: {e}");
        ExitCode::from(1)
    })
}
