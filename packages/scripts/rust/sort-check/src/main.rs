// Rust port of packages/scripts/src/sort-check.ts (on canary since #1058): oxc parses each TS, TSX and JSON file where the TS used ts-morph, and ICU collation stands in for localeCompare("en", { numeric, sensitivity: "base" })
use std::cmp::Ordering;
use std::collections::HashSet;
use std::process::{Command, ExitCode, Stdio};
use std::sync::LazyLock;

use icu_collator::options::{CollatorOptions, Strength};
use icu_collator::preferences::CollationNumericOrdering;
use icu_collator::{Collator, CollatorBorrowed, CollatorPreferences};
use oxc_allocator::Allocator;
use oxc_ast::AstKind;
use oxc_ast::ast::{
    ArrayExpressionElement, Expression, FunctionType, ObjectPropertyKind, PropertyKey, Statement, TemplateLiteral,
};
use oxc_ast_visit::Visit;
use oxc_parser::Parser;
use oxc_span::{GetSpan, SourceType, Span};
use serde_json::{Map, Number, Value};

const SKIPPED: [&str; 2] = [".tests/", "packages/db/drizzle/meta/"];
const EXCEPTIONS: &str = "packages/scripts/src/sort-exceptions.json";

static COLLATOR: LazyLock<CollatorBorrowed<'static>> = LazyLock::new(|| {
    let mut prefs = CollatorPreferences::default();
    prefs.numeric_ordering = Some(CollationNumericOrdering::True);
    let mut options = CollatorOptions::default();
    options.strength = Some(Strength::Primary);
    Collator::try_new(prefs, options).unwrap()
});

fn compare(a: &str, b: &str) -> Ordering {
    COLLATOR.compare(a, b)
}

fn sorted(items: &[String]) -> Vec<String> {
    let mut out = items.to_vec();
    out.sort_by(|a, b| compare(a, b));
    out
}

fn is_sorted(items: &[String]) -> bool {
    items.windows(2).all(|w| compare(&w[0], &w[1]) != Ordering::Greater)
}

fn is_js_space(c: char) -> bool {
    matches!(c, '\t' | '\n' | '\u{B}' | '\u{C}' | '\r' | ' ' | '\u{A0}' | '\u{1680}' | '\u{2000}'..='\u{200A}' | '\u{2028}' | '\u{2029}' | '\u{202F}' | '\u{205F}' | '\u{3000}' | '\u{FEFF}')
}

fn is_terminator(c: char) -> bool {
    matches!(c, '\n' | '\r' | '\u{2028}' | '\u{2029}')
}

// /^\s*(?:\/\/|\{\/\*) KEEP ORDER:(?: ((?!\*\/)\S.*?))?(?: \*\/\})?\s*$/: None on no match, Some(reason) on a match
fn marker(line: &str) -> Option<Option<String>> {
    let line = line.trim_start_matches(is_js_space);
    let rest = line.strip_prefix("//").or_else(|| line.strip_prefix("{/*"))?;
    let rest = rest.strip_prefix(" KEEP ORDER:")?;
    let tail_ok = |t: &str| {
        let t = t.strip_prefix(" */}").unwrap_or(t);
        t.chars().all(is_js_space)
    };
    if let Some(reason) = rest.strip_prefix(' ') {
        let first = reason.chars().next();
        if first.is_some_and(|c| !is_js_space(c)) && !reason.starts_with("*/") {
            for (i, c) in reason.char_indices().skip(1).chain([(reason.len(), ' ')]) {
                if tail_ok(&reason[i..]) {
                    return Some(Some(reason[..i].to_string()));
                }
                if i < reason.len() && is_terminator(c) {
                    break;
                }
            }
        }
    }
    tail_ok(rest).then_some(None)
}

fn reasonless(text: &str) -> Vec<usize> {
    text.split('\n').enumerate().filter(|(_, l)| matches!(marker(l), Some(None))).map(|(i, _)| i + 1).collect()
}

// /^\s*(?:\/\/|\{\/\*)\s*keep order:/i
fn any_case(line: &str) -> bool {
    let line = line.trim_start_matches(is_js_space);
    let Some(rest) = line.strip_prefix("//").or_else(|| line.strip_prefix("{/*")) else { return false };
    let rest = rest.trim_start_matches(is_js_space);
    rest.len() >= 11 && rest.is_char_boundary(11) && rest[..11].eq_ignore_ascii_case("keep order:")
}

fn miscased(text: &str) -> Vec<usize> {
    text.split('\n').enumerate().filter(|(_, l)| any_case(l) && marker(l).is_none()).map(|(i, _)| i + 1).collect()
}

fn scanned(path: &str) -> bool {
    let json = path.ends_with(".json") || path.ends_with(".jsonc");
    let code = (path.ends_with(".ts") || path.ends_with(".tsx")) && !path.ends_with(".d.ts");
    (json || code) && !path.ends_with("package.json") && !SKIPPED.iter().any(|d| path.starts_with(d))
}

#[derive(Clone)]
struct Finding {
    anchor: String,
    fixable: bool,
    line: usize,
    path: String,
    want: Vec<String>,
    edits: Vec<(Span, String)>,
}

struct Lines {
    starts: Vec<usize>,
}

impl Lines {
    fn new(source: &str) -> Self {
        Lines { starts: source.match_indices('\n').map(|(i, _)| i).collect() }
    }
    fn at(&self, offset: u32) -> usize {
        self.starts.partition_point(|&p| p < offset as usize) + 1
    }
}

struct Claims<'t> {
    lines: Vec<&'t str>,
    claimed: HashSet<usize>,
}

impl<'t> Claims<'t> {
    fn new(text: &'t str) -> Self {
        Claims { lines: text.split('\n').collect(), claimed: HashSet::new() }
    }
    fn claim(&mut self, starts: &[usize]) -> bool {
        let found = starts.iter().copied().find(|&s| {
            s >= 2 && self.lines.get(s - 2).is_some_and(|l| marker(l).is_some())
        });
        match found {
            Some(line) if self.claimed.insert(line) => true,
            _ => false,
        }
    }
}

fn pointer(parts: &[String]) -> String {
    format!("/{}", parts.iter().map(|p| p.replace('~', "~0").replace('/', "~1")).collect::<Vec<_>>().join("/"))
}

// /\/[*/]/ on the text left once /"(?:[^"\\]|\\.)*"/g cuts every string out
fn has_comment_outside_strings(text: &str) -> bool {
    let chars: Vec<char> = text.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        match chars[i] {
            '"' => {
                let mut j = i + 1;
                let mut closed = None;
                while j < chars.len() {
                    match chars[j] {
                        '\\' if chars.get(j + 1).is_some_and(|c| !is_terminator(*c)) => j += 2,
                        '\\' => break,
                        '"' => {
                            closed = Some(j);
                            break;
                        }
                        _ => j += 1,
                    }
                }
                i = closed.map_or(i + 1, |end| end + 1);
            }
            '/' if matches!(chars.get(i + 1), Some('*' | '/')) => return true,
            _ => i += 1,
        }
    }
    false
}

fn has_comment(text: &str) -> bool {
    text.as_bytes().windows(2).any(|w| w[0] == b'/' && (w[1] == b'*' || w[1] == b'/'))
}

fn parse<'a>(allocator: &'a Allocator, source: &'a str, source_type: SourceType) -> oxc_ast::ast::Program<'a> {
    Parser::new(allocator, source, source_type).parse().program
}

fn json_key(source: &str, key: &PropertyKey) -> String {
    match key {
        PropertyKey::StaticStringLiteral(s) => js_string(s.value),
        k => source[k.span().start as usize..k.span().end as usize].to_string(),
    }
}

struct JsonWalk<'s, 't> {
    source: &'s str,
    lines: &'s Lines,
    claims: Claims<'t>,
    found: Vec<Finding>,
    fixable: bool,
    path: &'s str,
}

impl JsonWalk<'_, '_> {
    fn push(&mut self, line: usize, starts: &[usize], items: Vec<String>, parts: &[String]) {
        if !self.claims.claim(starts) && !is_sorted(&items) {
            let want = sorted(&items);
            self.found.push(Finding { anchor: pointer(parts), fixable: self.fixable, line, path: self.path.to_string(), want, edits: vec![] });
        }
    }

    fn walk(&mut self, e: &Expression, parts: &mut Vec<String>, prop_line: Option<usize>) {
        let line = self.lines.at(e.span().start);
        let starts: Vec<usize> = std::iter::once(line).chain(prop_line).collect();
        match e {
            Expression::ArrayExpression(a) => {
                let strings: Option<Vec<String>> = a
                    .elements
                    .iter()
                    .map(|el| match el {
                        ArrayExpressionElement::StringLiteral(s) => Some(js_string(s.value)),
                        _ => None,
                    })
                    .collect();
                match strings {
                    Some(items) if items.len() > 1 => self.push(line, &starts, items, parts),
                    _ => {
                        self.claims.claim(&starts);
                    }
                }
                for (i, el) in a.elements.iter().enumerate() {
                    if let Some(inner) = el.as_expression() {
                        parts.push(i.to_string());
                        self.walk(inner, parts, None);
                        parts.pop();
                    }
                }
            }
            Expression::ObjectExpression(o) => {
                let props: Vec<_> = o
                    .properties
                    .iter()
                    .filter_map(|p| match p {
                        ObjectPropertyKind::ObjectProperty(p) => Some(p),
                        _ => None,
                    })
                    .collect();
                let keys: Vec<String> = props.iter().map(|p| json_key(self.source, &p.key)).collect();
                self.push(line, &starts, keys.clone(), parts);
                for (p, key) in props.iter().zip(keys) {
                    parts.push(key);
                    let prop_line = self.lines.at(p.span.start);
                    self.walk(&p.value, parts, Some(prop_line));
                    parts.pop();
                }
            }
            _ => {}
        }
    }
}

fn check_json(path: &str, text: &str) -> Vec<Finding> {
    let source = format!("({text}\n)");
    let allocator = Allocator::default();
    let program = parse(&allocator, &source, SourceType::ts());
    let lines = Lines::new(&source);
    let mut walk = JsonWalk { source: &source, lines: &lines, claims: Claims::new(text), found: vec![], fixable: !has_comment_outside_strings(text), path };
    if let Some(Statement::ExpressionStatement(s)) = program.body.first() {
        if let Expression::ParenthesizedExpression(p) = &s.expression {
            walk.walk(&p.expression, &mut vec![], None);
        }
    }
    walk.found
}

fn js_string(s: oxc_str::JSStr) -> String {
    s.as_str().map_or_else(|| String::from_utf16_lossy(&s.encode_utf16().collect::<Vec<u16>>()), String::from)
}

fn is_array_index(key: &str) -> bool {
    key.parse::<u32>().is_ok_and(|n| n != u32::MAX && n.to_string() == key)
}

// A JS object's own key order: array-index keys first, ascending, then the rest as inserted
fn js_order(map: Map<String, Value>) -> Map<String, Value> {
    let (mut index, rest): (Vec<_>, Vec<_>) = map.into_iter().partition(|(k, _)| is_array_index(k));
    index.sort_by_key(|(k, _)| k.parse::<u32>().unwrap());
    index.into_iter().chain(rest).collect()
}

fn js_number(n: f64) -> Value {
    if n.fract() == 0.0 && n.abs() < 9007199254740992.0 {
        Value::Number(Number::from(n as i64))
    } else {
        Number::from_f64(n).map_or(Value::Null, Value::Number)
    }
}

fn to_value(source: &str, e: &Expression) -> Value {
    match e {
        Expression::ObjectExpression(o) => {
            let mut map = Map::new();
            for p in &o.properties {
                if let ObjectPropertyKind::ObjectProperty(p) = p {
                    map.insert(json_key(source, &p.key), to_value(source, &p.value));
                }
            }
            Value::Object(js_order(map))
        }
        Expression::ArrayExpression(a) => Value::Array(
            a.elements.iter().map(|el| el.as_expression().map_or(Value::Null, |e| to_value(source, e))).collect(),
        ),
        Expression::StringLiteral(s) => Value::String(js_string(s.value)),
        Expression::NumericLiteral(n) => js_number(n.value),
        Expression::BooleanLiteral(b) => Value::Bool(b.value),
        Expression::UnaryExpression(u) if u.operator.as_str() == "-" => match to_value(source, &u.argument) {
            Value::Number(n) => js_number(-n.as_f64().unwrap_or(0.0)),
            _ => Value::Null,
        },
        _ => Value::Null,
    }
}

fn fix_json(text: &str, keep: &dyn Fn(&str) -> bool) -> String {
    fn order(value: Value, parts: &mut Vec<String>, keep: &dyn Fn(&str) -> bool) -> Value {
        let kept = keep(&pointer(parts));
        match value {
            Value::Array(items) => {
                let items: Vec<Value> = items
                    .into_iter()
                    .enumerate()
                    .map(|(i, item)| {
                        parts.push(i.to_string());
                        let v = order(item, parts, keep);
                        parts.pop();
                        v
                    })
                    .collect();
                if !kept && items.iter().all(Value::is_string) {
                    let strings: Vec<String> = items.iter().map(|v| v.as_str().unwrap().to_string()).collect();
                    Value::Array(sorted(&strings).into_iter().map(Value::String).collect())
                } else {
                    Value::Array(items)
                }
            }
            Value::Object(map) => {
                let mut keys: Vec<String> = map.keys().cloned().collect();
                if !kept {
                    keys = sorted(&keys);
                }
                let mut map = map;
                let out: Map<String, Value> = keys
                    .into_iter()
                    .map(|k| {
                        let v = map.shift_remove(&k).unwrap();
                        parts.push(k.clone());
                        let v = order(v, parts, keep);
                        parts.pop();
                        (k, v)
                    })
                    .collect();
                Value::Object(js_order(out))
            }
            v => v,
        }
    }
    let source = format!("({text}\n)");
    let allocator = Allocator::default();
    let program = parse(&allocator, &source, SourceType::ts());
    let value = match program.body.first() {
        Some(Statement::ExpressionStatement(s)) => match &s.expression {
            Expression::ParenthesizedExpression(p) => to_value(&source, &p.expression),
            e => to_value(&source, e),
        },
        _ => Value::Null,
    };
    serde_json::to_string_pretty(&order(value, &mut vec![], keep)).unwrap() + "\n"
}

struct Node<'a> {
    kind: AstKind<'a>,
    parent: Option<usize>,
}

#[derive(Default)]
struct Collect<'a> {
    nodes: Vec<Node<'a>>,
    stack: Vec<usize>,
}

impl<'a> Visit<'a> for Collect<'a> {
    fn enter_node(&mut self, kind: AstKind<'a>) {
        let parent = self.stack.last().copied();
        self.nodes.push(Node { kind, parent });
        self.stack.push(self.nodes.len() - 1);
    }
    fn leave_node(&mut self, _kind: AstKind<'a>) {
        self.stack.pop();
    }
}

fn is_wrapper(kind: &AstKind) -> bool {
    matches!(
        kind,
        AstKind::TSAsExpression(_)
            | AstKind::CallExpression(_)
            | AstKind::NewExpression(_)
            | AstKind::TSNonNullExpression(_)
            | AstKind::ParenthesizedExpression(_)
            | AstKind::StaticMemberExpression(_)
            | AstKind::PrivateFieldExpression(_)
            | AstKind::TSSatisfiesExpression(_)
    )
}

fn template_text(source: &str, t: &TemplateLiteral) -> String {
    if t.expressions.is_empty() {
        if let Some(cooked) = t.quasis.first().and_then(|q| q.value.cooked) {
            return js_string(cooked);
        }
    }
    source[t.span.start as usize + 1..t.span.end as usize - 1].to_string()
}

fn check_code(path: &str, text: &str) -> Vec<Finding> {
    let allocator = Allocator::default();
    let source_type = if path.ends_with(".tsx") { SourceType::tsx() } else { SourceType::ts() };
    let program = parse(&allocator, text, source_type);
    let mut collect = Collect::default();
    collect.visit_program(&program);
    let nodes = collect.nodes;
    let lines = Lines::new(text);
    let mut claims = Claims::new(text);
    let span_text = |s: Span| &text[s.start as usize..s.end as usize];
    // ChainExpression has no node in the TypeScript AST, so a parent read steps over it
    let parent_of = |i: usize| {
        let mut p = nodes[i].parent;
        while let Some(at) = p {
            if !matches!(nodes[at].kind, AstKind::ChainExpression(_)) {
                break;
            }
            p = nodes[at].parent;
        }
        p
    };
    let mut found = vec![];
    for i in 0..nodes.len() {
        let kind = nodes[i].kind;
        let claims_only = matches!(kind, AstKind::ObjectExpression(_) | AstKind::ArrayAssignmentTarget(_) | AstKind::ObjectAssignmentTarget(_));
        let AstKind::ArrayExpression(array) = kind else {
            if !claims_only {
                continue;
            }
            let mut starts = vec![lines.at(kind.span().start)];
            let mut owner = parent_of(i);
            while let Some(o) = owner.filter(|&o| is_wrapper(&nodes[o].kind)) {
                owner = parent_of(o);
            }
            if let Some(o) = owner {
                push_owner_line(&nodes, o, &lines, &parent_of, &mut starts);
            }
            claims.claim(&starts);
            continue;
        };
        let mut starts = vec![lines.at(array.span.start)];
        let mut owner = parent_of(i);
        while let Some(o) = owner.filter(|&o| is_wrapper(&nodes[o].kind)) {
            owner = parent_of(o);
        }
        if let Some(o) = owner {
            push_owner_line(&nodes, o, &lines, &parent_of, &mut starts);
        }
        if claims.claim(&starts) {
            continue;
        }
        let elements = &array.elements;
        let items: Option<Vec<String>> = elements
            .iter()
            .map(|el| match el {
                ArrayExpressionElement::StringLiteral(s) => Some(js_string(s.value)),
                ArrayExpressionElement::TemplateLiteral(t) => Some(template_text(text, t)),
                _ => None,
            })
            .collect();
        let Some(items) = items else { continue };
        if elements.len() < 2 {
            continue;
        }
        let argv = parent_of(i).is_some_and(|p| match nodes[p].kind {
            AstKind::CallExpression(call) => {
                call.arguments.iter().any(|a| a.span() == array.span) && !span_text(call.callee.span()).ends_with(".enum")
            }
            _ => false,
        });
        if argv || is_sorted(&items) {
            continue;
        }
        let mut rest = span_text(array.span).to_string();
        for el in elements {
            let t = span_text(el.span());
            if let Some(at) = rest.find(t) {
                rest.replace_range(at..at + t.len(), "");
            }
        }
        let mut keyed: Vec<(String, String)> = elements.iter().zip(&items).map(|(el, k)| (k.clone(), span_text(el.span()).to_string())).collect();
        keyed.sort_by(|a, b| compare(&a.0, &b.0));
        let edits = elements.iter().zip(keyed).map(|(el, (_, t))| (el.span(), t)).collect();
        found.push(Finding {
            anchor: anchor_of(&nodes, i, text, &parent_of),
            fixable: !has_comment(&rest),
            line: lines.at(array.span.start),
            path: path.to_string(),
            want: sorted(&items),
            edits,
        });
    }
    found
}

fn push_owner_line(nodes: &[Node], o: usize, lines: &Lines, parent_of: &dyn Fn(usize) -> Option<usize>, starts: &mut Vec<usize>) {
    match nodes[o].kind {
        AstKind::ObjectProperty(p) if !p.shorthand => starts.push(lines.at(p.span.start)),
        AstKind::VariableDeclarator(_) => {
            let statement = parent_of(o).filter(|&d| {
                !parent_of(d).is_some_and(|g| matches!(nodes[g].kind, AstKind::ForStatement(_) | AstKind::ForInStatement(_) | AstKind::ForOfStatement(_)))
            });
            let line = statement.map_or(0, |d| {
                let start = parent_of(d)
                    .and_then(|g| match nodes[g].kind {
                        AstKind::ExportNamedDeclaration(e) => Some(e.span.start),
                        _ => None,
                    })
                    .unwrap_or(nodes[d].kind.span().start);
                lines.at(start)
            });
            starts.push(line);
        }
        _ => {}
    }
}

fn anchor_of(nodes: &[Node], i: usize, text: &str, parent_of: &dyn Fn(usize) -> Option<usize>) -> String {
    let mut names: Vec<String> = vec![];
    let mut at = parent_of(i);
    while let Some(p) = at {
        match nodes[p].kind {
            AstKind::ObjectProperty(prop) if !prop.shorthand => {
                let name = match &prop.key {
                    PropertyKey::StaticIdentifier(id) => id.name.to_string(),
                    PropertyKey::StaticStringLiteral(_) | PropertyKey::StaticNumericLiteral(_) | PropertyKey::StaticBigIntLiteral(_) => {
                        text[prop.key.span().start as usize..prop.key.span().end as usize].to_string()
                    }
                    key => {
                        let end = text[key.span().end as usize..].find(']').map_or(key.span().end as usize, |j| key.span().end as usize + j + 1);
                        text[prop.span.start as usize..end].to_string()
                    }
                };
                names.insert(0, strip_quotes(&name));
            }
            AstKind::VariableDeclarator(d) => {
                let name = match &d.id {
                    oxc_ast::ast::BindingPattern::BindingIdentifier(id) => id.name.to_string(),
                    pattern => text[pattern.span().start as usize..pattern.span().end as usize].to_string(),
                };
                names.insert(0, name);
                break;
            }
            AstKind::Function(f) if matches!(f.r#type, FunctionType::FunctionDeclaration | FunctionType::TSDeclareFunction) => {
                names.insert(0, f.id.as_ref().map_or("default".to_string(), |id| id.name.to_string()));
                break;
            }
            _ => {}
        }
        at = parent_of(p);
    }
    names.join(".")
}

// name.replace(/^["'](.*)["']$/, "$1")
fn strip_quotes(name: &str) -> String {
    let b = name.as_bytes();
    if b.len() >= 2 && matches!(b[0], b'"' | b'\'') && matches!(b[b.len() - 1], b'"' | b'\'') {
        let inner = &name[1..name.len() - 1];
        if !inner.contains(is_terminator) {
            return inner.to_string();
        }
    }
    name.to_string()
}

fn fix_code(path: &str, text: &str, keep: &dyn Fn(&str) -> bool) -> String {
    let mut edits: Vec<(Span, String)> = check_code(path, text)
        .into_iter()
        .filter(|f| !keep(&f.anchor) && f.fixable)
        .flat_map(|f| f.edits)
        .collect();
    edits.sort_by_key(|(s, _)| std::cmp::Reverse(s.start));
    let mut out = text.to_string();
    for (span, t) in edits {
        out.replace_range(span.start as usize..span.end as usize, &t);
    }
    out
}

struct Exception {
    anchor: String,
    path: String,
    reason: Option<String>,
}

fn main() -> ExitCode {
    let root = std::env::current_dir().unwrap();
    let fix = std::env::args().skip(1).any(|a| a == "--fix");
    let exceptions: Vec<Exception> = match std::fs::read_to_string(root.join(EXCEPTIONS)).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()) {
        Some(Value::Array(items)) => items
            .iter()
            .map(|e| Exception {
                anchor: e["anchor"].as_str().unwrap_or_default().to_string(),
                path: e["path"].as_str().unwrap_or_default().to_string(),
                reason: e["reason"].as_str().map(String::from),
            })
            .collect(),
        _ => {
            eprintln!("sort-check: cannot read {EXCEPTIONS}");
            return ExitCode::from(1);
        }
    };
    let kept = |path: &str, anchor: &str| exceptions.iter().any(|e| e.path == path && e.anchor == anchor);
    let listed = Command::new("git").arg("-C").arg(&root).arg("ls-files").stderr(Stdio::inherit()).output();
    let Ok(listed) = listed.and_then(|o| if o.status.success() { Ok(o) } else { Err(std::io::Error::other("git ls-files failed")) }) else {
        eprintln!("sort-check: git ls-files failed");
        return ExitCode::from(1);
    };
    let files: Vec<String> = String::from_utf8_lossy(&listed.stdout).split('\n').filter(|f| scanned(f)).map(String::from).collect();
    let mut all: Vec<Finding> = vec![];
    let mut unexplained: Vec<String> = vec![];
    let mut written: Vec<String> = vec![];
    for path in &files {
        let full = root.join(path);
        if !full.is_file() {
            continue;
        }
        let text = String::from_utf8_lossy(&std::fs::read(&full).unwrap_or_default()).into_owned();
        let json = path.ends_with(".json") || path.ends_with(".jsonc");
        let found = if json { check_json(path, &text) } else { check_code(path, &text) };
        for line in reasonless(&text) {
            unexplained.push(format!("{path}:{line}: KEEP ORDER: needs a reason"));
        }
        for line in miscased(&text) {
            unexplained.push(format!("{path}:{line}: write the marker as KEEP ORDER:"));
        }
        if fix && found.iter().any(|f| f.fixable && !kept(path, &f.anchor)) {
            let keep = |anchor: &str| kept(path, anchor);
            let out = if json { fix_json(&text, &keep) } else { fix_code(path, &text, &keep) };
            if std::fs::write(&full, out).is_err() {
                eprintln!("sort-check: cannot write {path}");
                return ExitCode::from(1);
            }
            written.push(path.clone());
        }
        all.extend(found);
    }
    if !written.is_empty() {
        let ok = Command::new("bun").arg("fmt").args(&written).current_dir(&root).stdout(Stdio::null()).stderr(Stdio::null()).status().is_ok_and(|s| s.success());
        if !ok {
            eprintln!("sort-check: bun fmt failed");
            return ExitCode::from(1);
        }
    }
    let fork = !root.join(".gitpickignore").is_file();
    let stale: Vec<&Exception> = exceptions
        .iter()
        .filter(|e| (!fork || files.contains(&e.path)) && !all.iter().any(|f| f.path == e.path && f.anchor == e.anchor))
        .collect();
    let unordered = !is_sorted(&exceptions.iter().map(|e| format!("{} {}", e.path, e.anchor)).collect::<Vec<_>>());
    let blank: Vec<&Exception> = exceptions.iter().filter(|e| e.reason.as_deref().is_none_or(|r| r.trim_matches(is_js_space).is_empty())).collect();
    let left: Vec<&Finding> = all.iter().filter(|f| !kept(&f.path, &f.anchor) && !(fix && f.fixable)).collect();
    for f in &left {
        let line = if f.line > 0 { format!(":{}", f.line) } else { String::new() };
        eprintln!("{}{line} {}: want {}{}", f.path, f.anchor, f.want.join(", "), if f.fixable { "" } else { " (sort by hand)" });
    }
    for e in &stale {
        eprintln!("{EXCEPTIONS}: {} {} is in order or gone; drop it", e.path, e.anchor);
    }
    for e in &blank {
        eprintln!("{EXCEPTIONS}: {} {} needs a reason", e.path, e.anchor);
    }
    for p in &unexplained {
        eprintln!("{p}");
    }
    if unordered {
        eprintln!("{EXCEPTIONS}: keep the entries A to Z by path, then anchor");
    }
    if !left.is_empty() || !stale.is_empty() || !blank.is_empty() || !unexplained.is_empty() || unordered {
        eprintln!(
            "sort-check: {} lists out of A to Z order. Run bun packages/scripts/src/sort-check.ts --fix, or put a \"// KEEP ORDER: <reason>\" line above a list whose order means something",
            left.len()
        );
        return ExitCode::from(1);
    }
    ExitCode::SUCCESS
}
