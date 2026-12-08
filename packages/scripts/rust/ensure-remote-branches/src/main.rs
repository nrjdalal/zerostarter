// Rust port of packages/scripts/src/ensure-remote-branches.ts: the pre-push guard that seeds a fresh GitHub fork's release branches once canary exists
use std::io::IsTerminal;
use std::process::{Command, Stdio};

const RELEASE_BRANCHES: [&str; 1] = ["main"];

fn marker_key(branch: &str, remote: &str) -> String {
    let safe: String = remote.chars().map(|c| if c.is_ascii_alphanumeric() || c == '-' { c } else { '-' }).collect();
    let safe = if safe.chars().next().is_some_and(|c| c.is_ascii_alphabetic()) { safe } else { format!("r-{safe}") };
    format!("zerostarter.seeded.{branch}.{safe}")
}

fn git(args: &[&str]) -> Result<String, String> {
    let out = Command::new("git").args(args).stdin(Stdio::null()).output().map_err(|e| e.to_string())?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Err(if err.is_empty() { format!("git {} failed", args[0]) } else { err });
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

// github.com[:/]owner/repo(.git)(/), as the TS regex reads it
fn github_parts(remote_url: &str) -> Option<(String, String)> {
    let at = remote_url.find("github.com")?;
    let rest = &remote_url[at + "github.com".len()..];
    let rest = rest.strip_prefix(':').or_else(|| rest.strip_prefix('/'))?;
    let (owner, repo) = rest.split_once('/')?;
    if owner.is_empty() {
        return None;
    }
    let repo = repo.strip_suffix('/').unwrap_or(repo);
    let repo = repo.strip_suffix(".git").unwrap_or(repo);
    if repo.is_empty() {
        return None;
    }
    Some((owner.to_string(), repo.to_string()))
}

fn settings_url(remote_url: &str) -> String {
    github_parts(remote_url).map(|(o, r)| format!("https://github.com/{o}/{r}/settings/actions")).unwrap_or_default()
}

fn done(branch: &str, remote: &str) -> bool {
    git(&["config", "--local", "--get", &marker_key(branch, remote)]).map(|v| v == "true").unwrap_or(false)
}

fn mark_done(branch: &str, remote: &str) {
    let _ = git(&["config", "--local", &marker_key(branch, remote), "true"]);
}

fn has_local_branch(name: &str) -> bool {
    git(&["rev-parse", "--verify", "--quiet", &format!("refs/heads/{name}")]).is_ok()
}

fn remote_url(remote: &str) -> String {
    git(&["remote", "get-url", remote]).unwrap_or_default()
}

fn remote_has_branch(remote: &str, branch: &str) -> Option<bool> {
    git(&["ls-remote", "--heads", remote, branch]).ok().map(|out| !out.is_empty())
}

fn print_perms_instructions(remote: &str) {
    let tty = std::io::stderr().is_terminal();
    let url = settings_url(&remote_url(remote));
    let link = |u: &str| if tty { format!("\x1b]8;;{u}\x07\x1b[38;5;208m{u}\x1b[0m\x1b]8;;\x07") } else { u.to_string() };
    eprintln!("zerostarter: enable read-write Actions permissions so the release workflow can run:");
    eprintln!("  1. Open {}", if url.is_empty() { "your repo's Settings -> Actions -> General".to_string() } else { link(&url) });
    eprintln!("  2. Under \"Workflow permissions\", select \"Read and write permissions\"");
    eprintln!("  3. Check \"Allow GitHub Actions to create and approve pull requests\"");
    eprintln!("  4. Click Save");
}

fn ensure_remote_branches(remote: &str) {
    if github_parts(&remote_url(remote)).is_none() {
        return;
    }
    let pending: Vec<&str> = RELEASE_BRANCHES.iter().copied().filter(|b| has_local_branch(b) && !done(b, remote)).collect();
    if pending.is_empty() {
        return;
    }
    let Some(canary_on_remote) = remote_has_branch(remote, "canary") else { return };
    if !canary_on_remote {
        eprintln!("zerostarter: publishing canary; it becomes your default branch. Push again to seed the release branches and open the release PR.");
        print_perms_instructions(remote);
        return;
    }
    for branch in pending {
        let Some(on_remote) = remote_has_branch(remote, branch) else { return };
        if on_remote {
            mark_done(branch, remote);
            continue;
        }
        eprintln!("zerostarter: seeding {branch} on {remote} so the canary -> {branch} release PR can open ...");
        let pushed = Command::new("git").args(["push", "--no-verify", remote, branch]).stdin(Stdio::null()).status().map(|s| s.success()).unwrap_or(false);
        if !pushed {
            eprintln!("zerostarter: could not push {branch} automatically. Push it yourself: git push {remote} {branch}");
            return;
        }
        mark_done(branch, remote);
    }
}

fn main() {
    let remote = std::env::args().nth(1).filter(|r| !r.is_empty()).unwrap_or_else(|| "origin".into());
    ensure_remote_branches(&remote);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn repo_slug(url: &str) -> String {
        github_parts(url).map(|(o, r)| format!("{o}/{r}")).unwrap_or_default()
    }

    #[test]
    fn settings_url_cases() {
        assert_eq!(settings_url("git@github.com:acme/widgets.git"), "https://github.com/acme/widgets/settings/actions");
        assert_eq!(settings_url("https://github.com/acme/widgets.git"), "https://github.com/acme/widgets/settings/actions");
        assert_eq!(settings_url("https://github.com/acme/widgets/"), "https://github.com/acme/widgets/settings/actions");
        assert_eq!(settings_url("https://gitlab.com/acme/widgets.git"), "");
    }

    #[test]
    fn marker_key_cases() {
        assert_eq!(marker_key("main", "origin"), "zerostarter.seeded.main.origin");
        assert_eq!(marker_key("main", "upstream"), "zerostarter.seeded.main.upstream");
        assert_eq!(marker_key("staging", "origin"), "zerostarter.seeded.staging.origin");
        assert_eq!(marker_key("main", "feature/fork"), "zerostarter.seeded.main.feature-fork");
        assert_eq!(marker_key("main", "2fork"), "zerostarter.seeded.main.r-2fork");
    }

    #[test]
    fn repo_slug_cases() {
        assert_eq!(repo_slug("git@github.com:acme/widgets.git"), "acme/widgets");
        assert_eq!(repo_slug("https://github.com/acme/widgets.git"), "acme/widgets");
        assert_eq!(repo_slug("https://gitlab.com/acme/widgets.git"), "");
    }
}
