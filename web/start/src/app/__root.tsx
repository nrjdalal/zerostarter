import { existsSync } from "node:fs"
import { join } from "node:path"

import { site } from "@packages/config/site"
import { getBuildVersion } from "@packages/env/web-next-client"
import type { ErrorRouteComponent } from "@tanstack/react-router"
import { createRootRoute, HeadContent, isNotFound, Scripts } from "@tanstack/react-router"
import { createMiddleware, createServerFn } from "@tanstack/react-start"
import { SpeedInsights } from "@vercel/speed-insights/react"

import RootError from "@/app/error"
import NotFound from "@/app/not-found"
import { InnerProvider, OuterProvider } from "@/app/providers"
import { Navbar } from "@/components/common/navbar"
import dmSansItalic from "@/fonts/dm-sans-latin-wght-italic.woff2?url"
import dmSans from "@/fonts/dm-sans-latin-wght-normal.woff2?url"
import jetbrainsMono from "@/fonts/jetbrains-mono-latin-wght-normal.woff2?url"
import { config } from "@/lib/config"

import globals from "@/app/globals.css?url"

const getOgImageUrl = createServerFn().handler(() => {
  const staticOgPath = join(process.cwd(), "public", "og", "home.png")
  if (existsSync(staticOgPath)) {
    return `${config.app.url}/og/home.png?v=${getBuildVersion()}`
  }
  return `${config.app.url}/og/home?v=${getBuildVersion()}`
})

const onVercel = process.env.VERCEL === "1"
const staticCache = "s-maxage=31536000"

export const Route = createRootRoute({
  errorComponent: RootError as ErrorRouteComponent,
  head: ({ loaderData: ogImageUrl }) => ({
    links: [
      { href: globals, rel: "stylesheet" },
      { href: "/favicon.ico", rel: "icon", sizes: "48x48", type: "image/x-icon" },
      { href: "/icon.svg", rel: "icon", sizes: "any", type: "image/svg+xml" },
      ...[dmSans, dmSansItalic, jetbrainsMono].map((href) => ({
        as: "font",
        crossOrigin: "anonymous" as const,
        href,
        rel: "preload",
        type: "font/woff2",
      })),
    ],
    meta: [
      { charSet: "utf-8" },
      { content: "width=device-width, initial-scale=1", name: "viewport" },
      { title: `${site.name} - ${site.tagline}` },
      { content: site.description, name: "description" },
      { content: `${config.app.url}/favicon.ico`, name: "og:logo" },
      { content: `${site.name} - ${site.tagline}`, property: "og:title" },
      { content: site.description, property: "og:description" },
      { content: config.app.url, property: "og:url" },
      { content: site.name, property: "og:site_name" },
      { content: ogImageUrl, property: "og:image" },
      { content: "1200", property: "og:image:width" },
      { content: "630", property: "og:image:height" },
      { content: `${site.name} - ${site.tagline}`, property: "og:image:alt" },
      { content: "website", property: "og:type" },
      { content: "summary_large_image", name: "twitter:card" },
      { content: `${site.name} - ${site.tagline}`, name: "twitter:title" },
      { content: site.description, name: "twitter:description" },
      { content: ogImageUrl, name: "twitter:image" },
    ],
  }),
  headers: () => ({ "Cache-Control": staticCache }),
  loader: () => getOgImageUrl(),
  notFoundComponent: NotFound,
  server: {
    middleware: [
      createMiddleware().server(async ({ next, pathname }) => {
        try {
          const result = await next()
          const { headers, status } = result.response
          if (process.env.TSS_PRERENDERING) {
            const fixed = headers.get("Cache-Control") === staticCache
            if (status < 300 && !fixed) return new Response(null, { status: 404 })
            if (status >= 500 && fixed) {
              console.error(`prerender: ${pathname} answered ${status}`)
              process.exitCode = 1
            }
          }
          if (status >= 400 && headers.has("Cache-Control"))
            headers.set("Cache-Control", "private, no-cache, no-store, max-age=0, must-revalidate")
          return result
        } catch (error) {
          if (isNotFound(error)) return new Response(null, { status: 404 })
          throw error
        }
      }),
    ],
  },
  shellComponent: RootLayout,
  staleTime: Infinity,
})

function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <OuterProvider>
      <html className="antialiased" lang="en" suppressHydrationWarning>
        <head>
          <HeadContent />
        </head>
        <body className="min-h-svh">
          <InnerProvider>
            <Navbar />
            {children}
          </InnerProvider>
          {onVercel && <SpeedInsights />}
          <Scripts />
        </body>
      </html>
    </OuterProvider>
  )
}
