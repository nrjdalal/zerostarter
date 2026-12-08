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

const Devtools = dynamic(() => import("@/components/common/devtools").then((m) => m.Devtools), {
  ssr: false,
})

export const ProvidersOuter = ({ children }: { children: ReactNode }) => {
  const [queryClient] = useState(() => new QueryClient())

  return (
    <QueryClientProvider client={queryClient}>
      <NuqsAdapter>{children}</NuqsAdapter>
      {!isProduction(env.NEXT_PUBLIC_NODE_ENV) && <Devtools />}
    </QueryClientProvider>
  )
}

export const ProvidersInner = ({ children }: { children: ReactNode }) => {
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
