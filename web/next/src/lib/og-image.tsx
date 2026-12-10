import { site } from "@packages/config/site"
import { cacheLife } from "next/cache"
import { render } from "takumi-js"

type RenderOgImageOptions = {
  sectionName?: string
  title: string
  description: string
}

export const renderOgImage = async (options: RenderOgImageOptions): Promise<Response> => {
  try {
    return new Response(await renderPng(options), {
      headers: {
        "Cache-Control": "public, immutable, no-transform, max-age=31536000",
        "Content-Type": "image/png",
      },
    })
  } catch (e) {
    if (process.env.NEXT_PHASE === "phase-production-build") throw e
    const cause =
      e instanceof Error && e.cause instanceof Error ? ` | cause: ${e.cause.message}` : ""
    // oxlint-disable-next-line no-console
    console.error(`og render failed: ${e instanceof Error ? e.message : String(e)}${cause}`)
    return new Response("og render failed", { status: 500 })
  }
}

const renderPng = async (options: RenderOgImageOptions): Promise<Uint8Array<ArrayBuffer>> => {
  "use cache"
  cacheLife("max")
  const { sectionName, title, description } = options
  const label = sectionName ? `${site.name} - ${sectionName}` : site.name
  const titleFontSize = title.length > 50 ? 52 : title.length > 30 ? 64 : 72

  const element = (
    <div
      style={{
        alignItems: "flex-start",
        background: "linear-gradient(135deg, #000 0%, #1a1a1a 100%)",
        color: "white",
        display: "flex",
        flexDirection: "column",
        fontFamily: "system-ui",
        fontSize: 64,
        height: "100%",
        justifyContent: "center",
        padding: 80,
        width: "100%",
      }}
    >
      <div
        style={{
          color: "#666",
          display: "flex",
          fontSize: 28,
          fontWeight: 500,
          marginBottom: 20,
        }}
      >
        {label}
      </div>
      <div
        style={{
          background: "linear-gradient(90deg, #fff 0%, #a0a0a0 100%)",
          backgroundClip: "text",
          color: "transparent",
          display: "flex",
          fontSize: titleFontSize,
          fontWeight: "bold",
          lineHeight: 1.2,
          marginBottom: 30,
          maxWidth: 1040,
        }}
      >
        {title}
      </div>
      <div
        style={{
          color: "#a0a0a0",
          display: "flex",
          fontSize: 28,
          lineHeight: 1.4,
          maxWidth: 900,
        }}
      >
        {description}
      </div>
    </div>
  )

  return new Uint8Array(await render(element, { format: "png", height: 630, width: 1200 }))
}
