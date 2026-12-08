// Rust port of packages/scripts/src/data-table-metrics.ts: same font, same shaping inputs, same JSON bytes
use std::collections::HashMap;
use std::fmt::Write as _;
use std::path::PathBuf;

use rustybuzz::{Face, UnicodeBuffer, Variation};

const HEADER_FONT_PX: f64 = 14.0;
const HEADER_FONT_WEIGHT: f32 = 500.0;

fn js_round(px: f64) -> f64 {
    (px * 100.0 + 0.5).floor() / 100.0
}

// JSON.stringify's number form: integers carry no ".0", and -0 prints as 0
fn js_number(n: f64) -> String {
    if n == 0.0 {
        return "0".into();
    }
    if n.fract() == 0.0 && n.abs() < 1e21 {
        return format!("{}", n as i64);
    }
    format!("{}", n)
}

fn js_string(s: &str) -> String {
    let mut out = String::from("\"");
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            '\u{8}' => out.push_str("\\b"),
            '\u{c}' => out.push_str("\\f"),
            c if (c as u32) < 0x20 => {
                let _ = write!(out, "\\u{:04x}", c as u32);
            }
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

// A JS object's own key order: canonical array indexes ascending first, then the rest as inserted
fn js_key_order(keys: &[String]) -> Vec<String> {
    let is_index = |k: &str| {
        !k.is_empty()
            && k.bytes().all(|b| b.is_ascii_digit())
            && (k == "0" || !k.starts_with('0'))
            && k.parse::<u64>().map(|v| v < 4_294_967_295).unwrap_or(false)
    };
    let mut index: Vec<&String> = keys.iter().filter(|k| is_index(k)).collect();
    index.sort_by_key(|k| k.parse::<u64>().unwrap());
    let mut out: Vec<String> = index.into_iter().cloned().collect();
    out.extend(keys.iter().filter(|k| !is_index(k)).cloned());
    out
}

fn object(keys: &[String], values: &HashMap<String, f64>) -> String {
    let ordered = js_key_order(keys);
    let mut out = String::from("{\n");
    for (i, k) in ordered.iter().enumerate() {
        let _ = write!(out, "    {}: {}", js_string(k), js_number(values[k]));
        out.push_str(if i + 1 < ordered.len() { ",\n" } else { "\n" });
    }
    out.push_str("  }");
    out
}

fn main() {
    let root = std::env::args().nth(1).map(PathBuf::from).unwrap_or_else(|| PathBuf::from("."));
    let font_path = root.join("web/next/src/fonts/dm-sans-latin-wght-normal.woff2");
    let out_path = root.join(".generated/data-table-metrics.json");

    let woff2 = std::fs::read(&font_path).expect("read the font");
    let ttf = wuff::decompress_woff2(&woff2).expect("decode the woff2");
    let mut face = Face::from_slice(&ttf, 0).expect("parse the font");
    face.set_variations(&[Variation { tag: rustybuzz::ttf_parser::Tag::from_bytes(b"wght"), value: HEADER_FONT_WEIGHT }]);
    let upem = face.units_per_em() as f64;

    let shaped_px = |text: &str| -> f64 {
        let mut buffer = UnicodeBuffer::new();
        buffer.push_str(text);
        buffer.guess_segment_properties();
        let glyphs = rustybuzz::shape(&face, &[], buffer);
        let advance: i64 = glyphs.glyph_positions().iter().map(|p| p.x_advance as i64).sum();
        advance as f64 / upem * HEADER_FONT_PX
    };

    // Every codepoint the font's cmap maps, ascending
    let mut code_points: Vec<u32> = Vec::new();
    if let Some(cmap) = face.tables().cmap {
        for sub in cmap.subtables {
            if sub.is_unicode() {
                sub.codepoints(|cp| code_points.push(cp));
            }
        }
    }
    code_points.sort_unstable();
    code_points.dedup();

    let mut exact: HashMap<String, f64> = HashMap::new();
    let mut advances: HashMap<String, f64> = HashMap::new();
    let mut advance_keys: Vec<String> = Vec::new();
    for cp in code_points {
        let Some(c) = char::from_u32(cp) else { continue };
        let s = c.to_string();
        let px = shaped_px(&s);
        if !advances.contains_key(&s) {
            advance_keys.push(s.clone());
        }
        exact.insert(s.clone(), px);
        advances.insert(s, js_round(px));
    }
    let sum: f64 = advance_keys.iter().map(|k| advances[k]).sum();
    let average = js_round(sum / advance_keys.len() as f64);

    let ascii: Vec<String> = (32u8..127).map(|b| (b as char).to_string()).collect();
    let mut kerning: HashMap<String, f64> = HashMap::new();
    let mut kerning_keys: Vec<String> = Vec::new();
    for a in &ascii {
        for b in &ascii {
            let pair = format!("{a}{b}");
            let delta = shaped_px(&pair) - exact[a] - exact[b];
            if delta.abs() >= 0.05 {
                if !kerning.contains_key(&pair) {
                    kerning_keys.push(pair.clone());
                }
                kerning.insert(pair, js_round(delta));
            }
        }
    }

    for sample in ["Email Verified", "Joined", "Last Active", "Name", "Role", "Status"] {
        let mut width = 0.0;
        let mut previous: Option<char> = None;
        for c in sample.chars() {
            width += advances.get(&c.to_string()).copied().unwrap_or(average);
            if let Some(p) = previous {
                if let Some(k) = kerning.get(&format!("{p}{c}")) {
                    width += k;
                }
            }
            previous = Some(c);
        }
        let shaped = shaped_px(sample);
        if (width - shaped).abs() > 0.25 {
            panic!("Calculator drift on \"{sample}\": {width} vs shaped {shaped}");
        }
    }

    let comment = format!(
        "Generated by packages/scripts/src/data-table-metrics.ts; do not edit. Advances and kerning-pair deltas in px at {} {}px in the app font.",
        HEADER_FONT_WEIGHT, HEADER_FONT_PX
    );
    let json = format!(
        "{{\n  \"$comment\": {},\n  \"advances\": {},\n  \"average\": {},\n  \"kerning\": {}\n}}\n",
        js_string(&comment),
        object(&advance_keys, &advances),
        js_number(average),
        object(&kerning_keys, &kerning)
    );
    let existing = std::fs::read_to_string(&out_path).unwrap_or_default();
    if existing != json {
        std::fs::create_dir_all(out_path.parent().unwrap()).expect("make .generated");
        std::fs::write(&out_path, &json).expect("write the metrics");
    }
    println!("data-table-metrics: {} advances, {} kerning pairs", advance_keys.len(), kerning_keys.len());
}
