"use client"

import { useMutation, useQuery } from "@tanstack/react-query"

import { RetryButton } from "@/components/common/error-state"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { authClient } from "@/lib/auth/client"
import { errorText, NO_CONNECTION, UserError } from "@/lib/error-text"
import { relativeTime } from "@/lib/time"

// KEEP ORDER: Edge and Opera also say Chrome, and Chrome also says Safari
const BROWSERS: [string, RegExp][] = [
  ["Edge", /Edg/],
  ["Opera", /OPR/],
  ["Firefox", /Firefox|FxiOS/],
  ["Chrome", /Chrome|CriOS/],
  ["Safari", /Safari/],
]

// KEEP ORDER: an iPhone and an iPad also say Mac OS X, and Android also says Linux
const SYSTEMS: [string, RegExp][] = [
  ["iPhone", /iPhone/],
  ["iPad", /iPad/],
  ["Android", /Android/],
  ["ChromeOS", /CrOS/],
  ["macOS", /Mac OS X/],
  ["Windows", /Windows/],
  ["Linux", /Linux/],
]

export const Devices = ({ currentSessionId }: { currentSessionId: string }) => {
  const sessions = useQuery({
    queryFn: async () => {
      const { data, error } = await authClient.listSessions().catch(() => {
        throw new UserError(NO_CONNECTION)
      })
      if (error) throw error
      return data
    },
    queryKey: ["user-sessions"],
  })

  const logOut = useMutation({
    mutationFn: async (token?: string) => {
      const { error } = token
        ? await authClient.revokeSession({ token })
        : await authClient.revokeOtherSessions()
      if (error) throw error
    },
    // WHY: with no connection the default mode holds the write and says nothing, so it runs and fails at once instead.
    networkMode: "always",
    onError: (error) =>
      toast.add({
        title: errorText(error, "Log out failed. Try again."),
        type: "error",
      }),
    onSuccess: () => sessions.refetch(),
  })

  const current = sessions.data?.filter((session) => session.id === currentSessionId) ?? []
  const others = (sessions.data ?? [])
    .filter((session) => session.id !== currentSessionId)
    .toSorted((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())

  return (
    <section aria-labelledby="devices" className="flex flex-col gap-2">
      <div className="flex min-h-8 items-center justify-between gap-4">
        <h2 id="devices" className="text-sm font-medium">
          Devices
        </h2>
        {others.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            disabled={logOut.isPending}
            focusableWhenDisabled
            onClick={() => logOut.mutate(undefined)}
          >
            Log out others
          </Button>
        )}
      </div>
      {sessions.isPending && <Spinner />}
      {sessions.isError && (
        <div className="flex items-center justify-center gap-2 py-2 text-sm text-destructive">
          {errorText(sessions.error, sessions.data ? undefined : "Can't load your devices.")}
          <RetryButton onRetry={() => sessions.refetch()} />
        </div>
      )}
      {[...current, ...others].map((session) => {
        const device =
          [BROWSERS, SYSTEMS]
            .map((list) => list.find(([, pattern]) => pattern.test(session.userAgent ?? ""))?.[0])
            .filter(Boolean)
            .join(" on ") || "Unknown device"
        return (
          <Item key={session.id} variant="outline">
            <ItemContent>
              <ItemTitle>{device}</ItemTitle>
              {session.id !== currentSessionId && (
                <ItemDescription>{relativeTime(session.updatedAt, new Date())}</ItemDescription>
              )}
            </ItemContent>
            <ItemActions>
              {session.id === currentSessionId ? (
                <Badge variant="secondary">This device</Badge>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Log out ${device}`}
                  disabled={logOut.isPending}
                  focusableWhenDisabled
                  onClick={() => logOut.mutate(session.token)}
                >
                  Log out
                </Button>
              )}
            </ItemActions>
          </Item>
        )
      })}
    </section>
  )
}
