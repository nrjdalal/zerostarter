// Messages and the rules commitlint 21.3.0 with config-conventional fails or warns on for each, the table commit-msg.test.ts holds the hook to; each row's verdict was read from commitlint itself at canary
export type Case = { errors: string[]; message: string; name: string; warnings?: string[] }

const long = (n: number) => "x".repeat(n)

export const CASES: Case[] = [
  { name: "a plain good header", errors: [], message: "feat: add a page" },
  {
    name: "a scope and git's trailing newline",
    errors: [],
    message: "fix(api): keep the session\n",
  },
  { name: "a breaking bang", errors: [], message: "feat(api)!: drop the v1 routes" },
  // body-leading-blank
  {
    name: "body-leading-blank warns only",
    errors: [],
    message: "feat: a\nbody right under",
    warnings: ["body-leading-blank"],
  },
  { name: "body-leading-blank passes", errors: [], message: "feat: a\n\nbody after a blank" },
  // body-max-line-length
  {
    name: "body-max-line-length at 101",
    errors: ["body-max-line-length"],
    message: `feat: a\n\n${long(101)}`,
  },
  { name: "body-max-line-length at 100", errors: [], message: `feat: a\n\n${long(100)}` },
  {
    name: "body-max-line-length skips a URL line",
    errors: [],
    message: `feat: a\n\nsee https://example.com/${long(100)}`,
  },
  // footer-leading-blank
  {
    name: "footer-leading-blank warns only",
    errors: [],
    message: "feat: a\n\nbody\nCloses #12",
    warnings: ["footer-leading-blank"],
  },
  { name: "footer-leading-blank passes", errors: [], message: "feat: a\n\nbody\n\nCloses #12" },
  // footer-max-line-length
  {
    name: "footer-max-line-length at 106",
    errors: ["footer-max-line-length"],
    message: `feat: a\n\nbody\n\nRefs: ${long(100)}`,
  },
  {
    name: "a note's next line is footer",
    errors: ["footer-max-line-length"],
    message: `feat: a\n\nBREAKING CHANGE: gone\n${long(101)}`,
  },
  {
    name: "footer-max-line-length skips a URL line",
    errors: [],
    message: `feat: a\n\nbody\n\nRefs: https://example.com/${long(100)}`,
  },
  {
    name: "footer-max-line-length skips a trailer with an email",
    errors: [],
    message: `feat: a\n\nbody\n\nSigned-off-by: ${long(100)} <a@example.com>`,
  },
  {
    name: "footer-max-line-length counts an email outside angle brackets",
    errors: ["footer-max-line-length"],
    message: `feat: a\n\nbody\n\nRefs: ${long(100)} a@example.com`,
  },
  // header-breaking-change and header-max-length
  {
    name: "header-breaking-change on a header that opens with the note",
    errors: ["header-breaking-change", "subject-empty", "type-empty"],
    message: "BREAKING CHANGE: drop node 18",
  },
  {
    name: "header-breaking-change on the hyphen form",
    errors: ["header-breaking-change", "subject-empty", "type-empty"],
    message: "BREAKING-CHANGE: drop node 18",
  },
  { name: "header-max-length at 101", errors: ["header-max-length"], message: `feat: ${long(95)}` },
  { name: "header-max-length at 100", errors: [], message: `feat: ${long(94)}` },
  // header-trim
  { name: "header-trim on a trailing space", errors: ["header-trim"], message: "feat: a " },
  {
    name: "header-trim on a leading space, which no header pattern reads",
    errors: ["header-trim", "subject-empty", "type-empty"],
    message: " feat: a",
  },
  // subject-case
  { name: "subject-case on sentence case", errors: ["subject-case"], message: "feat: Add a page" },
  { name: "subject-case on upper case", errors: ["subject-case"], message: "feat: ADD A PAGE" },
  { name: "subject-case on start case", errors: ["subject-case"], message: "feat: Add A Page" },
  { name: "subject-case on pascal case", errors: ["subject-case"], message: "feat: AddPage" },
  { name: "subject-case strips a quoted name", errors: [], message: "feat: add `Foo` support" },
  {
    name: "subject-case skips a subject that starts with a digit",
    errors: [],
    message: "feat: 2 new pages",
  },
  { name: "subject-case passes camel case", errors: [], message: "feat: iOS support" },
  {
    name: "subject-case reads past a second space",
    errors: ["subject-case"],
    message: "feat:  Add a page",
  },
  // subject-empty
  {
    name: "subject-empty and type-empty with no type",
    errors: ["subject-empty", "type-empty"],
    message: "add a page",
  },
  {
    name: "subject-empty on a bare type",
    errors: ["subject-empty", "type-empty"],
    message: "feat:",
  },
  // subject-full-stop
  {
    name: "subject-full-stop on a full stop",
    errors: ["subject-full-stop"],
    message: "feat: add a page.",
  },
  { name: "subject-full-stop skips an ellipsis", errors: [], message: "feat: wait for it..." },
  // type-case
  {
    name: "type-case on a capital",
    errors: ["type-case", "type-enum"],
    message: "Feat: add a page",
  },
  {
    name: "type-case on upper case",
    errors: ["type-case", "type-enum"],
    message: "FIX: add a page",
  },
  // type-empty
  { name: "type-empty on an empty type", errors: ["type-empty"], message: ": add a page" },
  // type-enum
  { name: "type-enum on an unknown type", errors: ["type-enum"], message: "feature: add a page" },
  {
    name: "type-enum reads a type in any script",
    errors: ["type-enum"],
    message: "功能: 新增登录",
  },
  { name: "type-enum takes revert", errors: [], message: "revert: undo the page" },
  // what commitlint skips or strips
  { name: "a merge is ignored", errors: [], message: "Merge branch 'canary' into feat/x" },
  {
    name: "a merge with a body is ignored",
    errors: [],
    message: "Merge branch 'canary' into feat/x\n\nbody",
  },
  {
    name: "a merge line below the header is linted, not ignored",
    errors: ["subject-case"],
    message: "feat: Add a page\n\nMerge branch 'x'",
  },
  {
    name: "a revert is ignored",
    errors: [],
    message: 'Revert "feat: add a page"\n\nThis reverts commit abc.',
  },
  { name: "a fixup is ignored", errors: [], message: "fixup! feat: add a page" },
  { name: "a bare version is ignored", errors: [], message: "v1.2.3" },
  { name: "a chore version is ignored", errors: [], message: "chore: 0.1.48" },
  {
    name: "comment lines are dropped",
    errors: [],
    message: "feat: add a page\n\n# Please enter the commit message\n# " + long(120),
  },
  {
    name: "the scissor cuts what follows",
    errors: [],
    message:
      "feat: add a page\n# ------------------------ >8 ------------------------\n" + long(120),
  },
  { name: "an empty message passes", errors: [], message: "" },
  { name: "a message of comments passes", errors: [], message: "# only a comment\n" },
  { name: "a message of spaces passes, as the CLI drops it", errors: [], message: "   \n" },
  { name: "a message of blank lines passes", errors: [], message: "\n\n" },
  { name: "a message of a tab passes", errors: [], message: "\t\n" },
  {
    name: "a version part past the largest safe integer is linted, not ignored",
    errors: ["subject-empty", "type-empty"],
    message: "v9007199254740992.0.0",
  },
  {
    name: "a patch past the largest safe integer is linted, not ignored",
    errors: ["subject-empty", "type-empty"],
    message: "1.2.99999999999999999",
  },
  {
    name: "a leading byte order mark stays in the header",
    errors: ["header-trim", "subject-empty", "type-empty"],
    message: "\uFEFFfeat: a\n",
  },
]
