"use client"

import { env, isProduction } from "@packages/env/web-next-client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ClientOnly } from "@tanstack/react-router"
import { ThemeProvider as NextThemesProvider } from "next-themes"
import { NuqsAdapter } from "nuqs/adapters/tanstack-router"
import { lazy, Suspense, useState } from "react"

import { Toaster } from "@/components/ui/toast"

const DevTools = lazy(() =>
  import("@/components/common/devtools").then((m) => ({ default: m.DevTools })),
)

export function OuterProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient())

  return (
    <QueryClientProvider client={queryClient}>
      <NuqsAdapter>{children}</NuqsAdapter>
      {!isProduction(env.NEXT_PUBLIC_NODE_ENV) && (
        <ClientOnly>
          <Suspense>
            <DevTools />
          </Suspense>
        </ClientOnly>
      )}
    </QueryClientProvider>
  )
}

export function InnerProvider({ children }: { children: React.ReactNode }) {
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
