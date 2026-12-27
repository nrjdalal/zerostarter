import { createRequire } from "node:module"

import { join } from "pathe"

export const root = join(import.meta.dir, "..")

export const fromRoot = (...parts: string[]) => join(root, ...parts)

// WHY: a test sits outside the web app, so it finds the app's own packages from there.
export const web = createRequire(fromRoot("web/next/package.json"))
