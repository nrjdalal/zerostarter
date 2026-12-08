// Rust port of packages/scripts/src/sync-deps.ts: bun update and install, then name each copy of outside code (pins.json) with a newer version at least 1 day old, then bun outdated
use std::path::{Path, PathBuf};
use std::process::{Command, exit};

use semver::Version;
use serde::Deserialize;

const MIN_AGE_MS: i64 = 86_400_000;

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Pin {
    file: String,
    id: String,
    marker: String,
    package: String,
    recopy: String,
    #[serde(default)]
    starter_only: bool,
    version: String,
}

enum Kind {
    Current,
    Drift,
    Skipped,
    Stale(String),
    Unchecked(String),
}

fn is_stable(v: &str) -> bool {
    let parts: Vec<&str> = v.split('.').collect();
    parts.len() == 3 && parts.iter().all(|p| !p.is_empty() && p.bytes().all(|b| b.is_ascii_digit()))
}

// Date.parse for the registry's ISO 8601 UTC stamps (2024-01-02T03:04:05.678Z)
fn parse_iso_ms(s: &str) -> Option<i64> {
    let (date, time) = s.split_once('T')?;
    let mut d = date.split('-').map(|x| x.parse::<i64>());
    let (y, m, day) = (d.next()?.ok()?, d.next()?.ok()?, d.next()?.ok()?);
    let time = time.strip_suffix('Z')?;
    let (hms, frac) = time.split_once('.').unwrap_or((time, "0"));
    let mut t = hms.split(':').map(|x| x.parse::<i64>());
    let (hh, mm, ss) = (t.next()?.ok()?, t.next()?.ok()?, t.next()?.ok()?);
    let ms: i64 = format!("{:0<3}", &frac[..frac.len().min(3)]).parse().ok()?;
    let (y2, m2) = if m <= 2 { (y - 1, m + 9) } else { (y, m - 3) };
    let era = y2.div_euclid(400);
    let yoe = y2 - era * 400;
    let doy = (153 * m2 + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146_097 + doe - 719_468;
    Some(((days * 24 + hh) * 60 + mm) * 60_000 + ss * 1000 + ms)
}

fn latest_eligible(time: &serde_json::Map<String, serde_json::Value>, now: i64) -> Option<String> {
    let mut latest: Option<String> = None;
    for (version, published) in time {
        if !is_stable(version) {
            continue;
        }
        let Some(at) = published.as_str().and_then(parse_iso_ms) else { continue };
        if now - at < MIN_AGE_MS {
            continue;
        }
        let newer = match &latest {
            None => true,
            Some(l) => Version::parse(version).ok() > Version::parse(l).ok(),
        };
        if newer {
            latest = Some(version.clone());
        }
    }
    latest
}

fn fetch_time(name: &str) -> Result<serde_json::Map<String, serde_json::Value>, String> {
    let url = format!("https://registry.npmjs.org/{}", name.replacen('/', "%2F", 1));
    let mut response = match ureq::get(&url).call() {
        Ok(r) => r,
        Err(ureq::Error::StatusCode(code)) => return Err(format!("HTTP {code}")),
        Err(e) => return Err(e.to_string()),
    };
    let text = response.body_mut().read_to_string().map_err(|e| e.to_string())?;
    let doc: serde_json::Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    Ok(doc.get("time").and_then(|t| t.as_object()).cloned().unwrap_or_default())
}

fn check_pin(pin: &Pin, root: &Path, now: i64) -> Kind {
    let text = std::fs::read_to_string(root.join(&pin.file)).ok();
    if text.is_none() && pin.starter_only {
        return Kind::Skipped;
    }
    match text {
        Some(t) if t.contains(&pin.marker) => {}
        _ => return Kind::Drift,
    }
    match fetch_time(&pin.package) {
        Ok(time) => match latest_eligible(&time, now) {
            Some(latest) if Version::parse(&latest).ok() > Version::parse(&pin.version).ok() => Kind::Stale(latest),
            _ => Kind::Current,
        },
        Err(e) => Kind::Unchecked(e),
    }
}

fn report(pin: &Pin, kind: &Kind) -> String {
    match kind {
        Kind::Current => format!("current {}: {} {}", pin.id, pin.package, pin.version),
        Kind::Drift => format!("drift {}: {} no longer holds \"{}\"; update pins.json with the file", pin.id, pin.file, pin.marker),
        Kind::Skipped => format!("skipped {}: {} is not in this tree (a file the starter keeps and forks do not take)", pin.id, pin.file),
        Kind::Stale(latest) => format!("stale {}: {} pinned {}, latest {}: {}", pin.id, pin.package, pin.version, latest, pin.recopy),
        Kind::Unchecked(e) => format!("could not check {}: {e}", pin.id),
    }
}

fn exec(cmd: &[&str]) -> i32 {
    Command::new(cmd[0]).args(&cmd[1..]).status().map(|s| s.code().unwrap_or(1)).unwrap_or(1)
}

fn pins_path() -> PathBuf {
    let exe = std::env::current_exe().expect("current_exe");
    exe.ancestors().map(|p| p.join("packages/scripts/src/pins.json")).find(|p| p.is_file()).unwrap_or_else(|| PathBuf::from("packages/scripts/src/pins.json"))
}

fn main() {
    for cmd in [&["bun", "update", "-r", "--latest"][..], &["bun", "install"][..]] {
        let code = exec(cmd);
        if code != 0 {
            println!("{} exited {code}, so the pins were not checked", cmd.join(" "));
            exit(code);
        }
    }
    let pins: Vec<Pin> = serde_json::from_str(&std::fs::read_to_string(pins_path()).expect("pins.json")).expect("pins.json shape");
    let root = std::env::current_dir().expect("cwd");
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis() as i64;
    let kinds: Vec<Kind> = std::thread::scope(|s| {
        let handles: Vec<_> = pins.iter().map(|pin| s.spawn(|| check_pin(pin, &root, now))).collect();
        handles.into_iter().map(|h| h.join().unwrap()).collect()
    });
    for (pin, kind) in pins.iter().zip(&kinds) {
        println!("{}", report(pin, kind));
    }
    let outdated = exec(&["bun", "outdated", "-r"]);
    let any = |f: fn(&Kind) -> bool| kinds.iter().any(f);
    if any(|k| matches!(k, Kind::Stale(_) | Kind::Drift)) {
        exit(1);
    }
    exit(if any(|k| matches!(k, Kind::Unchecked(_))) || outdated != 0 { 2 } else { 0 });
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: i64 = 1_767_225_600_000;

    fn ago(days: f64) -> serde_json::Value {
        let ms = NOW - (days * MIN_AGE_MS as f64) as i64;
        let secs = ms.div_euclid(1000);
        let (days_since, rem) = (secs.div_euclid(86_400), secs.rem_euclid(86_400));
        let z = days_since + 719_468;
        let era = z.div_euclid(146_097);
        let doe = z - era * 146_097;
        let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
        let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        let mp = (5 * doy + 2) / 153;
        let d = doy - (153 * mp + 2) / 5 + 1;
        let m = if mp < 10 { mp + 3 } else { mp - 9 };
        let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
        serde_json::Value::String(format!("{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}.{:03}Z", rem / 3600, rem % 3600 / 60, rem % 60, ms.rem_euclid(1000)))
    }

    fn doc(entries: &[(&str, f64)]) -> serde_json::Map<String, serde_json::Value> {
        entries.iter().map(|(v, d)| (v.to_string(), ago(*d))).collect()
    }

    #[test]
    fn latest_eligible_cases() {
        assert_eq!(latest_eligible(&doc(&[("1.85.0", 90.0), ("1.86.0", 10.0), ("1.87.0", 4.0), ("1.88.0", 0.5)]), NOW).as_deref(), Some("1.87.0"));
        assert_eq!(latest_eligible(&doc(&[("1.85.0", 90.0), ("1.86.0", 0.9)]), NOW).as_deref(), Some("1.85.0"));
        assert_eq!(latest_eligible(&doc(&[("1.85.0", 90.0), ("1.86.0", 1.0)]), NOW).as_deref(), Some("1.86.0"));
        let mut d = doc(&[("1.85.0", 90.0), ("2.0.0-beta.1", 30.0)]);
        d.insert("created".into(), ago(400.0));
        d.insert("modified".into(), ago(1.0));
        assert_eq!(latest_eligible(&d, NOW).as_deref(), Some("1.85.0"));
    }

    #[test]
    fn parse_iso_matches_date_parse() {
        assert_eq!(parse_iso_ms("1970-01-01T00:00:00.000Z"), Some(0));
        assert_eq!(parse_iso_ms("2026-01-01T00:00:00.000Z"), Some(NOW));
        assert_eq!(parse_iso_ms("2024-02-29T12:34:56.789Z"), Some(1_709_210_096_789));
    }
}
