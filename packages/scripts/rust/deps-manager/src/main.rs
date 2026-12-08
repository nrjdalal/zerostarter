// Rust port of packages/scripts/src/deps-manager.ts: the same catalog moves, caret rewrites, sort order (ICU root collation, as localeCompare) and log lines
use std::cmp::Ordering;
use std::collections::{HashMap, HashSet};
use std::process::ExitCode;
use std::sync::LazyLock;

use icu_collator::{Collator, CollatorBorrowed, CollatorPreferences, options::CollatorOptions};
use serde_json::{Map, Value};

const DEP_SECTIONS: [&str; 4] = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];

static COLLATOR: LazyLock<CollatorBorrowed<'static>> =
    LazyLock::new(|| Collator::try_new(CollatorPreferences::default(), CollatorOptions::default()).unwrap());

fn locale_compare(a: &str, b: &str) -> Ordering {
    COLLATOR.compare(a, b)
}

fn is_local_protocol(v: &str) -> bool {
    ["workspace:", "file:", "link:", "portal:"].iter().any(|p| v.starts_with(p))
}

// /^\d+(?:\.\d+){0,2}(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/
fn is_plain_version(s: &str) -> bool {
    let (core, rest) = s.split_at(s.find(['-', '+']).unwrap_or(s.len()));
    let parts: Vec<&str> = core.split('.').collect();
    if parts.len() > 3 || parts.iter().any(|p| p.is_empty() || !p.bytes().all(|b| b.is_ascii_digit())) {
        return false;
    }
    let ident = |t: &str| !t.is_empty() && t.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-');
    let (pre, build) = match rest.find('+') {
        Some(i) => (&rest[..i], Some(&rest[i + 1..])),
        None => (rest, None),
    };
    (pre.is_empty() || pre.strip_prefix('-').is_some_and(ident)) && build.is_none_or(ident)
}

fn is_non_range_spec(v: &str) -> bool {
    v.contains(':') || v.contains('/')
}

fn to_caret_range(spec: &str) -> Option<String> {
    if is_plain_version(spec) {
        return Some(format!("^{spec}"));
    }
    spec.strip_prefix('~').filter(|s| is_plain_version(s)).map(|s| format!("^{s}"))
}

fn sort_object_deep(value: &Value) -> Value {
    match value {
        Value::Array(items) => Value::Array(items.iter().map(sort_object_deep).collect()),
        Value::Object(map) => {
            let mut keys: Vec<&String> = map.keys().collect();
            keys.sort_by(|a, b| locale_compare(a, b));
            Value::Object(keys.into_iter().map(|k| (k.clone(), sort_object_deep(&map[k]))).collect())
        }
        v => v.clone(),
    }
}

// The root's catalog, then each named catalog in `catalogs`, as eachCatalog lists them
fn each_catalog(pkg: &mut Map<String, Value>, mut f: impl FnMut(&mut Map<String, Value>)) {
    if let Some(Value::Object(c)) = pkg.get_mut("catalog") {
        f(c);
    }
    if let Some(Value::Object(groups)) = pkg.get_mut("catalogs") {
        for group in groups.values_mut() {
            if let Value::Object(g) = group {
                f(g);
            }
        }
    }
}

struct Rewrite {
    name: String,
    from: String,
    to: String,
}

fn normalize_catalog_ranges(pkg: &mut Map<String, Value>) -> (Vec<(String, String)>, Vec<Rewrite>) {
    let mut rewritten = vec![];
    let mut manual = vec![];
    each_catalog(pkg, |catalog| {
        for (name, spec) in catalog.iter_mut() {
            let Value::String(s) = spec else { continue };
            if s.starts_with('^') || is_non_range_spec(s) {
                continue;
            }
            match to_caret_range(s) {
                Some(caret) => {
                    rewritten.push(Rewrite { name: name.clone(), from: s.clone(), to: caret.clone() });
                    *spec = Value::String(caret);
                }
                None => manual.push((name.clone(), s.clone())),
            }
        }
    });
    rewritten.sort_by(|a, b| locale_compare(&a.name, &b.name));
    manual.sort_by(|a, b| locale_compare(&a.0, &b.0));
    (manual, rewritten)
}

fn read_json(path: &str) -> Result<(String, Map<String, Value>), String> {
    let raw = std::fs::read_to_string(path).map_err(|e| format!("{path}: {e}"))?;
    match serde_json::from_str::<Value>(&raw) {
        Ok(Value::Object(map)) => Ok((raw, map)),
        Ok(_) => Err(format!("{path}: not an object")),
        Err(e) => Err(format!("SyntaxError: JSON Parse error in {path}: {e}")),
    }
}

fn write_json_if_changed(path: &str, value: &Map<String, Value>, prev: &str) -> Result<(), String> {
    let next = serde_json::to_string_pretty(value).unwrap() + "\n";
    if next != prev {
        std::fs::write(path, next).map_err(|e| format!("{path}: {e}"))?;
    }
    Ok(())
}

fn manifest_paths(root: &Map<String, Value>) -> Vec<String> {
    let mut paths = vec!["package.json".to_string()];
    let options = glob::MatchOptions { require_literal_leading_dot: true, ..Default::default() };
    if let Some(Value::Array(patterns)) = root.get("workspaces") {
        for pattern in patterns.iter().filter_map(Value::as_str) {
            for file in glob::glob_with(&format!("{pattern}/package.json"), options).into_iter().flatten().flatten() {
                if file.is_file() {
                    paths.push(file.to_string_lossy().replace('\\', "/"));
                }
            }
        }
    }
    paths.sort_by(|a, b| a.encode_utf16().cmp(b.encode_utf16()));
    paths
}

fn run() -> Result<(), String> {
    let (root_raw, mut root) = read_json("package.json")?;
    let mut root_mutated = false;
    for key in ["catalog", "catalogs"] {
        if let Some(v @ Value::Object(_)) = root.get(key) {
            let sorted = sort_object_deep(v);
            root.insert(key.to_string(), sorted);
            root_mutated = true;
        }
    }
    let mut catalog_keys: HashSet<String> = HashSet::new();
    let mut catalog_order: Vec<String> = vec![];
    each_catalog(&mut root, |c| {
        for k in c.keys() {
            if catalog_keys.insert(k.clone()) {
                catalog_order.push(k.clone());
            }
        }
    });

    let pkg_paths = manifest_paths(&root);
    let mut used_deps: HashSet<String> = HashSet::new();
    let mut used_versions: Vec<(String, Vec<String>)> = vec![];
    let mut index: HashMap<String, usize> = HashMap::new();
    for path in &pkg_paths {
        let Ok((_, pkg)) = read_json(path) else { continue };
        for section in DEP_SECTIONS {
            let Some(Value::Object(deps)) = pkg.get(section) else { continue };
            for (name, version) in deps {
                used_deps.insert(name.clone());
                let at = *index.entry(name.clone()).or_insert_with(|| {
                    used_versions.push((name.clone(), vec![]));
                    used_versions.len() - 1
                });
                let version = version.as_str().unwrap_or_default().to_string();
                if !used_versions[at].1.contains(&version) {
                    used_versions[at].1.push(version);
                }
            }
        }
    }

    let mut safe_to_move: Vec<(String, String)> = vec![];
    let mut unsafe_missing: Vec<String> = vec![];
    for (name, versions) in &used_versions {
        if catalog_keys.contains(name) {
            continue;
        }
        let non_local: Vec<&String> = versions.iter().filter(|v| !is_local_protocol(v)).collect();
        match non_local.len() {
            0 => {}
            1 => safe_to_move.push((name.clone(), non_local[0].clone())),
            _ => unsafe_missing.push(name.clone()),
        }
    }
    let safe_names: HashSet<&String> = safe_to_move.iter().map(|(n, _)| n).collect();

    if !safe_to_move.is_empty() {
        if !matches!(root.get("catalog"), Some(Value::Object(_))) {
            root.insert("catalog".to_string(), Value::Object(Map::new()));
        }
        let Some(Value::Object(catalog)) = root.get_mut("catalog") else { unreachable!() };
        for (name, version) in &safe_to_move {
            catalog.insert(name.clone(), Value::String(version.clone()));
            if catalog_keys.insert(name.clone()) {
                catalog_order.push(name.clone());
            }
        }
        let sorted = sort_object_deep(&root["catalog"]);
        root.insert("catalog".to_string(), sorted);
        root_mutated = true;
    }

    let (manual_ranges, rewritten) = normalize_catalog_ranges(&mut root);
    if !rewritten.is_empty() {
        root_mutated = true;
    }
    if root_mutated {
        write_json_if_changed("package.json", &root, &root_raw)?;
    }

    for path in &pkg_paths {
        let Ok((raw, mut pkg)) = read_json(path) else { continue };
        let mut mutated = false;
        for section in DEP_SECTIONS {
            let Some(Value::Object(deps)) = pkg.get_mut(section) else { continue };
            for (name, version) in deps.iter_mut() {
                let v = version.as_str().unwrap_or_default();
                if is_local_protocol(v) {
                    continue;
                }
                if !catalog_keys.contains(name) && !safe_names.contains(name) {
                    continue;
                }
                if v != "catalog:" {
                    *version = Value::String("catalog:".to_string());
                    mutated = true;
                }
            }
            if mutated {
                let sorted = sort_object_deep(&pkg[section]);
                pkg.insert(section.to_string(), sorted);
            }
        }
        if mutated {
            write_json_if_changed(path, &pkg, &raw)?;
        }
    }

    let mut unused: Vec<&String> = catalog_order.iter().filter(|k| !used_deps.contains(*k)).collect();
    unused.sort_by(|a, b| locale_compare(a, b));
    unsafe_missing.sort_by(|a, b| locale_compare(a, b));

    if unused.is_empty() && unsafe_missing.is_empty() && safe_to_move.is_empty() && rewritten.is_empty() && manual_ranges.is_empty() {
        return Ok(());
    }
    if !rewritten.is_empty() {
        println!("[INFO] Normalized catalog ranges to caret:");
        for r in &rewritten {
            println!("- {}: {} -> {}", r.name, r.from, r.to);
        }
        println!();
    }
    if !manual_ranges.is_empty() {
        println!("[INFO] Catalog ranges that are not caret and cannot be converted safely:");
        for (name, spec) in &manual_ranges {
            println!("- {name}@{spec}");
        }
        println!();
    }
    if !safe_to_move.is_empty() {
        println!("[INFO] Auto-moved deps to catalog:");
        let mut moved = safe_to_move.clone();
        moved.sort_by(|a, b| locale_compare(&a.0, &b.0));
        for (k, v) in moved {
            println!("- {k}@{v}");
        }
        println!();
    }
    if !unused.is_empty() {
        println!("[INFO] Unused deps in catalog:");
        for k in unused {
            println!("- {k}");
        }
        println!();
    }
    if !unsafe_missing.is_empty() {
        println!("[INFO] Not safe to auto-move. Please move manually:");
        for k in &unsafe_missing {
            println!("- {k}");
        }
        println!();
    }
    Ok(())
}

fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("{e}");
            ExitCode::from(1)
        }
    }
}
