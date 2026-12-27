"use client"

import { ForesightManager } from "@foresightjs/react"
import { env, isProduction } from "@packages/env/web-next-client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ThemeProvider as NextThemesProvider } from "next-themes"
import dynamic from "next/dynamic"
import { NuqsAdapter } from "nuqs/adapters/next/app"
import { useState } from "react"
import type { ReactNode } from "react"

import { Toaster } from "@/components/ui/toast"

if (typeof window !== "undefined")
  ForesightManager.initialize({ setDataAttributes: false, touchDeviceStrategy: "viewport" })

const DevTools = dynamic(() => import("@/components/common/dev-tools").then((m) => m.DevTools), {
  ssr: false,
})

// WHY: a refused read gets the same answer each time, so only a lost network, a timeout (408) and a server error are tried again.
const retry = (failures: number, error?: Error & { status?: number }) => {
  const status = error?.status ?? 0
  return failures < 3 && (status < 400 || status === 408 || status > 499)
}

export const OuterProvider = ({ children }: { children: ReactNode }) => {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry } } }))

  return (
    <QueryClientProvider client={queryClient}>
      <NuqsAdapter>{children}</NuqsAdapter>
      {!isProduction(env.NEXT_PUBLIC_NODE_ENV) && <DevTools />}
    </QueryClientProvider>
  )
}

export const InnerProvider = ({ children }: { children: ReactNode }) => {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      {children}
      <Toaster />
    </NextThemesProvider>
  )
}
