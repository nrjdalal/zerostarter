import { expect, test } from "bun:test"

import { join } from "pathe"

const API = join(import.meta.dir, "../../../../../api/hono")

const PROBE = `
import { addCodeSamples } from "./src/lib/api-reference"

const spec = {
  paths: {
    "/api/a/b": {
      get: {},
      post: {
        requestBody: {
          content: {
            "application/json": {
              schema: {
                properties: { email: { example: "you@example.com" }, subject: { example: "" } },
                required: ["email"],
              },
            },
          },
        },
      },
      patch: {
        parameters: [
          { in: "query", name: "page", schema: { example: 2 } },
          { in: "query", name: "q", schema: {} },
        ],
      },
      put: { "x-codeSamples": "kept" },
    },
    "/api/team-notes/b": { get: {} },
  },
}
addCodeSamples(spec)
console.log(JSON.stringify(spec.paths))
`

test("addCodeSamples writes a sample from the path, the method and the examples of its query and required body", async () => {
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
  if (code !== 0) throw new Error(err)
  const { "/api/a/b": paths, "/api/team-notes/b": kebab } = JSON.parse(out)
  const source = (operation: { "x-codeSamples": { source: string }[] }) =>
    operation["x-codeSamples"][0]?.source.split("\n\n")[1]
  expect(source(paths.get)).toBe("const { data, error } = await unwrap(apiClient.a.b.$get())")
  expect(source(paths.post)).toBe(
    'const { data, error } = await unwrap(apiClient.a.b.$post({ json: { email: "you@example.com" } }))',
  )
  expect(source(paths.patch)).toBe(
    'const { data, error } = await unwrap(apiClient.a.b.$patch({ query: { page: "2" } }))',
  )
  expect(paths.put["x-codeSamples"]).toBe("kept")
  expect(source(kebab.get)).toBe(
    'const { data, error } = await unwrap(apiClient["team-notes"].b.$get())',
  )
})
