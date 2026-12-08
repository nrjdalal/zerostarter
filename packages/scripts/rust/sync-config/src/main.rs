// Rust port of packages/scripts/src/sync-config.ts: the same template and patches, the same drift test (key order ignored, ICU root collation as localeCompare) and the same writes, still formatted by `bun run format`
use std::cmp::Ordering;
use std::collections::{BTreeMap, HashSet};
use std::path::Path;
use std::process::{Command, ExitCode};
use std::sync::LazyLock;

use icu_collator::{Collator, CollatorBorrowed, CollatorPreferences, options::CollatorOptions};
use serde_json::{Map, Value};

type Json = Map<String, Value>;

static COLLATOR: LazyLock<CollatorBorrowed<'static>> =
    LazyLock::new(|| Collator::try_new(CollatorPreferences::default(), CollatorOptions::default()).unwrap());

fn locale_compare(a: &str, b: &str) -> Ordering {
    COLLATOR.compare(a, b)
}

fn merge(base: &Json, patch: &Json) -> Json {
    let mut out = base.clone();
    for (key, value) in patch {
        if value.is_null() {
            out.shift_remove(key);
        } else {
            let merged = match (value, out.get(key)) {
                (Value::Object(p), Some(Value::Object(b))) => Value::Object(merge(b, p)),
                _ => value.clone(),
            };
            out.insert(key.clone(), merged);
        }
    }
    out
}

fn sort_keys(value: &Json) -> Json {
    let mut entries: Vec<(&String, &Value)> = value.iter().collect();
    entries.sort_by(|a, b| locale_compare(a.0, b.0));
    entries.into_iter().map(|(k, v)| (k.clone(), v.clone())).collect()
}

fn deep_sorted(value: &Value) -> Value {
    match value {
        Value::Object(m) => Value::Object(sort_keys(m).into_iter().map(|(k, v)| (k, deep_sorted(&v))).collect()),
        Value::Array(a) => Value::Array(a.iter().map(deep_sorted).collect()),
        v => v.clone(),
    }
}

fn canonical(value: Option<&Value>) -> Option<String> {
    value.map(|v| serde_json::to_string(&deep_sorted(v)).unwrap())
}

fn read_json(path: &Path) -> Option<Value> {
    serde_json::from_str(&std::fs::read_to_string(path).ok()?).ok()
}

fn obj(value: Option<&Value>) -> Json {
    match value {
        Some(Value::Object(m)) => m.clone(),
        _ => Json::new(),
    }
}

fn tsconfig(base: &Json, patch: &Json) -> Json {
    let mut merged = merge(base, patch);
    let options = sort_keys(&obj(merged.get("compilerOptions")));
    merged.insert("compilerOptions".to_string(), Value::Object(options));
    merged
}

fn scan(root: &Path, pattern: &str) -> Vec<String> {
    let options = glob::MatchOptions { require_literal_leading_dot: true, ..Default::default() };
    let full = format!("{}/{pattern}", glob::Pattern::escape(&root.to_string_lossy()));
    let prefix = format!("{}/", root.to_string_lossy());
    glob::glob_with(&full, options)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|p| p.is_file())
        .map(|p| p.to_string_lossy().strip_prefix(&prefix).unwrap_or_default().replace('\\', "/"))
        .collect()
}

fn dirname(file: &str) -> &str {
    file.rfind('/').map_or(".", |i| &file[..i])
}

fn relative(from: &str, to: &str) -> String {
    let from: Vec<&str> = from.split('/').filter(|s| !s.is_empty() && *s != ".").collect();
    let to: Vec<&str> = to.split('/').filter(|s| !s.is_empty() && *s != ".").collect();
    let common = from.iter().zip(&to).take_while(|(a, b)| a == b).count();
    let mut parts: Vec<&str> = vec![".."; from.len() - common];
    parts.extend(&to[common..]);
    parts.join("/")
}

fn utf16_sort(items: &mut [String]) {
    items.sort_by(|a, b| a.encode_utf16().cmp(b.encode_utf16()));
}

fn main() -> ExitCode {
    let root = std::env::current_dir().unwrap();
    let here = root.join("packages/scripts/src/sync-config");
    let check = std::env::args().skip(1).any(|a| a == "--check");

    let Some(Value::Object(template)) = read_json(&here.join("template.json")) else {
        eprintln!("sync:config: cannot read packages/scripts/src/sync-config/template.json");
        return ExitCode::from(1);
    };
    let mut used = HashSet::from(["template.json".to_string()]);
    let mut patch_for = |dir: &str| -> Json {
        let name = format!("{}.json", dir.strip_prefix('.').unwrap_or(dir).replace('/', "-"));
        let patch = obj(read_json(&here.join(&name)).as_ref());
        used.insert(name);
        patch
    };

    let mut expected: BTreeMap<String, Value> = BTreeMap::new();
    let root_package = obj(read_json(&root.join("package.json")).as_ref());
    let workspaces: Vec<String> = match root_package.get("workspaces") {
        Some(Value::Array(a)) => a.iter().filter_map(|v| v.as_str().map(String::from)).collect(),
        _ => vec![],
    };
    for pattern in workspaces {
        for file in scan(&root, &format!("{pattern}/package.json")) {
            let dir = dirname(&file).to_string();
            let pkg = obj(read_json(&root.join(&file)).as_ref());
            if pkg.get("name").and_then(Value::as_str) == Some("@packages/config") {
                continue;
            }
            let patch = patch_for(&dir);
            let wanted = merge(&obj(template.get("package")), &obj(patch.get("package")));
            let runtime = obj(pkg.get("dependencies"));
            let mut dev = obj(pkg.get("devDependencies"));
            for (name, version) in obj(wanted.get("devDependencies")) {
                if !runtime.contains_key(&name) {
                    dev.insert(name, version);
                }
            }
            let mut scripts = obj(pkg.get("scripts"));
            for (k, v) in obj(wanted.get("scripts")) {
                scripts.insert(k, v);
            }
            let mut out = pkg.clone();
            out.insert("devDependencies".to_string(), Value::Object(sort_keys(&dev)));
            out.insert("scripts".to_string(), Value::Object(sort_keys(&scripts)));
            expected.insert(file.clone(), Value::Object(out));
            expected.insert(
                format!("{dir}/tsconfig.json"),
                Value::Object(tsconfig(&obj(template.get("tsconfig")), &obj(patch.get("tsconfig")))),
            );
        }
    }

    for file in scan(&root, ".tests/**/tsconfig.json") {
        let dir = dirname(&file).to_string();
        let stripped = dir.strip_prefix(".tests/").unwrap_or(&dir);
        let subject = match stripped.strip_prefix("github/") {
            Some(rest) => format!(".github/{rest}"),
            None => stripped.to_string(),
        };
        let patch = patch_for(&dir);
        let mut base = Json::new();
        base.insert("extends".to_string(), Value::String(format!("{}/tsconfig.json", relative(&dir, &subject))));
        for (k, v) in obj(template.get("tests")) {
            base.insert(k, v);
        }
        expected.insert(file, Value::Object(tsconfig(&base, &obj(patch.get("tsconfig")))));
    }

    let mut files: Vec<String> = expected.keys().cloned().collect();
    utf16_sort(&mut files);
    let drifted: Vec<String> = files
        .into_iter()
        .filter(|f| canonical(read_json(&root.join(f)).as_ref()) != canonical(expected.get(f)))
        .collect();

    let mut unused: Vec<String> = std::fs::read_dir(&here)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.path().is_file())
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .filter(|n| n.ends_with(".json") && !n.starts_with('.') && !used.contains(n))
        .collect();
    if !unused.is_empty() {
        utf16_sort(&mut unused);
        eprintln!("sync:config: these patches match no target (rename or remove them):");
        for name in &unused {
            eprintln!("  packages/scripts/src/sync-config/{name}");
        }
    }

    if check {
        if !drifted.is_empty() {
            eprintln!("sync:config: drifted from the template (bun run sync:config rewrites them):");
            for file in &drifted {
                eprintln!("  {file}");
            }
        }
        return if drifted.is_empty() && unused.is_empty() { ExitCode::SUCCESS } else { ExitCode::from(1) };
    }

    for file in &drifted {
        let path = root.join(file);
        if let Some(parent) = path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let text = serde_json::to_string_pretty(&expected[file]).unwrap() + "\n";
        if let Err(e) = std::fs::write(&path, text) {
            eprintln!("{file}: {e}");
            return ExitCode::from(1);
        }
    }
    if !drifted.is_empty() {
        let status = Command::new("bun").args(["run", "format"]).args(&drifted).current_dir(&root).status();
        match status.map(|s| s.code().unwrap_or(1)) {
            Ok(0) => {}
            Ok(code) => return ExitCode::from(code as u8),
            Err(_) => return ExitCode::from(1),
        }
    }
    println!("sync:config: {} file(s) written", drifted.len());
    if unused.is_empty() { ExitCode::SUCCESS } else { ExitCode::from(1) }
}
