import { existsSync } from "node:fs"

import { site } from "@packages/config/site"
import { getBuildVersion } from "@packages/env/web-next-client"
import { SpeedInsights } from "@vercel/speed-insights/next"
import { cn } from "cn"
import type { Metadata, Viewport } from "next"
import { join } from "pathe"
import { Suspense } from "react"
import type { ReactNode } from "react"

import { InnerProvider, OuterProvider } from "@/app/providers"
import { Navbar } from "@/components/common/navbar"
import { buttonVariants } from "@/components/ui/button"
import { config } from "@/lib/config"
import { dmSans, jetbrainsMono } from "@/lib/fonts"

import "@/app/globals.css"

// Intentional cache-bust (same rationale as generatePageMetadata): the commit version ties the home OG URL to each deployed commit so scrapers refetch the regenerated image; not a bug.
const getOgImageUrl = (): string => {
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
  metadataBase: new URL(config.app.url),
  openGraph: {
    images: [
      {
        alt: `${site.name} - ${site.tagline}`,
        height: 630,
        url: ogImageUrl,
        width: 1200,
      },
    ],
    siteName: site.name,
    type: "website",
    url: config.app.url,
  },
  other: {
    "og:logo": `${config.app.url}/favicon.ico`,
  },
  twitter: {
    card: "summary_large_image",
    images: [ogImageUrl],
  },
}

export const viewport: Viewport = {
  colorScheme: "light dark",
}

const RootLayout = ({
  children,
}: Readonly<{
  children: ReactNode
}>) => {
  return (
    <html
      className={cn(dmSans.variable, jetbrainsMono.variable, "antialiased")}
      lang="en"
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var d=document.documentElement,t=localStorage.getItem("theme")||"system";if(t==="system")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";d.classList.add(t);d.style.colorScheme=t}catch(e){}})()`,
          }}
        />
      </head>
      <body className="min-h-svh">
        <a
          href="#main"
          className={cn(
            buttonVariants({ variant: "secondary" }),
            "fixed top-16 left-3.5 z-100 not-focus-visible:sr-only",
          )}
        >
          Skip to content
        </a>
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

export default RootLayout
