import { normalize } from "pathe"

export const scan = async function* (pattern: string, cwd: string) {
  for await (const path of new Bun.Glob(pattern).scan({ cwd })) yield normalize(path)
}
