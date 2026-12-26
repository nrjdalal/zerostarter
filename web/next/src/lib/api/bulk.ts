import type { BatchAnswer, BatchOutcome } from "@api/hono"
import { MAX_BATCH } from "@packages/config/console"
import { useMutation } from "@tanstack/react-query"
import { useState } from "react"

import { toast } from "@/components/ui/toast"
import { errorText } from "@/lib/error-text"

export type BulkOutcome = {
  done: number
  failed: number
  firstMessage: string | null
  gone: number
  refused: number
}

// Folds what a set route answered into the counts a toast reads, keeping a guard refusal apart from a failure: a guard saying no is the system working, a 429 or a dropped connection is not, and reporting both as refused tells someone their permissions are wrong when the network was.
// The request-level error is the other half of the same job. One request now carries the whole selection, so a 429 or a dead connection means none of it happened, and every id is a failure rather than one line of a partial result.
export const foldBatch = (attempted: number, result: BatchAnswer): BulkOutcome => {
  if (!result.data) {
    return {
      done: 0,
      failed: attempted,
      firstMessage: errorText(result.error),
      gone: 0,
      refused: 0,
    }
  }
  const outcome: BulkOutcome = { done: 0, failed: 0, firstMessage: null, gone: 0, refused: 0 }
  for (const row of result.data.results) {
    if (row.ok) {
      outcome.done += 1
      continue
    }
    // Only a guard refusal is a refusal, and only a row that vanished is gone. A row that raced another admin is a failure.
    if (row.code === "FORBIDDEN") outcome.refused += 1
    else if (row.code === "NOT_FOUND") outcome.gone += 1
    else outcome.failed += 1
    if (!outcome.firstMessage) outcome.firstMessage = row.message
  }
  return outcome
}

// Runs a selection through a set route, splitting it at the cap the route enforces.
// The tables load more as you scroll and select-all takes every loaded row, so a selection can outgrow one request. Splitting here keeps that working: without it the whole action is rejected as invalid input, which reads as nothing happening for the exact selections the set routes exist to serve.
// Sequential, not concurrent: the point of a set route is that one intent costs one request at a time, and a chunked selection should not spend the rate limit or the lock window any faster than one.
export const runBatched = async (
  ids: string[],
  call: (slice: string[]) => Promise<{
    data: { results: BatchOutcome[] } | null
    error: { code: string; message: string } | null
  }>,
): Promise<BulkOutcome> => {
  const total: BulkOutcome = { done: 0, failed: 0, firstMessage: null, gone: 0, refused: 0 }
  for (let at = 0; at < ids.length; at += MAX_BATCH) {
    const slice = ids.slice(at, at + MAX_BATCH)
    const result = await call(slice)
    const outcome = foldBatch(slice.length, result)
    total.done += outcome.done
    total.failed += outcome.failed
    total.gone += outcome.gone
    total.refused += outcome.refused
    if (!total.firstMessage) total.firstMessage = outcome.firstMessage
    // A refused request is about the request, not the rows in it, so the next chunk would be refused the same way. Sending nine more doomed requests spends the rate limit hardest exactly when it has run out, so the rest are counted as untried rather than attempted.
    if (!result.data) {
      total.failed += ids.length - (at + slice.length)
      break
    }
  }
  return total
}

// The one sentence a toast needs: what happened, in the caller's own verb, then why the rest did not.
export const describeBulk = (
  { done, failed, gone, refused }: BulkOutcome,
  verb: string,
): string => {
  const rest = failed + gone + refused
  if (!rest) return `${done} ${verb}`
  if (gone === rest) return `${done} ${verb}, ${gone} ${gone === 1 ? "was" : "were"} already gone.`
  if (refused === rest) return `${done} ${verb}, ${refused} not: their role is too high.`
  return `${done} ${verb}, ${rest} not. Try again.`
}

// The toast every bulk caller was writing by hand: the reason on its own when nothing got through, a warning when part of it failed, a success otherwise.
const toastBulk = (outcome: BulkOutcome, verb: string, singular?: string) => {
  if (!outcome.done && outcome.firstMessage)
    return toast.add({ title: outcome.firstMessage, type: "error" })
  const lost = outcome.failed + outcome.gone
  if (singular && outcome.done === 1 && !lost && !outcome.refused) {
    return toast.add({ title: singular, type: "success" })
  }
  const message = describeBulk(outcome, verb)
  // A refusal is the system working, so it stays a success; a failure is not, and green over "2 removed, 1 was already gone." overstates it.
  return lost === 0
    ? toast.add({ title: message, type: "success" })
    : toast.add({ title: message, type: "warning" })
}

type BulkCall = Parameters<typeof runBatched>[1]

// WHY: the rows and intent travel together so the row menu and the selection bar open the same confirm and run the same mutation, and one request carries the whole selection, so a row that was already gone is reported as itself rather than failing the rest.
export const useBulkAction = <TRow extends { id: string }, TArg = void>({
  message,
  onDone,
  run,
  table,
}: {
  message: (rows: TRow[], arg: TArg) => { singular?: string; verb: string }
  onDone: (ids: string[], arg: TArg) => void
  run: (ids: string[], arg: TArg) => ReturnType<BulkCall>
  table: { resetRowSelection: () => void }
}) => {
  const [pending, setPending] = useState<{
    arg: TArg
    fromSelection: boolean
    rows: TRow[]
  } | null>(null)

  const mutation = useMutation({
    mutationFn: async ({ arg, rows }: { arg: TArg; fromSelection: boolean; rows: TRow[] }) => {
      // WHY: a caller writes these into its rows, so an id the set route refused or never reached is not one
      const ok: string[] = []
      const outcome = await runBatched(
        rows.map((row) => row.id),
        async (ids) => {
          const result = await run(ids, arg)
          if (result.data) ok.push(...result.data.results.filter((r) => r.ok).map((r) => r.id))
          return result
        },
      )
      return { ...outcome, ok }
    },
    onSuccess: (outcome, { arg, fromSelection, rows }) => {
      setPending(null)
      // WHY: only what the selection bar started clears the selection: a row-menu action has nothing to do with the rows someone has staged for a batch, and throwing that away is silent work lost.
      if (fromSelection) table.resetRowSelection()
      const { singular, verb } = message(rows, arg)
      toastBulk(outcome, verb, singular)
      onDone(outcome.ok, arg)
    },
  })

  return {
    ask: (rows: TRow[], options: { arg: TArg; fromSelection: boolean }) =>
      setPending({ ...options, rows }),
    dialog: {
      onConfirm: () => pending && mutation.mutate(pending),
      onOpenChange: (open: boolean) => !open && setPending(null),
      open: pending !== null,
      pending: mutation.isPending,
    },
    pending,
  }
}
