// Rust port of packages/scripts/src/sync-ignore.ts: writes .dockerignore from .gitignore; --check writes nothing and exits 1 on a difference
use std::path::Path;
use std::process::exit;

const GIT_TAIL: &str = "# git overrides";
const DOCKER_TAIL: [&str; 3] = ["# docker overrides", ".git", "!.env.example"];
const SLASHLESS_FOLDERS: [&str; 1] = [".vercel"];

fn to_docker(line: &str) -> String {
    if line.is_empty() || line.starts_with('#') {
        return line.to_string();
    }
    let bang = if line.starts_with('!') { "!" } else { "" };
    let pattern = &line[bang.len()..];
    let anchored = pattern.len() > 1 && pattern[..pattern.len() - 1].contains('/');
    let folder = pattern.ends_with('/') || SLASHLESS_FOLDERS.contains(&pattern);
    if folder && !anchored { format!("{bang}**/{pattern}") } else { line.to_string() }
}

fn main() {
    let root = Path::new(".");
    let text = std::fs::read_to_string(root.join(".gitignore")).unwrap_or_else(|e| {
        eprintln!("{e}");
        exit(1)
    });
    let lines: Vec<&str> = text.split('\n').map(|l| l.strip_suffix('\r').unwrap_or(l)).collect();
    let Some(tail) = lines.iter().position(|l| *l == GIT_TAIL) else {
        eprintln!(".gitignore has no \"{GIT_TAIL}\" line, which starts the tail .dockerignore replaces");
        exit(1)
    };
    let mut want: Vec<String> = lines[..tail].iter().map(|l| to_docker(l)).collect();
    want.extend(DOCKER_TAIL.iter().map(|s| s.to_string()));
    want.push(String::new());
    let want = want.join("\n");

    let path = root.join(".dockerignore");
    let have = std::fs::read_to_string(&path).ok().map(|s| s.replace("\r\n", "\n"));
    if std::env::args().any(|a| a == "--check") {
        if have.as_deref() != Some(want.as_str()) {
            eprintln!(".dockerignore differs from .gitignore's mirror; run bun run sync:ignore");
            exit(1)
        }
    } else if have.as_deref() != Some(want.as_str()) {
        std::fs::write(&path, want).unwrap_or_else(|e| {
            eprintln!("{e}");
            exit(1)
        });
    }
}
