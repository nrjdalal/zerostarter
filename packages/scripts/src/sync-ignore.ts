import { join } from "pathe"

// Writes .dockerignore from .gitignore. Docker matches each pattern from the build context's root, while git matches a pattern with no slash before its end at any depth, so each such folder pattern gains a **/ prefix; a pattern with a slash before its end and a file pattern stay as written. The git-only tail, from its `# git overrides` line on, gives way to the docker-only tail. --check writes nothing and exits 1 when .dockerignore differs. Runs from the repo root (cwd).

const GIT_TAIL = "# git overrides"
// .git stays out of the context: the images build from turbo prune's output, which holds none.
// KEEP ORDER: lines of .dockerignore's tail: its heading first, and !.env.example after the rules it overrides
const DOCKER_TAIL = ["# docker overrides", ".git", "!.env.example"]
// A folder .gitignore writes with no trailing slash, as Vercel's CLI adds it.
const SLASHLESS_FOLDERS = new Set([".vercel"])

const toDocker = (line: string): string => {
  if (!line || line.startsWith("#")) return line
  const bang = line.startsWith("!") ? "!" : ""
  const pattern = line.slice(bang.length)
  const anchored = pattern.slice(0, -1).includes("/")
  const folder = pattern.endsWith("/") || SLASHLESS_FOLDERS.has(pattern)
  return folder && !anchored ? `${bang}**/${pattern}` : line
}

const root = process.cwd()
// A Windows checkout may hold either file with CRLF endings, so lines split on either and the check ignores CR; the output is LF.
const lines = (await Bun.file(join(root, ".gitignore")).text()).split(/\r?\n/)
const tail = lines.indexOf(GIT_TAIL)
if (tail === -1) {
  console.error(
    `.gitignore has no "${GIT_TAIL}" line, which starts the tail .dockerignore replaces`,
  )
  process.exit(1)
}
const want = [...lines.slice(0, tail).map(toDocker), ...DOCKER_TAIL, ""].join("\n")

const path = join(root, ".dockerignore")
const file = Bun.file(path)
const have = (await file.exists()) ? (await file.text()).replaceAll("\r\n", "\n") : undefined

if (process.argv.includes("--check")) {
  if (have !== want) {
    console.error(".dockerignore differs from .gitignore's mirror; run bun run sync:ignore")
    process.exit(1)
  }
} else if (have !== want) await Bun.write(path, want)
