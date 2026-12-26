import { getTableColumns, getTableName, is } from "drizzle-orm"
import { PgTable } from "drizzle-orm/pg-core"
import { join } from "pathe"

import type { Template } from "../new"

const SECRETS = new Set([
  "accessToken",
  "hash",
  "idToken",
  "key",
  "password",
  "refreshToken",
  "secret",
  "token",
])

const TEXT = { meta: '.meta({ example: "text" })', schema: "z.string()" }
const KINDS = new Map([
  ["PgBoolean", { meta: ".meta({ example: true })", schema: "z.boolean()" }],
  ["PgInteger", { meta: ".meta({ example: 1 })", schema: "z.number()" }],
  ["PgText", TEXT],
  ["PgTimestamp", { meta: "", schema: 'isoTimestamp("2026-01-21T13:06:25.712Z")' }],
  ["PgVarchar", TEXT],
])

// WHY: the generated end-to-end test inserts a row, and Postgres reads each literal here as a value of every type on its line.
const SEEDS = [
  { type: /^PgArray$/, value: "'{}'" },
  { type: /^Pg(Date|Time)/, value: "'now'" },
  { type: /^PgUUID$/, value: "gen_random_uuid()" },
  {
    type: /^Pg(Big|Boolean|Char|Double|Integer|Interval|Json|Numeric|Real|Serial|Small|Text|Varchar)/,
    value: "'0'",
  },
]

export const dataTable: Template = async ({ camel, kebab, root, title }) => {
  const { [camel]: table } = await import(join(root, "packages/db/src/schema/index.ts"))
  if (!is(table, PgTable)) throw new Error(`packages/db/src/schema exports no table ${camel}`)

  const all = Object.entries(getTableColumns(table)).map(([key, column]) => ({
    column,
    key,
    kind: KINDS.get(column.columnType),
  }))
  const shown = all.flatMap(({ column, key, kind }) =>
    kind && !SECRETS.has(key) ? [{ column, key, kind }] : [],
  )
  const text = shown.filter(({ kind }) => kind === TEXT)
  if (!text.some(({ key }) => key === "id")) {
    throw new Error(`${camel} has no text id column, which its remove route needs`)
  }
  console.log(`shown: ${shown.map(({ key }) => key).join(", ")}`)
  for (const { column, key, kind } of all) {
    if (SECRETS.has(key)) console.log(`skipped ${key}: a secret by its name`)
    else if (!kind) console.log(`skipped ${key}: no mapping for ${column.columnType}`)
  }

  const required = all
    .filter(
      ({ column, key }) =>
        key !== "id" &&
        column.notNull &&
        column.default === undefined &&
        !column.generated &&
        !column.generatedIdentity,
    )
    .map(({ column, key }) => ({
      column,
      key,
      seed: column.enumValues?.length
        ? `'${column.enumValues[0]}'`
        : SEEDS.find(({ type }) => type.test(column.columnType))?.value,
    }))
  for (const { column, key, seed } of required) {
    if (!seed) {
      console.log(`${key} needs a value in the end-to-end test: no seed for ${column.columnType}`)
    }
  }
  const seeded = required.filter(({ seed }) => seed)

  const pascal = camel.charAt(0).toUpperCase() + camel.slice(1)
  const words = kebab.replaceAll("-", " ")
  const client = `apiClient.v1.admin${kebab.includes("-") ? `["${kebab}"]` : `.${kebab}`}`
  const sort = shown.some(({ key }) => key === "createdAt") ? "createdAt" : "id"
  const columns = shown.map(({ column, key, kind }) => {
    const spaced = key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)
    const label = spaced.charAt(0).toUpperCase() + spaced.slice(1)
    const time = `relativeTime(row.${key}, new Date())`
    const value =
      column.columnType === "PgBoolean"
        ? `(${column.notNull ? "" : `row.${key} === null ? "-" : `}row.${key} ? "Yes" : "No")`
        : column.columnType !== "PgTimestamp"
          ? undefined
          : column.notNull
            ? time
            : `(row.${key} ? ${time} : "-")`
    return {
      cell: `  textColumn("${key}", "${label}"${value ? `, { value: (row) => ${value} }` : ""}),`,
      field: `  ${key}: ${kind.schema}${column.notNull ? "" : ".nullable()"}${kind.meta},`,
      key,
    }
  })

  return {
    edits: [
      {
        item: `export * from "@/routers/admin-${kebab}"`,
        path: "api/hono/src/routers/index.ts",
        pattern: /^export \* from "@\/routers\/[^"]+"$/gm,
        separator: "\n",
      },
      {
        item: `import { admin${pascal}Router } from "@/routers/admin-${kebab}"`,
        path: "api/hono/src/routers/v1.ts",
        pattern: /^import \{ \w+Router \} from "@\/routers\/[^"]+"$/gm,
        separator: "\n",
      },
      {
        item: `  .route("/admin/${kebab}", admin${pascal}Router)`,
        path: "api/hono/src/routers/v1.ts",
        pattern: /^ {2}\.route\("\/admin[^"]*", \w+Router\)$/gm,
        separator: "\n",
      },
      {
        item: `  "${kebab}.remove",`,
        path: "packages/config/src/console.ts",
        pattern: /^ {2}"[^".]+\.[^".]+",$/gm,
        separator: "\n",
      },
      {
        item: `export const ${camel}RemoveSummary = (id: string) => \`Removed ${words} \${id}\``,
        path: "packages/db/src/console.ts",
        pattern: /^export const \w+Summary = .* => `.*`$/gm,
        separator: "\n\n",
      },
      {
        item: `  "${kebab}.remove": "Removed ${words}",`,
        path: "web/next/src/lib/activity.ts",
        pattern: /^ {2}"[^".]+\.[^".]+": "[^"]+",$/gm,
        separator: "\n",
      },
      {
        item: `  {
    title: "${title}",
    nav: { group: "${title}", icon: RiTableLine },
    path: "/console/${kebab}",
    role: "admin",
  },
`,
        path: "web/next/src/lib/routes.ts",
        pattern: /^(?= {2}\{ title: "Console")/gm,
        separator: "",
      },
      {
        item: "RiTableLine",
        path: "web/next/src/lib/routes.ts",
        pattern: /Ri\w+(?=[\w\s,]*\} from "@remixicon\/react")/g,
        separator: ", ",
        shared: true,
      },
    ],
    files: [
      {
        path: `api/hono/src/routers/admin-${kebab}.ts`,
        text: `import type { Session } from "@packages/auth"
import { ${camel}, ${camel}RemoveSummary, db, recordActivity } from "@packages/db"
import { asc, inArray, sql } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"

import { batchInput, batchResponseSchema, refused, uniqueIds } from "@/lib/batch"
import type { BatchOutcome } from "@/lib/batch"
import { listQueryShape, paging, pagingFields } from "@/lib/paging"
import { route } from "@/lib/route"
${shown.some(({ column }) => column.columnType === "PgTimestamp") ? 'import { isoTimestamp } from "@/lib/schema"\n' : ""}import { search } from "@/lib/sql"
import { consoleAdminMiddleware } from "@/middlewares"

const rowSchema = z.object({
${columns.map(({ field }) => field).join("\n")}
})

const columns = {
${columns.map(({ key }) => `  ${key}: ${camel}.${key},`).join("\n")}
}

export const admin${pascal}Router = new Hono<{
  Variables: Session
}>()
  // WHY: the guard on /admin covers this path too, and this one holds if the mount ever moves.
  .use("/*", consoleAdminMiddleware)
  .get(
    "/",
    ...route({
      description: "List the rows of the ${words} table (admin only)",
      errors: ["auth", "forbidden"],
      ok: z.object({ rows: z.array(rowSchema), ...pagingFields }),
      query: z.object({
        ...listQueryShape,
        sort: rowSchema.keyof().default("${sort}").meta({ example: "${sort}" }),
      }),
      sample: \`const { data, error } = await unwrap(
  ${client}.$get({ query: { page: "1", perPage: "25" } }),
)\`,
      tags: ["Admin"],
    }),
    async (c) => {
      const { dir, page, perPage, q, sort } = c.req.valid("query")
      const where = search(q, ${text.map(({ key }) => `${camel}.${key}`).join(", ")})

      const [rows, total] = await Promise.all([
        db
          .select(columns)
          .from(${camel})
          .where(where)
          .orderBy(
            sql\`\${columns[sort]} \${sql.raw(dir === "asc" ? "asc" : "desc")} nulls last\`,
            asc(${camel}.id),
          )
          .limit(perPage)
          .offset((page - 1) * perPage),
        db.$count(${camel}, where),
      ])
      return c.json({ data: { rows, ...paging({ page, perPage, total }) } })
    },
  )
  .delete(
    "/",
    ...route({
      description:
        "Remove a set of rows from the ${words} table in one transaction. A row that is already gone comes back as its own not-found outcome rather than failing the request.",
      errors: ["auth", "forbidden"],
      json: batchInput({}),
      ok: batchResponseSchema.shape.data,
      sample: \`const { data, error } = await unwrap(${client}.$delete({ json: { ids } }))\`,
      tags: ["Admin"],
    }),
    async (c) => {
      const actor = c.get("user")
      const targets = uniqueIds(c.req.valid("json").ids)

      const results = await db.transaction(async (tx) => {
        const removed = await tx
          .delete(${camel})
          .where(inArray(${camel}.id, targets))
          .returning({ id: ${camel}.id })
        const ids = new Set(removed.map((row) => row.id))
        await recordActivity(
          tx,
          removed.map((row) => ({
            action: "${kebab}.remove" as const,
            actor,
            summary: ${camel}RemoveSummary(row.id),
          })),
        )
        return targets.map((id): BatchOutcome =>
          ids.has(id) ? { id, ok: true } : refused(id, "NOT_FOUND", "This ${title.toLowerCase()} was already removed."),
        )
      })
      return c.json({ data: { results } })
    },
  )
`,
      },
      {
        path: `web/next/src/app/(console)/console/${kebab}/page.tsx`,
        text: `import { ACCESS_ROLE } from "@packages/auth/access"

import { ${pascal}DataTable } from "@/app/(console)/console/${kebab}/components/data-table"
import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"
import { assertConsoleAccess, consoleMetadata } from "@/lib/auth/console"

// WHY: allowed to block, since the page awaits the session gate, and an authed area holds the current page until the next is ready rather than paint a fallback (design skill, Loading).
export const instant = false

export const generateMetadata = consoleMetadata(
  {
    title: "${title}",
    alternates: { canonical: "/console/${kebab}" },
  },
  ACCESS_ROLE,
)

const Page = async () => {
  await assertConsoleAccess(ACCESS_ROLE)
  return (
    <PageShell className="flex h-svh flex-col">
      <PageHeader
        title="${title}"
        description="The rows of the ${words} table. Each removal is recorded in Activity."
      />
      <${pascal}DataTable />
    </PageShell>
  )
}

export default Page
`,
      },
      {
        path: `web/next/src/app/(console)/console/${kebab}/components/data-columns.tsx`,
        text: `"use client"
"use no memo"

import type { ColumnDef } from "@tanstack/react-table"
import type { InferResponseType } from "hono/client"

import { DataTableRowActions, selectColumn, textColumn } from "@/components/data-table"
import type { ColumnConfig } from "@/components/data-table"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import type { apiClient } from "@/lib/api/client"
import type { Features } from "@/lib/data-table-features"
${columns.some(({ cell }) => cell.includes("relativeTime(")) ? 'import { relativeTime } from "@/lib/time"\n' : ""}
export type ${pascal}Row = InferResponseType<
  (typeof apiClient.v1.admin)["${kebab}"]["$get"]
>["data"]["rows"][number]

export const ${camel}ColumnConfig: Record<string, ColumnConfig> = {
  id: { extra: 36 },
  actions: { align: "center", width: 12 },
  select: { width: 12 },
}

export const ${camel}Columns = (
  onRemove: (row: ${pascal}Row) => void,
): ColumnDef<Features, ${pascal}Row, unknown>[] => [
  selectColumn((row: ${pascal}Row) => row.id),
${columns.map(({ cell }) => cell).join("\n")}
  {
    id: "actions",
    cell: ({ row }) => (
      <DataTableRowActions>
        <DropdownMenuItem variant="destructive" onClick={() => onRemove(row.original)}>
          Remove
        </DropdownMenuItem>
      </DataTableRowActions>
    ),
    enableHiding: false,
    enableSorting: false,
  },
]
`,
      },
      {
        path: `web/next/src/app/(console)/console/${kebab}/components/data-table.tsx`,
        text: `"use client"
"use no memo"

import { MAX_EMAIL_LENGTH } from "@packages/config/limits"
import type { InferRequestType } from "hono/client"
import { useMemo } from "react"

import {
  ${camel}ColumnConfig,
  ${camel}Columns,
} from "@/app/(console)/console/${kebab}/components/data-columns"
import type { ${pascal}Row } from "@/app/(console)/console/${kebab}/components/data-columns"
import { ConfirmDialog } from "@/components/common/confirm-dialog"
import { DataTable, DataTableToolbar, useDataTable } from "@/components/data-table"
import { Button } from "@/components/ui/button"
import { useBulkAction } from "@/lib/api/bulk"
import { apiClient, unwrap } from "@/lib/api/client"
import { createListFetcher } from "@/lib/data-table-layout"

const DEFAULT_SORT = { id: "${sort}", desc: true }
const DEFAULT_SORTING = [DEFAULT_SORT]

const SORT_FIELDS = {
${columns.map(({ key }) => `  ${key}: "${key}",`).join("\n")}
} as const satisfies Record<
  string,
  NonNullable<InferRequestType<(typeof apiClient.v1.admin)["${kebab}"]["$get"]>["query"]["sort"]>
>

const fetchRows = createListFetcher({
  defaultSort: DEFAULT_SORT,
  load: (query) => unwrap(${client}.$get({ query })),
  rows: (data) => data.rows,
  sortFields: SORT_FIELDS,
})

export const ${pascal}DataTable = () => {
  const columns = useMemo(
    () => ${camel}Columns((row) => remove.ask([row], { arg: undefined, fromSelection: false })),
    [],
  )
  const { refresh, selected, table, tableProps } = useDataTable({
    columnConfig: ${camel}ColumnConfig,
    columns,
    defaultSorting: DEFAULT_SORTING,
    enableRowSelection: true,
    fetchPage: fetchRows,
    getRowId: (row) => row.id,
    queryKey: "console-${kebab}",
  })

  const remove = useBulkAction<${pascal}Row>({
    message: (rows) => ({ singular: \`Removed \${rows[0].id}\`, verb: "removed" }),
    onDone: refresh,
    run: (ids) => unwrap(${client}.$delete({ json: { ids } })),
    table,
  })

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <DataTableToolbar
        table={table}
        searchMaxLength={MAX_EMAIL_LENGTH}
        searchPlaceholder="Search ${words}..."
      />
      <DataTable
        {...tableProps}
        aria-label="${title}"
        selectionActions={
          <Button
            variant="destructive"
            onClick={() => remove.ask(selected, { arg: undefined, fromSelection: true })}
          >
            Remove
          </Button>
        }
        empty={{ title: "Nothing yet", description: "Rows of the ${words} table land here." }}
      />
      <ConfirmDialog
        action="Remove"
        variant="destructive"
        {...remove.dialog}
        title={
          remove.pending && remove.pending.rows.length === 1
            ? \`Remove \${remove.pending.rows[0].id}?\`
            : \`Remove \${remove.pending ? remove.pending.rows.length : 0} rows?\`
        }
        description="The row and anything that cascades from it are deleted, and the removal is recorded in Activity."
      />
    </div>
  )
}
`,
      },
      {
        path: `.tests/api/hono/src/routers/admin-${kebab}.e2e.test.ts`,
        text: `import { describe, expect, test } from "bun:test"

import { features } from "../../../../../packages/config/src/site"
import { enabled, openDisposable, POSTGRES_URL, withAgentAs } from "../../../../stack"

type List = { data: { rows: { id: string }[] } }
type Operation = { parameters?: { name: string }[]; requestBody?: { content: object } }
type Spec = { paths: Record<string, { delete: Operation; get: Operation }> }

const PATH = "/api/v1/admin/${kebab}"
const ROW_ID = "e2e-${kebab}"

describe.skipIf(!enabled || !POSTGRES_URL)("api/hono/src/routers/admin-${kebab}.ts", () => {
  test("the list refuses a member", async () => {
    await withAgentAs("member", async (agent) => {
      expect((await agent.json(PATH)).status).toBe(403)
    })
  })

  test("an admin lists a row and removes it, and a missing id is its own not-found outcome", async () => {
    const sql = await openDisposable()
    try {
      await sql\`delete from "${getTableName(table)}" where id = \${ROW_ID}\`
      await sql.begin(async (tx) => {
        // WHY: a replica session skips foreign keys, so the row needs no parent rows.
        await tx\`set local session_replication_role = replica\`
        await tx\`insert into "${getTableName(table)}" (${["id", ...seeded.map(({ column }) => column.name)].map((name) => `"${name}"`).join(", ")}) values (${["${ROW_ID}", ...seeded.map(({ seed }) => seed)].join(", ")})\`
      })
    } finally {
      await sql.end()
    }
    await withAgentAs("admin", async (agent) => {
      const list = () => agent.json<List>(\`\${PATH}?q=\${ROW_ID}\`)
      expect((await list()).body.data.rows.map((row) => row.id)).toEqual([ROW_ID])
      const removed = await agent.send("DELETE", PATH, { ids: [ROW_ID, "e2e-missing"] })
      expect(removed.body).toEqual({
        data: {
          results: [
            { id: ROW_ID, ok: true },
            { id: "e2e-missing", code: "NOT_FOUND", message: "This ${title.toLowerCase()} was already removed.", ok: false },
          ],
        },
      })
      expect((await list()).body.data.rows).toEqual([])
    })
  })

  if (features.apiDocs) {
    test("the OpenAPI spec documents the list's query params and the remove's body", async () => {
      await withAgentAs("admin", async (agent) => {
        const { paths } = (await agent.json<Spec>("/api/openapi.json")).body
        const { delete: remove, get } = paths[PATH]
        expect(get.parameters?.map(({ name }) => name)).toEqual([
          "dir",
          "page",
          "perPage",
          "q",
          "sort",
        ])
        expect(Object.keys(remove.requestBody?.content ?? {})).toEqual(["application/json"])
      })
    })
  }
})
`,
      },
    ],
  }
}
