// Rust port of packages/scripts/src/migrate-on-deploy.ts: applies pending migrations only on deploy branches (production and canary)
use std::process::{Command, exit};

fn main() {
    let env = std::env::var("VERCEL_ENV").unwrap_or_else(|_| "unset".into());
    let git_ref = std::env::var("VERCEL_GIT_COMMIT_REF").unwrap_or_else(|_| "unset".into());
    if env != "production" && git_ref != "canary" {
        println!("[migrate-on-deploy] skip, VERCEL_ENV={env}, ref={git_ref}");
        exit(0);
    }
    println!("[migrate-on-deploy] applying pending migrations, VERCEL_ENV={env}, ref={git_ref}");
    // stays TS: the migration itself is drizzle-kit's, run through the db:migrate script
    let status = Command::new("bun").args(["run", "db:migrate"]).status().unwrap_or_else(|e| {
        eprintln!("[migrate-on-deploy] {e}");
        exit(1)
    });
    // Bun's $ throws on a failed command, so the TS script exits 1 whatever the child's code
    if !status.success() {
        exit(1);
    }
    println!("[migrate-on-deploy] done");
}
