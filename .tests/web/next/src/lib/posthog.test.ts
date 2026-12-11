import { describe, expect, test } from "bun:test"

import { posthogHosts } from "../../../../../web/next/src/lib/posthog"

describe("posthogHosts", () => {
  test("with no setting, sends straight to the EU cloud with no ui host and no rewrites", () => {
    expect(posthogHosts({})).toEqual({
      apiHost: "https://eu.i.posthog.com",
      proxy: false,
      rewriteRequestPath: undefined,
      rewrites: [],
      uiHost: undefined,
    })
  })

  test("with the proxy off, sends straight to the configured host", () => {
    for (const host of ["https://us.i.posthog.com", "https://analytics.example.com"]) {
      expect(posthogHosts({ NEXT_PUBLIC_POSTHOG_HOST: host })).toMatchObject({
        apiHost: host,
        rewrites: [],
        uiHost: undefined,
      })
    }
    expect(
      posthogHosts({
        NEXT_PUBLIC_POSTHOG_HOST: "https://eu.i.posthog.com",
        NEXT_PUBLIC_POSTHOG_PROXY: "false",
      }),
    ).toMatchObject({ apiHost: "https://eu.i.posthog.com", proxy: false, rewrites: [] })
  })

  test("with the proxy on, sends to /ingest and rewrites it to the region's app and assets hosts", () => {
    for (const region of ["eu", "us"]) {
      expect(
        posthogHosts({
          NEXT_PUBLIC_POSTHOG_HOST: `https://${region}.i.posthog.com/`,
          NEXT_PUBLIC_POSTHOG_PROXY: "true",
        }),
      ).toMatchObject({
        apiHost: "/ingest",
        proxy: true,
        rewrites: [
          { destination: `https://${region}.i.posthog.com/i/v0/e/`, source: "/ingest/i-v0-e" },
          {
            destination: `https://${region}-assets.i.posthog.com/static/:path*.js`,
            source: "/ingest/assets/:path*",
          },
          {
            destination: `https://${region}-assets.i.posthog.com/static/:path*`,
            source: "/ingest/static/:path*",
          },
          {
            destination: `https://${region}-assets.i.posthog.com/array/:path*`,
            source: "/ingest/array/:path*",
          },
          { destination: `https://${region}.i.posthog.com/:path*`, source: "/ingest/:path*" },
        ],
        uiHost: `https://${region}.posthog.com`,
      })
    }
  })

  test("with the proxy on and a self-hosted host, rewrites both paths to that host", () => {
    expect(
      posthogHosts({
        NEXT_PUBLIC_POSTHOG_HOST: "https://analytics.example.com",
        NEXT_PUBLIC_POSTHOG_PROXY: "true",
      }),
    ).toMatchObject({
      apiHost: "/ingest",
      rewrites: [
        { destination: "https://analytics.example.com/i/v0/e/", source: "/ingest/i-v0-e" },
        {
          destination: "https://analytics.example.com/static/:path*.js",
          source: "/ingest/assets/:path*",
        },
        {
          destination: "https://analytics.example.com/static/:path*",
          source: "/ingest/static/:path*",
        },
        {
          destination: "https://analytics.example.com/array/:path*",
          source: "/ingest/array/:path*",
        },
        { destination: "https://analytics.example.com/:path*", source: "/ingest/:path*" },
      ],
      uiHost: "https://analytics.example.com",
    })
  })

  test("a managed proxy domain sends straight to that domain, with the ui host it is given", () => {
    expect(
      posthogHosts({
        NEXT_PUBLIC_POSTHOG_HOST: "https://e.example.com",
        NEXT_PUBLIC_POSTHOG_UI_HOST: "https://us.posthog.com",
      }),
    ).toEqual({
      apiHost: "https://e.example.com",
      proxy: false,
      rewriteRequestPath: undefined,
      rewrites: [],
      uiHost: "https://us.posthog.com",
    })
  })

  test("with the proxy on, moves the event path and the add-on scripts' file names off what EasyPrivacy blocks on any host", () => {
    const { rewriteRequestPath } = posthogHosts({ NEXT_PUBLIC_POSTHOG_PROXY: "true" })
    const path = (url: string) => rewriteRequestPath!(new URL(url)).href
    expect(path("https://example.com/ingest/i/v0/e/?ip=0&ver=1")).toBe(
      "https://example.com/ingest/i-v0-e?ip=0&ver=1",
    )
    expect(path("https://example.com/ingest/static/1.458.0/dead-clicks-autocapture.js")).toBe(
      "https://example.com/ingest/assets/1.458.0/dead-clicks-autocapture",
    )
    expect(path("https://example.com/ingest/static/web-vitals-with-attribution.js?v=1.458.0")).toBe(
      "https://example.com/ingest/assets/web-vitals-with-attribution?v=1.458.0",
    )
    for (const url of [
      "https://example.com/ingest/flags/?v=2",
      "https://example.com/ingest/e/",
      "https://example.com/ingest/array/phc_test/config",
    ]) {
      expect(path(url)).toBe(url)
    }
  })

  test("the client's event path and next.config's event rewrite name the same path", () => {
    for (const host of ["https://us.i.posthog.com", "https://e.example.com"]) {
      const { rewriteRequestPath, rewrites } = posthogHosts({
        NEXT_PUBLIC_POSTHOG_HOST: host,
        NEXT_PUBLIC_POSTHOG_PROXY: "true",
      })
      const sent = rewriteRequestPath!(new URL("https://example.com/ingest/i/v0/e/")).pathname
      expect(sent).not.toContain("/i/v0/e/")
      expect(rewrites.find((rewrite) => rewrite.source === sent)?.destination).toBe(
        `${host}/i/v0/e/`,
      )
    }
  })

  test("the client's add-on script path and next.config's asset rewrite name the same path", () => {
    const { rewriteRequestPath, rewrites } = posthogHosts({ NEXT_PUBLIC_POSTHOG_PROXY: "true" })
    const sent = rewriteRequestPath!(
      new URL("https://example.com/ingest/static/1.458.0/posthog-recorder.js"),
    ).pathname
    expect(sent).not.toContain("posthog-recorder.js")
    expect(sent.startsWith("/ingest/assets/")).toBe(true)
    expect(
      rewrites.find((rewrite) => rewrite.source === "/ingest/assets/:path*")?.destination,
    ).toBe("https://eu-assets.i.posthog.com/static/:path*.js")
  })
})
