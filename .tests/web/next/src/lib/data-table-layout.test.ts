import { describe, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { join } from "pathe"

import type { DataTablePageInput } from "../../../../../web/next/src/components/data-table"
import {
  applyColumnManager,
  autoWidthUnits,
  createListFetcher,
  growingColumnIds,
  measureLabelPx,
} from "../../../../../web/next/src/lib/data-table-layout"
import type { ColumnConfig } from "../../../../../web/next/src/lib/data-table-layout"

const web = createRequire(join(import.meta.dir, "../../../../../web/next/package.json"))
const { MAX_EMAIL_LENGTH } = await import(web.resolve("@packages/config/limits"))

describe("measureLabelPx", () => {
  test("sums the per-character advances of the generated metrics", () => {
    // The generator asserts these against real font shaping, so a drift here means the consumer drifted, not the data.
    expect(measureLabelPx("Name")).toBeCloseTo(38.44, 1)
    expect(measureLabelPx("Joined")).toBeCloseTo(44.31, 1)
  })

  test("applies kerning, so a pair is not the sum of its parts", () => {
    const pair = measureLabelPx("Ta")
    expect(pair).not.toBeCloseTo(measureLabelPx("T") + measureLabelPx("a"), 2)
  })

  test("falls back to the average advance for a character the font does not map", () => {
    expect(measureLabelPx("\u{10FFFF}")).toBeGreaterThan(0)
  })

  test("an empty label measures zero", () => {
    expect(measureLabelPx("")).toBe(0)
  })
})

describe("autoWidthUnits", () => {
  test("snaps up to the 3-unit grid", () => {
    for (const extra of [0, 7, 10, 36]) {
      expect(autoWidthUnits("Name", extra) % 3).toBe(0)
    }
  })

  test("reproduces the widths the console users table renders", () => {
    expect(autoWidthUnits("Name", 36)).toBe(48)
    expect(autoWidthUnits("Email", 48)).toBe(57)
    expect(autoWidthUnits("Role", 10)).toBe(18)
    expect(autoWidthUnits("Status", 10)).toBe(21)
    expect(autoWidthUnits("Joined", 18)).toBe(30)
  })

  test("a wider label never yields a narrower column", () => {
    expect(autoWidthUnits("Organization name", 10)).toBeGreaterThan(autoWidthUnits("Name", 10))
  })
})

const columns = (ids: string[]) => ids.map((id) => ({ id, header: id }))

describe("applyColumnManager", () => {
  const config: Record<string, ColumnConfig> = {
    name: { extra: 36 },
    email: { extra: 48, flex: true },
    role: { align: "center" },
    select: { width: 12 },
  }
  const applied = applyColumnManager(columns(["select", "name", "email", "role"]), config)
  const byId = (id: string) => applied.find((column) => column.id === id)

  test("an explicit width is exact and marked fixed", () => {
    expect(byId("select")).toMatchObject({ meta: { auto: false }, size: 12 })
  })

  test("a widthless column sizes from its label and is marked auto", () => {
    expect(byId("name")).toMatchObject({ meta: { auto: true }, size: autoWidthUnits("name", 36) })
  })

  test("flex capability reaches back to every column before the flex one", () => {
    expect(byId("select")!.meta!.flex).toBe(true)
    expect(byId("name")!.meta!.flex).toBe(true)
    expect(byId("email")!.meta!.flex).toBe(true)
    expect(byId("role")!.meta!.flex).toBe(false)
  })

  test("align defaults to left and wrap to false", () => {
    expect(byId("name")!.meta).toMatchObject({ align: "left", wrap: false })
    expect(byId("role")!.meta!.align).toBe("center")
  })

  test("a column with no config entry takes the defaults, never tanstack's pixel-minded size", () => {
    const [actions] = applyColumnManager(columns(["actions"]), {})
    expect(actions.size).toBe(autoWidthUnits("actions", 10))
    expect(actions.size).not.toBe(150)
  })

  test("meta.label is preferred over the id when measuring", () => {
    const [column] = applyColumnManager(
      [{ id: "createdAt", header: "Joined", meta: { label: "Joined" } }],
      { createdAt: { extra: 18 } },
    )
    expect(column.size).toBe(autoWidthUnits("Joined", 18))
  })
})

describe("growingColumnIds", () => {
  const cols = (spec: [string, { auto?: boolean; flex?: boolean }][]) =>
    spec.map(([id, meta]) => ({ ...meta, id }))

  test("only the last flex-capable column grows", () => {
    const growing = growingColumnIds(
      cols([
        ["select", { flex: true }],
        ["name", { flex: true }],
        ["email", { flex: true }],
        ["role", {}],
      ]),
    )
    expect([...growing]).toEqual(["email"])
  })

  test("hiding the growing column hands growth backward", () => {
    const growing = growingColumnIds(
      cols([
        ["select", { flex: true }],
        ["name", { flex: true }],
        ["role", {}],
      ]),
    )
    expect([...growing]).toEqual(["name"])
  })

  test("a table with no flex column spreads its widthless columns instead", () => {
    const growing = growingColumnIds(
      cols([
        ["select", { auto: false }],
        ["name", { auto: true }],
        ["email", { auto: true }],
      ]),
    )
    expect([...growing]).toEqual(["name", "email"])
  })

  test("nothing grows when no column is flex-capable or auto", () => {
    expect(
      growingColumnIds(
        cols([
          ["select", {}],
          ["actions", {}],
        ]),
      ).size,
    ).toBe(0)
  })
})

describe("createListFetcher", () => {
  const FIELDS = { rule: "value", status: "banned", createdAt: "createdAt" } as const
  const PAGE = { hasNextPage: true, page: 2, rules: [{ id: "r1" }], total: 41 }
  const input = (overrides: Partial<DataTablePageInput> = {}): DataTablePageInput => ({
    filters: {},
    page: 2,
    perPage: 20,
    search: "",
    sorting: [],
    ...overrides,
  })
  const fetcher = (sortFields?: typeof FIELDS) => {
    const calls: { input: DataTablePageInput; query: Record<string, unknown> }[] = []
    const fetchPage = createListFetcher({
      defaultSort: { id: "createdAt", desc: true },
      load: async (query, sent) => {
        calls.push({ input: sent, query })
        return { data: PAGE, error: null }
      },
      rows: (data) => data.rules,
      sortFields,
    })
    return { calls, fetchPage }
  }

  test("maps the sort, dir, page, perPage and a capped q into the route's query, and the page out", async () => {
    const { calls, fetchPage } = fetcher(FIELDS)
    const sent = input({
      search: "a".repeat(MAX_EMAIL_LENGTH + 10),
      sorting: [{ id: "rule", desc: false }],
    })
    expect(await fetchPage(sent)).toEqual({
      hasNextPage: true,
      page: 2,
      rows: [{ id: "r1" }],
      total: 41,
    })
    expect(calls).toEqual([
      {
        input: sent,
        query: {
          dir: "asc",
          page: "2",
          perPage: "20",
          q: "a".repeat(MAX_EMAIL_LENGTH),
          sort: "value",
        },
      },
    ])
  })

  test("sends the default sort, and no q, when the table has neither", async () => {
    const { calls, fetchPage } = fetcher(FIELDS)
    await fetchPage(input())
    expect(calls[0].query).toEqual({
      dir: "desc",
      page: "2",
      perPage: "20",
      q: undefined,
      sort: "createdAt",
    })
  })

  test("falls back to the default sort's field for an id the endpoint does not accept", async () => {
    const { calls, fetchPage } = fetcher(FIELDS)
    // WHY: `"constructor" in FIELDS` is true, so `in` would send Object itself as the sort and park the table on the API's 400.
    for (const id of ["nonsense", "", "constructor", "toString", "__proto__", "hasOwnProperty"]) {
      await fetchPage(input({ sorting: [{ id, desc: true }] }))
    }
    expect(calls.map(({ query }) => query.sort)).toEqual(Array(6).fill("createdAt"))
  })

  test("sends no sort for a table without sort fields", async () => {
    const { calls, fetchPage } = fetcher()
    await fetchPage(input({ sorting: [{ id: "createdAt", desc: false }] }))
    expect(calls[0].query).toEqual({
      dir: "asc",
      page: "2",
      perPage: "20",
      q: undefined,
      sort: undefined,
    })
  })

  test("throws the route's error message", async () => {
    const fetchPage = createListFetcher({
      defaultSort: { id: "createdAt", desc: true },
      load: async () => ({ data: null, error: { code: "FORBIDDEN", message: "Forbidden" } }),
      rows: (data: typeof PAGE) => data.rules,
    })
    await expect(fetchPage(input())).rejects.toThrow("Forbidden")
  })
})
