import { existsSync } from "node:fs"
import { join } from "node:path"

import { site } from "@packages/config/site"
import { getBuildVersion } from "@packages/env/web-next-client"
import { preferencesScript } from "@ui-sdk/core"
import { SpeedInsights } from "@vercel/speed-insights/next"
import { cn } from "cn"
import type { Metadata } from "next"
import { Suspense } from "react"

import { InnerProvider, OuterProvider } from "@/app/providers"
import { Navbar } from "@/components/common/navbar"
import { colorScheme } from "@/lib/color-scheme"
import { config } from "@/lib/config"
import { dmSans, jetbrainsMono } from "@/lib/fonts"

import "@/app/globals.css"

// Intentional cache-bust (same rationale as generatePageMetadata): the commit version ties the home OG URL to each deployed commit so scrapers refetch the regenerated image; not a bug.
function getOgImageUrl(): string {
  const staticOgPath = join(process.cwd(), "public", "og", "home.png")
  if (existsSync(staticOgPath)) {
    return `${config.app.url}/og/home.png?v=${getBuildVersion()}`
  }
  return `${config.app.url}/og/home?v=${getBuildVersion()}`
}

const ogImageUrl = getOgImageUrl()

// Off Vercel the beacon posts to a route nothing serves, so it is never rendered there. Platform-injected, so it is read here rather than through @packages/env, matching api/hono/src/lib/server.ts.
const onVercel = process.env.VERCEL === "1"

export const metadata: Metadata = {
  title: {
    default: `${site.name} - ${site.tagline}`,
    template: `%s | ${site.name}`,
  },
  description: site.description,
  openGraph: {
    type: "website",
    siteName: site.name,
    url: config.app.url,
    images: [
      {
        url: ogImageUrl,
        width: 1200,
        height: 630,
        alt: `${site.name} - ${site.tagline}`,
      },
    ],
  },
  other: {
    "og:logo": `${config.app.url}/favicon.ico`,
  },
  twitter: {
    card: "summary_large_image",
    images: [ogImageUrl],
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      className={cn(dmSans.variable, jetbrainsMono.variable, "antialiased")}
      data-color-scheme="system"
      lang="en"
      suppressHydrationWarning
    >
      <head>
        {/* WHY: a streamed page can paint before Preferences' script at the top of <body> runs; this sets the saved choice first */}
        <script dangerouslySetInnerHTML={{ __html: preferencesScript([colorScheme]) }} />
      </head>
      <body className="min-h-svh">
        <OuterProvider>
          <InnerProvider>
            <Suspense>
              <Navbar />
            </Suspense>
            {children}
          </InnerProvider>
        </OuterProvider>
        {onVercel && <SpeedInsights />}
      </body>
    </html>
  )
}
