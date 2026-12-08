// Rust port of packages/scripts/src/auth-schema.ts: regenerates packages/db/src/schema/auth.ts through the auth CLI (run by bunx under Node), oxlint's fix and bun fmt; --check compares instead of writing
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio, exit};

fn root() -> PathBuf {
    // the binary sits in <root>/target/release, the TS script in <root>/packages/scripts/src; both resolve the repo root
    let exe = std::env::current_exe().expect("current_exe");
    exe.ancestors().find(|p| p.join("packages/auth").is_dir()).map(Path::to_path_buf).unwrap_or_else(|| PathBuf::from("."))
}

fn capture(cmd: &[&str], cwd: &Path, stdin: Option<&str>) -> Result<String, String> {
    let mut child = Command::new(cmd[0])
        .args(&cmd[1..])
        .current_dir(cwd)
        .stdin(if stdin.is_some() { Stdio::piped() } else { Stdio::null() })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("{} failed: {e}", cmd.join(" ")))?;
    if let Some(text) = stdin {
        let mut pipe = child.stdin.take().expect("stdin");
        let text = text.to_string();
        std::thread::spawn(move || {
            let _ = pipe.write_all(text.as_bytes());
        });
    }
    let out = child.wait_with_output().map_err(|e| e.to_string())?;
    let stdout = String::from_utf8_lossy(&out.stdout).into_owned();
    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr);
        let code = out.status.code().map(|c| c.to_string()).unwrap_or_else(|| "null".into());
        return Err(format!("{} failed ({code}):\n{}", cmd.join(" "), if stderr.is_empty() { stdout.as_str() } else { stderr.as_ref() }));
    }
    Ok(stdout)
}

fn main() {
    let root = root();
    let auth_package = root.join("packages/auth");
    let config = auth_package.join("auth-schema.config.ts");
    let target = root.join("packages/db/src/schema/auth.ts");
    let check = std::env::args().any(|a| a == "--check");
    let scratch = root.join(".generated/auth-schema.ts");

    let _ = fs::create_dir_all(scratch.parent().unwrap());
    fs::write(&scratch, "").expect("write scratch");
    let s = |p: &Path| p.to_string_lossy().into_owned();
    let result = (|| {
        capture(&["bunx", "auth", "generate", "--config", &s(&config), "--output", &s(&scratch), "-y"], &auth_package, None)?;
        let mut pass = 0;
        while Command::new("bunx")
            .args(["oxlint", "--fix", &s(&scratch)])
            .current_dir(&root)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .status()
            .map_err(|e| format!("bunx oxlint --fix {} failed: {e}", s(&scratch)))?
            .code()
            .is_some_and(|c| c != 0)
        {
            pass += 1;
            if pass == 5 {
                return Err(format!("oxlint --fix left {} out of order after 5 passes", s(&scratch)));
            }
        }
        let text = fs::read_to_string(&scratch).map_err(|e| e.to_string())?;
        capture(&["bun", "fmt", &format!("--stdin-filepath={}", s(&target))], &auth_package, Some(&text))
    })();
    let _ = fs::remove_file(&scratch);
    let generated = result.unwrap_or_else(|e| {
        eprintln!("{e}");
        exit(1)
    });

    let lf = |t: &str| t.replace("\r\n", "\n");
    let current = fs::read_to_string(&target).unwrap_or_default();
    if check {
        if lf(&generated) != lf(&current) {
            eprintln!("packages/db/src/schema/auth.ts is not what the generator emits; run: bun run auth:schema");
            exit(1);
        }
        println!("auth schema is in sync");
    } else {
        fs::write(&target, generated).expect("write target");
        println!("wrote {}", target.display());
    }
}
