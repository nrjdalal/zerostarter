import { normalize } from "pathe"

export async function* scan(pattern: string, cwd: string) {
  for await (const path of new Bun.Glob(pattern).scan({ cwd })) yield normalize(path)
}
