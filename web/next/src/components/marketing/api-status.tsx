"use client"

import { queryOptions, useQuery } from "@tanstack/react-query"
import { cn } from "cn"
import { useEffect, useState } from "react"

import { Badge } from "@/components/ui/badge"
import { apiClient, unwrap } from "@/lib/api/client"

const HEARTBEAT_TIMEOUT_MS = 12000
const RECONNECT_BASE_MS = 3000
const RECONNECT_MAX_MS = 30000

// Frames aren't RPC-typed (Hono types the route, not the payload), so read the one field we need defensively.
const isOperational = (raw: unknown): boolean => {
  if (typeof raw !== "string") return false
  try {
    const frame = JSON.parse(raw) as { message?: unknown }
    return frame.message === "ok"
  } catch {
    return false
  }
}

export const healthQuery = queryOptions({
  queryFn: async () => {
    const { data, error } = await unwrap(apiClient.health.$get())
    if (error) throw error
    return data
  },
  queryKey: ["api-health"],
  refetchInterval: 30000,
})

export const ApiStatus = () => {
  // REST is the always-honest baseline (polled whenever no frame is live); the socket only overlays a live pulse and faster updates. wsFrame is the latest frame's health, or null when nothing is currently streaming.
  const [wsFrame, setWsFrame] = useState<boolean | null>(null)

  const rest = useQuery({ ...healthQuery, enabled: wsFrame === null })

  useEffect(() => {
    let socket: WebSocket | null = null
    let watchdog: ReturnType<typeof setTimeout> | null = null
    let reconnect: ReturnType<typeof setTimeout> | null = null
    let backoff = 0

    const disconnect = () => {
      if (watchdog) clearTimeout(watchdog)
      if (reconnect) clearTimeout(reconnect)
      const ws = socket
      socket = null
      ws?.close()
    }

    const connect = () => {
      const ws = apiClient.health.ws.$ws()
      socket = ws
      // Ignore events from a socket that has already been superseded, so a late close can't tear down a newer one.
      const current = () => socket === ws
      const drop = () => {
        if (!current()) return
        // Close it ourselves: on the watchdog path the socket is still OPEN, and closing lets the server's onClose clear its heartbeat instead of streaming to a dead peer (a no-op once close/error already fired).
        disconnect()
        setWsFrame(null)
        // Capped backoff: a blip reconnects fast, a dead endpoint (serverless) settles into a gentle re-probe while REST carries the badge.
        reconnect = setTimeout(
          connect,
          Math.min(RECONNECT_BASE_MS * 2 ** backoff, RECONNECT_MAX_MS),
        )
        backoff += 1
      }
      ws.addEventListener("message", (event) => {
        if (!current()) return
        backoff = 0
        setWsFrame(isOperational(event.data))
        // Half-open guard: if heartbeats stop while the socket stays open, treat the gap as a drop.
        if (watchdog) clearTimeout(watchdog)
        watchdog = setTimeout(drop, HEARTBEAT_TIMEOUT_MS)
      })
      ws.addEventListener("close", drop)
      ws.addEventListener("error", drop)
    }

    // WHY: an open socket costs the server for a tab nobody looks at, so a hidden tab holds none and connects at once when it returns
    const onVisibility = () => {
      if (document.visibilityState !== "visible") {
        disconnect()
        setWsFrame(null)
      } else if (!socket) {
        backoff = 0
        connect()
      }
    }

    onVisibility()
    document.addEventListener("visibilitychange", onVisibility)

    return () => {
      disconnect()
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [])

  let status: "connecting" | "operational" | "down"
  let live = false
  if (wsFrame !== null) {
    status = wsFrame ? "operational" : "down"
    live = wsFrame
  } else if (rest.isError) {
    status = "down"
  } else if (rest.data) {
    status = "operational"
  } else {
    status = "connecting"
  }

  if (status === "connecting") {
    return (
      <Badge
        variant="outline"
        role="status"
        aria-label="API status"
        className="invisible h-8 gap-2 rounded-full border px-4 py-1.5 text-sm transition-none"
      >
        <span className="size-2 shrink-0 rounded-full" />
        <span className="min-w-48 text-center whitespace-nowrap">All systems are operational</span>
      </Badge>
    )
  }

  if (status === "down") {
    return (
      <Badge
        variant="destructive"
        role="status"
        aria-label="API status"
        className="h-8 gap-2 rounded-full border border-destructive/20 px-4 py-1.5 text-sm transition-none duration-2000 motion-safe:animate-in motion-safe:fade-in"
      >
        <span className="size-2 shrink-0 rounded-full bg-destructive" />
        <span className="min-w-48 text-center whitespace-nowrap">
          Some things are not working right now.
        </span>
      </Badge>
    )
  }

  return (
    <Badge
      variant="outline"
      role="status"
      aria-label="API status"
      className="h-8 gap-2 rounded-full border border-success/20 bg-success/10 px-4 py-1.5 text-sm text-success transition-none duration-2000 motion-safe:animate-in motion-safe:fade-in"
    >
      <span
        className={cn(
          "size-2 shrink-0 rounded-full bg-success",
          live &&
            "motion-safe:animate-pulse motion-safe:in-data-resting:[animation-play-state:paused]",
        )}
      />
      <span className="min-w-48 text-center whitespace-nowrap">All systems are operational</span>
    </Badge>
  )
}
