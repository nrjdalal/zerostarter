// Rust port of packages/scripts/src/sync-shadcn.ts: rescaffolds web/next's shadcn components, then reapplies shadcn-customize and formats; runs from the repo root (cwd)
use std::process::{Command, Stdio, exit};

const GUARDED: [&str; 10] = [
    "web/next/src/components/ui",
    "web/next/components.json",
    "web/next/package.json",
    "bun.lock",
    "package.json",
    "web/next/src/app/layout.tsx",
    "web/next/src/app/globals.css",
    "web/next/src/app/shadcn.css",
    "web/next/src/hooks",
    "web/next/src/lib",
];

fn run(cmd: &[&str], cwd: &str) {
    let status = Command::new(cmd[0]).args(&cmd[1..]).current_dir(cwd).status();
    match status {
        Ok(s) if s.success() => {}
        Ok(s) => exit(s.code().unwrap_or(1)),
        Err(_) => exit(1),
    }
}

fn main() {
    let dirty = Command::new("git").args(["status", "--porcelain", "--"]).args(GUARDED).stderr(Stdio::inherit()).output().unwrap_or_else(|_| exit(1));
    if !dirty.status.success() {
        exit(dirty.status.code().unwrap_or(1));
    }
    if !dirty.stdout.is_empty() {
        eprintln!("sync:shadcn: these files have uncommitted changes, and the sync can overwrite them. Commit or stash them first:");
        eprintln!("{}", String::from_utf8_lossy(&dirty.stdout).trim_end());
        exit(1);
    }

    let _ = std::fs::remove_file("web/next/components.json");
    let _ = std::fs::remove_dir_all("web/next/src/components/ui");
    run(&["bunx", "shadcn@latest", "init", "--template", "next", "--preset", "a16C8", "--base", "base"], "web/next");
    run(&["bunx", "shadcn@latest", "add", "-a", "--overwrite"], "web/next");
    // shadcn-customize is group A's port; the TS file runs until its binary lands
    run(&["bun", "packages/scripts/src/shadcn-customize.ts"], ".");
    run(&["bun", "run", "format"], ".");
}
