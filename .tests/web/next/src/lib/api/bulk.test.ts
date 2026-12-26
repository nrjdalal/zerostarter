import { afterAll, describe, expect, spyOn, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import type { BatchOutcome, BatchRefusalCode } from "../../../../../../api/hono/src/lib/batch"
import { MAX_BATCH } from "../../../../../../packages/config/src/console"
import { toast } from "../../../../../../web/next/src/components/ui/toast"
import {
  describeBulk,
  foldBatch,
  runBatched,
  useBulkAction,
} from "../../../../../../web/next/src/lib/api/bulk"
import { UserError } from "../../../../../../web/next/src/lib/error-text"
import { fromRoot } from "../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

// WHY: the hook imports the ESM build, and the context lives per build, so the provider comes from the same one.
const { QueryClient, QueryClientProvider } = await import(
  Bun.resolveSync("@tanstack/react-query", fromRoot("web/next"))
)
const { createElement } = await import(web.resolve("react"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { flushSync } = await import(web.resolve("react-dom"))

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  await GlobalRegistrator.unregister()
})

const ok = (id: string): BatchOutcome => ({ id, ok: true })
const no = (id: string, code: BatchRefusalCode, message: string): BatchOutcome => ({
  id,
  code,
  message,
  ok: false,
})
const refusedCall = (code: string, message: string) =>
  Object.assign(new UserError(message), { code })
const answered = (results: BatchOutcome[]) => ({ data: { results }, error: null })

describe("foldBatch", () => {
  test("counts what got through", () => {
    expect(foldBatch(3, answered([ok("a"), ok("b"), ok("c")]))).toEqual({
      done: 3,
      failed: 0,
      firstMessage: null,
      gone: 0,
      refused: 0,
    })
  })

  test("keeps a guard refusal apart from a failure, since one is the system working", () => {
    const outcome = foldBatch(
      3,
      answered([
        ok("a"),
        no("b", "FORBIDDEN", "You cannot ban an owner."),
        no("c", "CONFLICT", "Raced."),
      ]),
    )
    expect(outcome.done).toBe(1)
    expect(outcome.refused).toBe(1)
    expect(outcome.failed).toBe(1)
  })

  test("a row that vanished is gone, not refused: nobody told this person no", () => {
    const outcome = foldBatch(1, answered([no("a", "NOT_FOUND", "This rule was already removed.")]))
    expect(outcome).toMatchObject({ failed: 0, gone: 1 })
    expect(outcome.refused).toBe(0)
  })

  test("keeps the first message there is to show", () => {
    const outcome = foldBatch(
      2,
      answered([no("a", "FORBIDDEN", "first"), no("b", "CONFLICT", "second")]),
    )
    expect(outcome.firstMessage).toBe("first")
  })

  test("a refused request means none of it happened, so every id failed", () => {
    // One request now carries the whole selection: a 429 or a dead connection is not a partial result.
    const outcome = foldBatch(3, {
      data: null,
      error: refusedCall("TOO_MANY_REQUESTS", "Slow down."),
    })
    expect(outcome).toEqual({ done: 0, failed: 3, firstMessage: "Slow down.", gone: 0, refused: 0 })
  })

  test("says something even when the failure carried no message", () => {
    const outcome = foldBatch(1, { data: null, error: null })
    expect(outcome.firstMessage).toBe("Something went wrong. Try again.")
  })

  test("an empty selection folds to nothing rather than throwing", () => {
    expect(foldBatch(0, answered([]))).toEqual({
      done: 0,
      failed: 0,
      firstMessage: null,
      gone: 0,
      refused: 0,
    })
  })
})

describe("runBatched", () => {
  test("splits a selection at the cap the route enforces", async () => {
    // The tables load more as you scroll and select-all takes every loaded row, so a selection can outgrow one request. Before this split, the route rejected the whole thing as invalid input and the action silently did nothing.
    const sent: number[] = []
    const ids = Array.from({ length: MAX_BATCH * 2 + 7 }, (_, index) => `id${index}`)
    const outcome = await runBatched(ids, async (slice) => {
      sent.push(slice.length)
      return { data: { results: slice.map((id) => ({ id, ok: true as const })) }, error: null }
    })
    expect(sent).toEqual([MAX_BATCH, MAX_BATCH, 7])
    expect(outcome.done).toBe(ids.length)
  })

  test("sends one request when the selection fits", async () => {
    let calls = 0
    await runBatched(["a", "b"], async (slice) => {
      calls += 1
      return { data: { results: slice.map((id) => ({ id, ok: true as const })) }, error: null }
    })
    expect(calls).toBe(1)
  })

  test("stops once the request itself is refused, and counts the rest as untried", async () => {
    // A 429 is about the request, not the rows, so the chunks after it would be refused the same way. Sending them spends the rate limit hardest exactly when it has run out.
    let calls = 0
    const ids = Array.from({ length: MAX_BATCH * 3 }, (_, index) => `id${index}`)
    const outcome = await runBatched(ids, async () => {
      calls += 1
      return { data: null, error: refusedCall("TOO_MANY_REQUESTS", "Slow down.") }
    })
    expect(calls).toBe(1)
    expect(outcome).toEqual({
      done: 0,
      failed: ids.length,
      firstMessage: "Slow down.",
      gone: 0,
      refused: 0,
    })
  })

  test("adds up what every chunk did, and keeps the first message there was", async () => {
    const ids = Array.from({ length: MAX_BATCH + 2 }, (_, index) => `id${index}`)
    const outcome = await runBatched(ids, async (slice) =>
      slice.length === MAX_BATCH
        ? {
            data: {
              results: slice.map((id, index) =>
                index === 0
                  ? { id, code: "FORBIDDEN", message: "first", ok: false as const }
                  : { id, ok: true as const },
              ),
            },
            error: null,
          }
        : { data: null, error: refusedCall("NETWORK_ERROR", "second") },
    )
    expect(outcome).toEqual({
      done: MAX_BATCH - 1,
      failed: 2,
      firstMessage: "first",
      gone: 0,
      refused: 1,
    })
  })
})

describe("describeBulk", () => {
  test("names only what happened", () => {
    expect(
      describeBulk({ done: 3, failed: 0, firstMessage: null, gone: 0, refused: 0 }, "removed"),
    ).toBe("3 removed")
  })

  test.each([
    ["1 removed, 1 was already gone.", "removed", { done: 1, gone: 1 }],
    ["1 removed, 2 were already gone.", "removed", { done: 1, gone: 2 }],
    ["3 banned, 2 not: their role is too high.", "banned", { done: 3, refused: 2 }],
    ["3 banned, 2 not. Try again.", "banned", { done: 3, gone: 1, refused: 1 }],
    ["3 changed, 1 not. Try again.", "changed", { done: 3, failed: 1 }],
  ])("a part that did not go through reads %p", (words, verb, counts) => {
    const none = { failed: 0, firstMessage: "x", gone: 0, refused: 0 }
    expect(describeBulk({ ...none, ...counts }, verb)).toBe(words)
  })
})

describe("useBulkAction", () => {
  const row = (id: string) => ({ id, email: `${id}@x.com` })

  const mount = async () => {
    const calls: { arg: string; ids: string[] }[] = []
    const resets: string[] = []
    let done = 0
    let bulk!: ReturnType<typeof useBulkAction<{ email: string; id: string }, string>>
    const Probe = () => {
      bulk = useBulkAction({
        message: (rows, arg) => ({ singular: `Set ${rows[0].email} to ${arg}`, verb: "changed" }),
        onDone: () => (done += 1),
        run: async (ids, arg) => {
          calls.push({ arg, ids })
          return { data: { results: ids.map((id) => ({ id, ok: true as const })) }, error: null }
        },
        table: { resetRowSelection: () => resets.push("reset") },
      })
      return null
    }
    const root = createRoot(document.createElement("div"))
    const tree = createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(Probe),
    )
    flushSync(() => root.render(tree))
    const confirm = async () => {
      flushSync(() => bulk.dialog.onConfirm())
      while (done === 0) await new Promise((resolve) => setTimeout(resolve, 5))
      flushSync(() => root.render(tree))
    }
    return { bulk: () => bulk, calls, confirm, done: () => done, resets }
  }

  test("a selection-bar action resets the selection once it has run", async () => {
    const add = spyOn(toast, "add")
    const h = await mount()
    flushSync(() => h.bulk().ask([row("a"), row("b")], { arg: "admin", fromSelection: true }))
    expect(h.bulk().dialog.open).toBe(true)
    await h.confirm()
    expect(h.calls).toEqual([{ arg: "admin", ids: ["a", "b"] }])
    expect(h.resets).toEqual(["reset"])
    expect(h.done()).toBe(1)
    expect(h.bulk().dialog.open).toBe(false)
    expect(add).toHaveBeenCalledWith({ title: "2 changed", type: "success" })
  })

  test("a row-menu action keeps the selection and names the one row", async () => {
    const add = spyOn(toast, "add")
    const h = await mount()
    flushSync(() => h.bulk().ask([row("a")], { arg: "member", fromSelection: false }))
    await h.confirm()
    expect(h.resets).toEqual([])
    expect(h.done()).toBe(1)
    expect(add).toHaveBeenCalledWith({ title: "Set a@x.com to member", type: "success" })
  })

  test("closing the dialog drops the pending action", async () => {
    const h = await mount()
    flushSync(() => h.bulk().ask([row("a")], { arg: "member", fromSelection: false }))
    flushSync(() => h.bulk().dialog.onOpenChange(false))
    expect(h.bulk().pending).toBeNull()
    expect(h.bulk().dialog.open).toBe(false)
  })
})
