import { en } from "zod/locales"
import { config } from "zod/mini"

config(en())

// WHY: src/lib/source.ts takes Zod from here, since fumadocs-mdx bundles it with Bun, and Bun 1.4.x breaks on the `export *` of src/lib/zod.ts, so this file can't import that one. Bun 1.5 fixes it: delete this file once vercel.json builds on 1.5.
export { z } from "zod/mini"
