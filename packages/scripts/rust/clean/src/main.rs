// Rust port of packages/scripts/src/clean.ts: removes the generated artifacts .gitignore names, never entering a dot-folder it does not remove
use std::fs;
use std::path::Path;

const NAMES: [&str; 11] = [
    ".generated",
    ".next",
    ".playwright-cli",
    ".source",
    ".turbo",
    "bundle",
    "coverage",
    "dist",
    "next-env.d.ts",
    "node_modules",
    "vercel-bundle",
];

const PATHS: [&str; 3] = [
    "web/next/content/blog/meta.json",
    "web/next/content/console/docs/meta.json",
    "web/next/content/docs/meta.json",
];

fn remove(path: &Path, failures: &mut Vec<String>) {
    let Ok(meta) = fs::symlink_metadata(path) else { return };
    let result = if meta.is_dir() { fs::remove_dir_all(path) } else { fs::remove_file(path) };
    if let Err(e) = result {
        if e.kind() != std::io::ErrorKind::NotFound {
            failures.push(format!("{}: {e}", path.display()));
        }
    }
}

fn walk(dir: &Path, failures: &mut Vec<String>) {
    let entries = match fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(e) => {
            failures.push(format!("{}: {e}", dir.display()));
            return;
        }
    };
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        let path = entry.path();
        if NAMES.contains(&name.as_str()) || name.ends_with(".tsbuildinfo") {
            remove(&path, failures);
        } else if entry.file_type().map(|t| t.is_dir()).unwrap_or(false) && !name.starts_with('.') {
            walk(&path, failures);
        }
    }
}

fn main() {
    let root = Path::new(".");
    let mut failures = Vec::new();
    walk(root, &mut failures);
    for path in PATHS {
        remove(&root.join(path), &mut failures);
    }
    if !failures.is_empty() {
        eprintln!("{}", failures.join("\n"));
        std::process::exit(1);
    }
}
