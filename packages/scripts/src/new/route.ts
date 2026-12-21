import type { Template } from "../new"

export const route: Template = ({ camel, kebab, title }) => ({
  edits: [
    {
      item: `export * from "@/routers/${kebab}"`,
      path: "api/hono/src/routers/index.ts",
      pattern: /^export \* from "@\/routers\/[^"]+"$/gm,
      separator: "\n",
    },
    {
      item: `${camel}Router`,
      path: "api/hono/src/index.ts",
      pattern: /\w+Router(?=[\w\s,]*\} from "@\/routers")/g,
      separator: ", ",
    },
    {
      item: `  .route("/${kebab}", ${camel}Router)`,
      path: "api/hono/src/index.ts",
      pattern: /^ {2}\.route\("\/[^"]*", \w+Router\)$/gm,
      separator: "\n",
    },
  ],
  files: [
    {
      path: `api/hono/src/routers/${kebab}.ts`,
      text: `import { Hono } from "hono"
import { cors } from "hono/cors"
import { z } from "zod"

import { route } from "@/lib/route"

export const ${camel}Router = new Hono().get(
  "/",
  ...route({
    description: "${title}: a fixed message",
    ok: z.object({ message: z.string().meta({ example: "ok" }) }),
    tags: ["${title}"],
  }),
  (c) => c.json({ data: { message: "ok" } }),
)
`,
    },
    {
      path: `.tests/api/hono/src/routers/${kebab}.test.ts`,
      text: `import { expect, test } from "bun:test"

import { join } from "pathe"

const API = join(import.meta.dir, "../../../../../api/hono")

const PROBE = \`
import { routes } from "./src/index"

const res = await routes.request("/api/${kebab}")
console.log(JSON.stringify({ body: await res.json(), status: res.status }))
\`

test("GET /api/${kebab} answers its fixed message", async () => {
  const proc = Bun.spawn([process.execPath, "-e", PROBE], {
    cwd: API,
    env: {
      ...process.env,
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      NODE_ENV: "test",
      SKIP_ENV_VALIDATION: "true",
      VERCEL: "",
    },
    stderr: "pipe",
    stdout: "pipe",
  })
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  expect(err).toBe("")
  expect(code).toBe(0)
  expect(JSON.parse(out.trim().split("\\n").at(-1)!)).toEqual({
    body: { data: { message: "ok" } },
    status: 200,
  })
})
`,
    },
  ],
})
