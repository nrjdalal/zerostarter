"use client"

import { env, isProduction } from "@packages/env/web-next-client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { Preferences } from "@ui-sdk/react/preferences"
import dynamic from "next/dynamic"
import { NuqsAdapter } from "nuqs/adapters/next/app"
import { useState } from "react"

import { Toaster } from "@/components/ui/toast"
import { colorScheme } from "@/lib/color-scheme"

const DevTools = dynamic(() => import("@/components/common/devtools").then((m) => m.DevTools), {
  ssr: false,
})

export function OuterProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient())

  return (
    <QueryClientProvider client={queryClient}>
      <NuqsAdapter>{children}</NuqsAdapter>
      {!isProduction(env.NEXT_PUBLIC_NODE_ENV) && <DevTools />}
    </QueryClientProvider>
  )
}

export function InnerProvider({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Preferences preferences={[colorScheme]} />
      {children}
      <Toaster />
    </>
  )
}
