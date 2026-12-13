import { describe, expect, test } from "bun:test"

import { join } from "pathe"

import { listFetcher } from "../../../../packages/api/src/client"

const pkg = join(import.meta.dir, "../../../../packages/api")

type Query = {
  dir?: "asc" | "desc"
  page?: string
  perPage?: string
  q?: string
  role?: string
  sort?: "createdAt" | "email"
}

const fakeGet = (body: unknown, ok = true) => {
  const calls: Query[] = []
  const get = async (args: { query: Query }) => {
    calls.push(args.query)
    return {
      json: async () =>
        body as {
          data: { hasNextPage: boolean; page: number; total: number; users: { id: string }[] }
        },
      ok,
    }
  }
  return { calls, get }
}

const input = {
  filters: {},
  page: 2,
  perPage: 25,
  search: "",
  sorting: [{ id: "email", desc: false }],
}

describe("@packages/api/client imports nothing server-only", () => {
  test("package.json exports ./client and its source has no runtime import", async () => {
    const manifest = await Bun.file(join(pkg, "package.json")).json()
    expect(manifest.exports["./client"]).toEqual({
      default: "./dist/client.mjs",
      types: "./dist/client.d.mts",
    })
    const source = await Bun.file(join(pkg, "src/client.ts")).text()
    expect(new Bun.Transpiler({ loader: "ts" }).scanImports(source)).toEqual([])
  })
})

describe("listFetcher", () => {
  const page = { hasNextPage: true, page: 2, total: 30, users: [{ id: "a" }] }

  test("maps the table's input to the query and the envelope's data to a page", async () => {
    const { calls, get } = fakeGet({ data: page })
    const fetchPage = listFetcher(get, {
      facets: { role: ["admin", "user"] },
      fallback: "createdAt",
      qMax: 5,
      rows: "users",
      sorts: { email: "email" },
    })
    const out = await fetchPage({
      ...input,
      filters: { role: ["admin", "bogus"] },
      search: "abcdefgh",
    })
    expect(calls).toEqual([
      { dir: "asc", page: "2", perPage: "25", q: "abcde", role: "admin", sort: "email" },
    ])
    expect(out).toEqual({ hasNextPage: true, page: 2, rows: [{ id: "a" }], total: 30 })
  })

  test("falls back to the default sort, descending, and leaves empty filters out", async () => {
    const { calls, get } = fakeGet({ data: page })
    const fetchPage = listFetcher(get, {
      facets: { role: ["admin"] },
      fallback: "createdAt",
      qMax: 5,
      rows: "users",
      sorts: {},
    })
    await fetchPage({ ...input, filters: { role: ["bogus"] }, sorting: [] })
    await fetchPage({ ...input, sorting: [{ id: "unknown", desc: true }] })
    // WHY: the URL accepts any sort id, and "constructor" in {} is true, so a lookup through the prototype chain would send Object as the sort and 400 the table
    await fetchPage({ ...input, sorting: [{ id: "constructor", desc: true }] })
    expect(calls).toEqual([
      { dir: "desc", page: "2", perPage: "25", q: undefined, role: undefined, sort: "createdAt" },
      { dir: "desc", page: "2", perPage: "25", q: undefined, role: undefined, sort: "createdAt" },
      { dir: "desc", page: "2", perPage: "25", q: undefined, role: undefined, sort: "createdAt" },
    ])
  })

  test("sends no sort to an endpoint without one", async () => {
    const { calls, get } = fakeGet({ data: page })
    await listFetcher(get, { qMax: 5, rows: "users" })(input)
    expect(calls).toEqual([{ dir: "asc", page: "2", perPage: "25", q: undefined }])
  })

  test("throws the error envelope's message, so the table shows its error state", async () => {
    const { get } = fakeGet({ error: { code: "FORBIDDEN", message: "Forbidden" } }, false)
    await expect(listFetcher(get, { qMax: 5, rows: "users" })(input)).rejects.toThrow("Forbidden")
  })
})
