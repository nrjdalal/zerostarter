import { createInterface } from "node:readline/promises"

import { cyan, dim, gray, green, PAD as P, pulseLabel, red, S, yellow } from "@/style"

export { cyan, dim, gray, green, orange, PAD, red, yellow } from "@/style"

export function isInteractive(): boolean {
  return Boolean(process.stdin.isTTY && process.stdout.isTTY)
}

export function hyperlink(url: string, text = url): string {
  return process.stdout.isTTY ? `\x1b]8;;${url}\x07${text}\x1b]8;;\x07` : url
}

// A clickable, cyan URL: OSC 8 wraps the colored text (link outermost) and the URL is the visible text, so terminals that auto-detect bare URLs also linkify it.
export function link(url: string): string {
  return hyperlink(url, cyan(url))
}

// clack support functions: an indented gutter (PAD) capped by ┌ / └. Steps and notes stack tightly (no blank │ between them); only the intro and outro get a │ connector, so the first and last lines are spaced from the rest.
export function intro(title: string): void {
  process.stdout.write(`\n${P}${gray(S.barStart)}  ${title}\n${P}${gray(S.bar)}\n`)
}

export function outro(message: string): void {
  process.stdout.write(`${P}${gray(S.bar)}\n${P}${gray(S.barEnd)}  ${message}\n`)
}

export function cancel(message = "Cancelled"): void {
  process.stdout.write(`${P}${gray(S.barEnd)}  ${red(message)}\n`)
}

const ESC = "\x1b"
function noteVisibleLen(s: string): number {
  return s
    .replace(new RegExp(`${ESC}\\[[0-9;?]*[a-zA-Z]`, "g"), "")
    .replace(new RegExp(`${ESC}\\]8;;.*?\\x07`, "g"), "").length
}

// clack note: a box hanging off the gutter with a titled top border and the message lines inside, sitting tight against the surrounding steps. When `last`, the gutter closes with a rounded corner (╰) instead of the ├ tee that continues it.
export function note(message: string, title = "", last = false): void {
  const lines = `\n${message}\n`.split("\n")
  const titleLen = noteVisibleLen(title)
  const content = lines.reduce((m, ln) => Math.max(m, noteVisibleLen(ln)), titleLen)
  const len = Math.max(content, 54) + 2
  const body = lines
    .map((ln) => `${P}${gray(S.bar)}  ${ln}${" ".repeat(len - noteVisibleLen(ln))}${gray(S.bar)}`)
    .join("\n")
  const bottomLeft = last ? S.cornerBL : S.connectL
  process.stdout.write(
    `${P}${cyan(S.active)}  ${title} ${gray(S.barH.repeat(Math.max(len - titleLen - 1, 1)) + S.cornerTR)}\n${body}\n${P}${gray(bottomLeft + S.barH.repeat(len + 2) + S.cornerBR)}\n`,
  )
}

export function logStep(message: string, detail: string[] = []): void {
  process.stdout.write(`${P}${cyan(S.active)}  ${message}\n`)
  for (const line of detail) process.stdout.write(`${P}${gray(S.bar)}  ${line}\n`)
}

export function logSuccess(message: string): void {
  process.stdout.write(`${P}${green(S.active)}  ${green(message)}\n`)
}

export function logInfo(message: string): void {
  process.stdout.write(`${P}${cyan(S.active)}  ${message}\n`)
}

export function logWarn(message: string, detail: string[] = []): void {
  process.stdout.write(`${P}${yellow(S.warn)}  ${yellow(message)}\n`)
  for (const line of detail) process.stdout.write(`${P}${gray(S.bar)}  ${yellow(line)}\n`)
}

// A spinner whose glyph blinks hollow ◇ → filled ◆ (always cyan, never dimmed; the label stays constant) while `fn` runs, collapsing to a completed step (◆). Used for work with no streamable output (fetch, rebrand). Off a TTY it just prints the completed step.
export async function withSpinner<T>(
  active: string,
  done: string,
  fn: () => T | Promise<T>,
): Promise<T> {
  const out = process.stdout
  let timer: ReturnType<typeof setInterval> | null = null
  if (out.isTTY) {
    let i = 0
    out.write(`${P}${pulseLabel(0, active)}`)
    timer = setInterval(() => {
      i = i + 1
      out.write(`\r\x1b[K${P}${pulseLabel(i, active)}`)
    }, 400)
  }
  try {
    const result = await fn()
    if (timer) clearInterval(timer)
    out.write(
      out.isTTY ? `\r\x1b[K${P}${cyan(S.active)}  ${done}\n` : `${P}${cyan(S.active)}  ${done}\n`,
    )
    return result
  } catch (err) {
    if (timer) clearInterval(timer)
    if (out.isTTY) out.write(`\r\x1b[K`)
    throw err
  }
}

function renderOptions(value: boolean): string {
  const yes = value ? `${green(S.radioOn)} Yes` : dim(`${S.radioOff} Yes`)
  const no = value ? dim(`${S.radioOff} No`) : `${green(S.radioOn)} No`
  return `${P}${gray(S.bar)}  ${yes} ${dim("/")} ${no}`
}

// clack-style confirm: `◆ message` + `● Yes / ○ No`, toggled with arrows or y/n. On submit the prompt clears itself (transient: the following step speaks for the choice, so no `◆ message Yes` echo lingers). Off a TTY it takes the default without prompting, echoing the auto-choice so non-interactive logs record it.
export async function promptConfirm(question: string, def = true): Promise<boolean> {
  const out = process.stdout
  if (!isInteractive()) {
    out.write(`${P}${cyan(S.active)}  ${question} ${dim(def ? "Yes" : "No")}\n`)
    return def
  }
  return new Promise<boolean>((resolve) => {
    let value = def
    const stdin = process.stdin
    // rows the "◆  <question>" line occupies once it wraps at the terminal width (PAD + ◆ + two spaces = 5), so the collapse clears all of them, not just one
    const qRows = Math.max(1, Math.ceil((5 + noteVisibleLen(question)) / (out.columns || 80)))
    out.write(`${P}${cyan(S.submit)}  ${question}\n`)
    out.write(renderOptions(value))
    stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding("utf8")
    function cleanup(): void {
      stdin.setRawMode(false)
      stdin.pause()
      stdin.removeListener("data", onData)
    }
    // clear the options line, then the (possibly wrapped) question line and everything below
    function clearPrompt(): void {
      out.write(`\r\x1b[K\x1b[${qRows}A\r\x1b[0J`)
    }
    function submit(): void {
      cleanup()
      clearPrompt()
      resolve(value)
    }
    function onData(key: string): void {
      if (key === "\x03") {
        cleanup()
        clearPrompt()
        out.write(`${P}${cyan(S.submit)}  ${dim(question)}\n`)
        cancel()
        process.exit(130)
      } else if (key === "\r" || key === "\n") {
        submit()
      } else if (key === "y" || key === "Y") {
        value = true
        submit()
      } else if (key === "n" || key === "N") {
        value = false
        submit()
      } else if (
        key === "\x1b[C" ||
        key === "\x1b[D" ||
        key === "\x1b[A" ||
        key === "\x1b[B" ||
        key === "h" ||
        key === "l"
      ) {
        value = !value
        out.write(`\r\x1b[K${renderOptions(value)}`)
      }
    }
    stdin.on("data", onData)
  })
}

// clack-style multiselect: `◇ question` + a checkbox line per option, moved with arrows (or j/k), toggled with space, submitted with enter. On submit it collapses to a single `◇ question  selected` summary. Off a TTY it takes the pre-checked defaults and echoes them, so non-interactive logs record the choice.
export async function promptMultiselect(
  question: string,
  options: { value: string; label: string; checked: boolean }[],
): Promise<string[]> {
  // Nothing to pick: return before any cursor math (avoids the empty-list divide/`\x1b[0A` edge).
  if (options.length === 0) return []
  const out = process.stdout
  const selected = new Set(options.filter((o) => o.checked).map((o) => o.value))

  function summary(): string {
    return (
      options
        .filter((o) => selected.has(o.value))
        .map((o) => o.label)
        .join(", ") || "none"
    )
  }

  if (!isInteractive()) {
    out.write(`${P}${cyan(S.submit)}  ${question}  ${dim(summary())}\n`)
    return [...selected]
  }

  return new Promise<string[]>((resolve) => {
    const stdin = process.stdin
    let cursor = 0

    function renderOption(index: number): string {
      const o = options[index]
      const box = selected.has(o.value) ? green(S.checkboxOn) : dim(S.checkboxOff)
      const label = index === cursor ? o.label : dim(o.label)
      return `${P}${gray(S.bar)}  ${box} ${label}`
    }

    function draw(initial: boolean): void {
      if (!initial) out.write(`\x1b[${options.length}A`)
      for (let i = 0; i < options.length; i++) out.write(`\r\x1b[K${renderOption(i)}\n`)
    }

    out.write(`${P}${cyan(S.submit)}  ${question}\n`)
    draw(true)
    stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding("utf8")

    function cleanup(): void {
      stdin.setRawMode(false)
      stdin.pause()
      stdin.removeListener("data", onData)
    }

    function onData(key: string): void {
      if (key === "\x03") {
        cleanup()
        out.write(`\x1b[${options.length + 1}A\r\x1b[0J${P}${cyan(S.submit)}  ${dim(question)}\n`)
        cancel()
        process.exit(130)
      } else if (key === "\r" || key === "\n") {
        cleanup()
        out.write(
          `\x1b[${options.length + 1}A\r\x1b[0J${P}${cyan(S.submit)}  ${question}  ${dim(summary())}\n`,
        )
        resolve([...selected])
      } else if (key === "\x1b[A" || key === "k") {
        cursor = (cursor - 1 + options.length) % options.length
        draw(false)
      } else if (key === "\x1b[B" || key === "j") {
        cursor = (cursor + 1) % options.length
        draw(false)
      } else if (key === " ") {
        const value = options[cursor].value
        if (selected.has(value)) selected.delete(value)
        else selected.add(value)
        draw(false)
      }
    }
    stdin.on("data", onData)
  })
}

export async function promptText(question: string, def = ""): Promise<string> {
  process.stdout.write(`${P}${cyan(S.submit)}  ${question}${def ? ` ${dim(`(${def})`)}` : ""}\n`)
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    const answer = (await rl.question(`${P}${gray(S.bar)}  `)).trim()
    return answer || def
  } finally {
    rl.close()
  }
}
