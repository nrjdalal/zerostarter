import { expect, test } from "bun:test"

import { DELETE_ACCOUNT_RUN_LIMIT } from "../../../../packages/config/src/limits"
import { probe } from "../../../probe"

// WHY: the log is another process's in the end-to-end tests, so here the run reads its rows from a list and the test reads its log.
const PROBE = `
import { mock } from "bun:test"

const real = await import("@packages/db")
const answers = JSON.parse(process.env.ANSWERS, (key, value) => (key === "deleteAt" ? new Date(value) : value))
const query = new Proxy(() => {}, {
  apply: () => query,
  get: (_, key) =>
    key === "then" ? (done) => done(answers.shift() ?? []) : key === "transaction" ? (work) => work(query) : query,
})
mock.module("@packages/db", () => ({ ...real, db: query }))
const { finishDeletions } = await import("./src/delete-user")
await finishDeletions()
console.log("true")
process.exit()
`

const FREE = [{ free: true }]

const logOf = async (answers: unknown[]) => {
  const { err, lines } = await probe(PROBE, { ANSWERS: JSON.stringify(answers) }, "packages/auth")
  return [...lines, err].join("\n")
}

test("the log says when more accounts are due than one run takes", async () => {
  const due = Array.from({ length: DELETE_ACCOUNT_RUN_LIMIT + 1 }, (_, i) => ({
    id: `person-${i}`,
  }))
  const more = "[finish-deletions] more accounts are due, and the next run takes them"
  expect(await logOf([FREE, due])).toContain(more)
  expect(await logOf([FREE, due.slice(1)])).not.toContain(more)
})

test("a refusal at the end is logged by its code, with no name and no address", async () => {
  const person = { id: "person-1", email: "jane@example.com", role: "user", deleteAt: "2026-01-01" }
  const log = await logOf([
    FREE,
    [{ id: "person-1" }],
    [person],
    [{ id: "org-1", name: "Golden Club", role: "owner" }],
    [{ id: "org-1", owned: false }],
  ])
  expect(log).toContain("[finish-deletions] person-1 stays: ONLY_ORGANIZATION_OWNER")
  expect(log).not.toContain("Golden Club")
  expect(log).not.toContain("jane@example.com")
})
