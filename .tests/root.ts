import { join } from "pathe"

export const root = join(import.meta.dir, "..")

export const fromRoot = (...parts: string[]) => join(root, ...parts)
