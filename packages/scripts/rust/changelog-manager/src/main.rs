// Rust port of packages/scripts/src/changelog-manager.ts: fixes CHANGELOG.md's compare links, then names each new contributor by their GitHub login when GITHUB_TOKEN is set
use std::process::exit;

use regex::Regex;

const CHANGELOG_PATH: &str = "CHANGELOG.md";

fn encode_uri_component(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || b"-_.!~*'()".contains(&b) {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

fn github_get(token: &str, path: &str) -> Result<serde_json::Value, String> {
    let mut response = ureq::get(&format!("https://api.github.com{path}"))
        .header("Accept", "application/vnd.github+json")
        .header("Authorization", &format!("Bearer {token}"))
        .header("User-Agent", "changelog-manager")
        .header("X-GitHub-Api-Version", "2022-11-28")
        .call()
        .map_err(|e| format!("GET {path}: {e}"))?;
    let text = response.body_mut().read_to_string().map_err(|e| e.to_string())?;
    serde_json::from_str(&text).map_err(|e| e.to_string())
}

// JS's \w and \d are ASCII, so each class is spelled out
fn extract_email_and_username(line: &str) -> (Option<String>, Option<String>) {
    let content = Regex::new(r"^-\s+").unwrap().replace(line, "").trim().to_string();
    let md = Regex::new(r"\(\[@([A-Za-z0-9_]+)\]\(https?://github\.com/[A-Za-z0-9_-]+/?\)\)").unwrap();
    if let Some(c) = md.captures(&content) {
        return (None, Some(c[1].to_string()));
    }
    if let Some(c) = Regex::new(r"<([^>]+)>").unwrap().captures(&content) {
        let email = c[1].to_string();
        if let Some(g) = Regex::new(r"^([0-9]+\+)?([A-Za-z0-9_]+)@users\.noreply\.github\.com$").unwrap().captures(&email) {
            return (None, Some(g[2].to_string()));
        }
        return (Some(email), None);
    }
    if let Some(c) = Regex::new(r"@([A-Za-z0-9_]+)").unwrap().captures(&content) {
        return (None, Some(c[1].to_string()));
    }
    (None, None)
}

fn find_username_by_email(token: &str, email: &str, owner: &str, repo: &str) -> Option<String> {
    let path = format!("/repos/{}/{}/commits?author={}&per_page=1", encode_uri_component(owner), encode_uri_component(repo), encode_uri_component(email));
    github_get(token, &path).ok()?.get(0)?.get("author")?.get("login")?.as_str().map(String::from)
}

fn get_full_name_by_username(token: &str, username: &str) -> Option<String> {
    github_get(token, &format!("/users/{}", encode_uri_component(username))).ok()?.get("name")?.as_str().map(String::from)
}

fn update_compare_links(lines: &mut [String], owner: &str, repo: &str) {
    let section = Regex::new(r"^## (v[0-9]+\.[0-9]+\.[0-9]+)").unwrap();
    let compare = Regex::new(r"\[compare changes\]\(https://github\.com/[A-Za-z0-9_-]+/[A-Za-z0-9_-]+/compare/([0-9a-f]+)\.\.\.([A-Za-z0-9_.-]+)\)").unwrap();
    let sections: Vec<usize> = (0..lines.len()).filter(|&i| section.is_match(lines[i].trim())).collect();
    for (n, &at) in sections.iter().enumerate() {
        let Some(current) = section.captures(lines[at].trim()).map(|c| c[1].to_string()) else { continue };
        let compare_at = at + 2;
        if compare_at >= lines.len() || !compare.is_match(lines[compare_at].trim()) {
            continue;
        }
        if let Some(&next) = sections.get(n + 1) {
            if let Some(prev) = section.captures(lines[next].trim()).map(|c| c[1].to_string()) {
                lines[compare_at] = format!("[compare changes](https://github.com/{owner}/{repo}/compare/{prev}...{current})");
            }
        }
    }
}

fn process_changelog() -> Result<(), String> {
    let repository = std::env::var("GITHUB_REPOSITORY").map_err(|_| "GITHUB_REPOSITORY is not set".to_string())?;
    let mut parts = repository.split('/');
    let owner = parts.next().unwrap_or_default().to_string();
    let repo = parts.next().unwrap_or_default().to_string();

    let content = std::fs::read_to_string(CHANGELOG_PATH).map_err(|e| e.to_string())?;
    let mut lines: Vec<String> = content.split('\n').map(String::from).collect();
    update_compare_links(&mut lines, &owner, &repo);

    let token = std::env::var("GITHUB_TOKEN").unwrap_or_default();
    if token.is_empty() {
        return std::fs::write(CHANGELOG_PATH, lines.join("\n")).map_err(|e| e.to_string());
    }

    let Some(first) = lines.iter().position(|l| l.trim() == "### ❤️ Contributors") else {
        println!("No contributors section found");
        return Ok(());
    };

    let name_re = Regex::new(r"^-\s+(.+?)(?:\s+[@<]|$)").unwrap();
    for i in first + 1..lines.len() {
        let entry = lines[i].trim().to_string();
        if entry.starts_with("##") {
            break;
        }
        if !entry.starts_with("- ") {
            continue;
        }
        let fallback = name_re.captures(&entry).map(|c| c[1].trim().to_string()).unwrap_or_default();
        let (email, extracted) = extract_email_and_username(&entry);
        let username = extracted.or_else(|| email.and_then(|e| find_username_by_email(&token, &e, &owner, &repo)));
        lines[i] = match username {
            Some(u) => {
                let full = get_full_name_by_username(&token, &u).filter(|n| !n.is_empty()).unwrap_or(fallback);
                format!("- {full} @{u}")
            }
            None => entry,
        };
    }
    std::fs::write(CHANGELOG_PATH, lines.join("\n")).map_err(|e| e.to_string())
}

fn main() {
    if let Err(e) = process_changelog() {
        eprintln!("{e}");
        exit(1);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extract_cases() {
        let some = |s: &str| Some(s.to_string());
        assert_eq!(extract_email_and_username("- Jane Doe ([@jane](https://github.com/jane))"), (None, some("jane")));
        assert_eq!(extract_email_and_username("- Jane Doe <12345+jane@users.noreply.github.com>"), (None, some("jane")));
        assert_eq!(extract_email_and_username("- Jane Doe <jane@example.com>"), (some("jane@example.com"), None));
        assert_eq!(extract_email_and_username("- Jane Doe @jane"), (None, some("jane")));
        assert_eq!(extract_email_and_username("- Jane Doe"), (None, None));
    }

    #[test]
    fn encode_cases() {
        assert_eq!(encode_uri_component("a b@c.com"), "a%20b%40c.com");
        assert_eq!(encode_uri_component("x+y/z"), "x%2By%2Fz");
    }
}
