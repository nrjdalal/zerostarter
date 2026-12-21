import { describe, expect, test } from "bun:test"

import type { SQL } from "../../../../../api/hono/node_modules/drizzle-orm"
import { PgDialect, pgTable, text } from "../../../../../api/hono/node_modules/drizzle-orm/pg-core"
import { isUniqueViolation, search } from "../../../../../api/hono/src/lib/sql"

const people = pgTable("people", { name: text("name"), email: text("email") })
const render = (where: SQL | undefined) => (where ? new PgDialect().sqlToQuery(where) : undefined)

describe("search", () => {
  test("matches an ordinary term anywhere in any of the columns", () => {
    expect(render(search("ada", people.name, people.email))).toMatchObject({
      params: ["%ada%", "%ada%"],
      sql: '("people"."name" ilike $1 or "people"."email" ilike $2)',
    })
  })

  test("escapes the LIKE wildcards, so they match literally", () => {
    expect(render(search("100%_a", people.email))?.params).toEqual(["%100\\%\\_a%"])
  })

  test("escapes the escape character itself, so a literal backslash stays literal", () => {
    expect(render(search("a\\b", people.email))?.params).toEqual(["%a\\\\b%"])
  })

  test("is one ilike with no or for one column", () => {
    expect(render(search("ada", people.email))?.sql).toBe('"people"."email" ilike $1')
  })

  test("is no condition for an empty term", () => {
    expect(search("", people.email)).toBeUndefined()
    expect(search(undefined, people.email)).toBeUndefined()
  })
})

describe("isUniqueViolation", () => {
  // What Bun's driver actually throws: the SQLSTATE is errno, and code carries a driver constant.
  const bunError = Object.assign(new Error("duplicate key value violates unique constraint"), {
    name: "PostgresError",
    code: "ERR_POSTGRES_SERVER_ERROR",
    errno: "23505",
  })

  test("recognizes the Bun driver's shape, where the SQLSTATE is errno", () => {
    expect(isUniqueViolation(bunError)).toBe(true)
  })

  test("recognizes a driver that puts the SQLSTATE in code", () => {
    expect(isUniqueViolation({ code: "23505" })).toBe(true)
  })

  test("looks through the cause, which is where drizzle puts the driver error", () => {
    expect(isUniqueViolation(new Error("insert failed", { cause: bunError }))).toBe(true)
  })

  test("is not fooled by another error, another SQLSTATE, or a non-object", () => {
    expect(isUniqueViolation(new Error("boom"))).toBe(false)
    expect(isUniqueViolation({ code: "ERR_POSTGRES_SERVER_ERROR", errno: "23503" })).toBe(false)
    expect(isUniqueViolation(null)).toBe(false)
    expect(isUniqueViolation("23505")).toBe(false)
  })
})
