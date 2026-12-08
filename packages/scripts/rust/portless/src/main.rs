// Rust port of packages/scripts/src/portless.ts: derives the web and API URLs from PORTLESS_URL, then runs the real dev command with them set
use std::os::unix::process::CommandExt;
use std::process::{Command, exit};

use url::Url;

fn derive_urls(portless_url: &str) -> Option<(String, String)> {
    let base = Url::parse(portless_url).ok()?;
    let labels: Vec<String> = base.host_str()?.split('.').map(String::from).collect();
    let api_idx = labels.len() as isize - 3;
    let is_api = api_idx >= 0 && labels[api_idx as usize] == "api";
    let mut web = labels.clone();
    let mut api = labels.clone();
    if is_api {
        web.remove(api_idx as usize);
    } else {
        let at = labels.len().saturating_sub(2);
        api.insert(at, "api".into());
    }
    let origin = |host: &[String]| -> Option<String> {
        let mut url = base.clone();
        url.set_host(Some(&host.join("."))).ok()?;
        Some(url.origin().ascii_serialization())
    };
    Some((origin(&web)?, origin(&api)?))
}

fn main() {
    let cmd: Vec<String> = std::env::args().skip(1).collect();
    if cmd.is_empty() {
        eprintln!("portless: no command given");
        exit(1);
    }
    let mut command = Command::new(&cmd[0]);
    command.args(&cmd[1..]);
    if let Ok(portless_url) = std::env::var("PORTLESS_URL") {
        if !portless_url.is_empty() {
            let Some((web, api)) = derive_urls(&portless_url) else {
                eprintln!("portless: PORTLESS_URL is not a URL: {portless_url}");
                exit(1)
            };
            command.env("NEXT_PUBLIC_APP_URL", &web);
            command.env("NEXT_PUBLIC_API_URL", &api);
            command.env("HONO_APP_URL", &api);
            command.env("HONO_TRUSTED_ORIGINS", &web);
        }
    }
    // exec hands the process to the command, so a signal reaches it directly, as the TS version forwards SIGINT and SIGTERM
    let error = command.exec();
    eprintln!("portless: {error}");
    exit(1);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pair(web: &str, api: &str) -> Option<(String, String)> {
        Some((web.into(), api.into()))
    }

    #[test]
    fn derive_urls_cases() {
        assert_eq!(derive_urls("http://zerostarter.localhost:1355"), pair("http://zerostarter.localhost:1355", "http://api.zerostarter.localhost:1355"));
        assert_eq!(derive_urls("http://api.zerostarter.localhost:1355"), pair("http://zerostarter.localhost:1355", "http://api.zerostarter.localhost:1355"));
        assert_eq!(derive_urls("http://feat.zerostarter.localhost:1355"), pair("http://feat.zerostarter.localhost:1355", "http://feat.api.zerostarter.localhost:1355"));
        assert_eq!(derive_urls("http://feat.api.zerostarter.localhost:1355"), pair("http://feat.zerostarter.localhost:1355", "http://feat.api.zerostarter.localhost:1355"));
    }
}
