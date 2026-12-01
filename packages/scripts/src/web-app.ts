import { dirname, resolve } from "node:path"

const ROOT = resolve(import.meta.dir, "../../..")

export const webApp = (cwd = process.cwd()): string =>
  dirname(cwd) === resolve(ROOT, "web") ? cwd : resolve(ROOT, "web/next")
