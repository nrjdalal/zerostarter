// Rust port of packages/scripts/src/build-sizes.ts's size table; --graph stays TS: it renders with viz.js (graphviz in WASM) and minifies with svgo
use std::path::Path;
use std::process::{Command, exit};

fn files(dir: &Path, rel: &str, out: &mut Vec<(String, u64)>) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        let rel = if rel.is_empty() { name.clone() } else { format!("{rel}/{name}") };
        let path = entry.path();
        let Ok(meta) = std::fs::metadata(&path) else { continue };
        if meta.is_dir() {
            files(&path, &rel, out);
        } else {
            out.push((rel, meta.len()));
        }
    }
}

// Bun's Glob("*.d.mts") matches a top-level entry alone, since * stops at a slash
fn dir_size(path: &str, exclude_top_dmts: bool) -> u64 {
    if exclude_top_dmts {
        let mut all = Vec::new();
        files(Path::new(path), "", &mut all);
        return all.iter().filter(|(rel, _)| rel.contains('/') || !rel.ends_with(".d.mts")).map(|(_, size)| size).sum();
    }
    let Ok(out) = Command::new("du").args(["-sk", path]).output() else { return 0 };
    if !out.status.success() {
        return 0;
    }
    String::from_utf8_lossy(&out.stdout).split('\t').next().and_then(|k| k.trim().parse::<u64>().ok()).map(|k| k * 1024).unwrap_or(0)
}

fn format_size(bytes: u64) -> String {
    if bytes == 0 {
        return "-".into();
    }
    if bytes < 1024 {
        return format!("{bytes} B");
    }
    if bytes < 1024 * 1024 {
        return format!("{:.2} KB", bytes as f64 / 1024.0);
    }
    format!("{:.2} MB", bytes as f64 / (1024.0 * 1024.0))
}

fn main() {
    if std::env::args().any(|a| a == "--graph") {
        eprintln!("build-sizes: --graph stays TS (viz.js and svgo); run bun packages/scripts/src/build-sizes.ts --graph");
        exit(2);
    }
    let dist = dir_size("api/hono/dist", true);
    let bundle = dir_size("api/hono/bundle", false);
    let standalone = dir_size("web/next/.next/standalone", false);
    let statics = dir_size("web/next/.next/static", false);

    let rows: Vec<[String; 3]> = vec![
        ["@api/hono".into(), "dist".into(), format_size(dist)],
        ["".into(), "bundle *".into(), format_size(bundle)],
        ["@web/next".into(), "standalone".into(), format_size(standalone)],
        ["".into(), "static".into(), format_size(statics)],
        ["".into(), "standalone + static *".into(), format_size(standalone + statics)],
    ];
    let mut widths = [0usize; 3];
    for row in &rows {
        for i in 0..3 {
            widths[i] = widths[i].max(row[i].chars().count());
        }
    }
    let line = |l: &str, m: &str, r: &str| {
        format!("{l}{}{m}{}{m}{}{r}", "─".repeat(widths[0] + 2), "─".repeat(widths[1] + 2), "─".repeat(widths[2] + 2))
    };
    let fmt_row = |row: &[String; 3]| {
        format!("│ {:<w0$} │ {:<w1$} │ {:>w2$} │", row[0], row[1], row[2], w0 = widths[0], w1 = widths[1], w2 = widths[2])
    };
    println!("{}", line("┌", "┬", "┐"));
    println!("│ {:<w0$} │ {:<w1$} │ {:>w2$} │", "App", "Serve", "Size", w0 = widths[0], w1 = widths[1], w2 = widths[2]);
    println!("{}", line("├", "┼", "┤"));
    println!("{}", fmt_row(&rows[0]));
    println!("{}", fmt_row(&rows[1]));
    println!("{}", line("├", "┼", "┤"));
    for row in &rows[2..] {
        println!("{}", fmt_row(row));
    }
    println!("{}", line("└", "┴", "┘"));
}
