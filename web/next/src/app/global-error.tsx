"use client"

import { cn } from "cn"
import { ThemeProvider } from "next-themes"

import { RouteError } from "@/components/common/route-error"
// oxlint-disable-next-line import/no-namespace -- a project that renames, adds or drops a font keeps this page working
import * as fonts from "@/lib/fonts"

import "@/app/globals.css"

const GlobalError = (props: { error: Error & { digest?: string }; retry: () => void }) => {
  return (
    <html
      className={cn(
        Object.values<unknown>(fonts).map((font) => (font as { variable?: string }).variable),
        "antialiased",
      )}
      lang="en"
      suppressHydrationWarning
    >
      <body className="flex min-h-svh flex-col">
        <ThemeProvider attribute="class">
          <RouteError {...props} className="flex-1" />
        </ThemeProvider>
      </body>
    </html>
  )
}

export default GlobalError
