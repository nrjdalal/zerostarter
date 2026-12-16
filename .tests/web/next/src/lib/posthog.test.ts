import { describe, expect, test } from "bun:test"

import { posthogHosts } from "../../../../../web/next/src/lib/posthog"

describe("posthogHosts", () => {
  test("with no setting, sends straight to the EU cloud with no ui host and no upstream", () => {
    expect(posthogHosts({})).toEqual({
      apiHost: "https://eu.i.posthog.com",
      proxy: false,
      rewriteRequestPath: undefined,
      uiHost: undefined,
      upstream: undefined,
    })
  })

  test("with the proxy off, sends straight to the configured host", () => {
    for (const host of ["https://us.i.posthog.com", "https://analytics.example.com"]) {
      expect(posthogHosts({ NEXT_PUBLIC_POSTHOG_HOST: host })).toMatchObject({
        apiHost: host,
        uiHost: undefined,
        upstream: undefined,
      })
    }
    expect(
      posthogHosts({
        NEXT_PUBLIC_POSTHOG_HOST: "https://eu.i.posthog.com",
        NEXT_PUBLIC_POSTHOG_PROXY: "false",
      }),
    ).toMatchObject({ apiHost: "https://eu.i.posthog.com", proxy: false, upstream: undefined })
  })

  test("with the proxy on, sends to /ingest with the region's app host", () => {
    for (const region of ["eu", "us"]) {
      expect(
        posthogHosts({
          NEXT_PUBLIC_POSTHOG_HOST: `https://${region}.i.posthog.com/`,
          NEXT_PUBLIC_POSTHOG_PROXY: "true",
        }),
      ).toMatchObject({ apiHost: "/ingest", proxy: true, uiHost: `https://${region}.posthog.com` })
    }
    expect(
      posthogHosts({
        NEXT_PUBLIC_POSTHOG_HOST: "https://analytics.example.com",
        NEXT_PUBLIC_POSTHOG_PROXY: "true",
      }),
    ).toMatchObject({ apiHost: "/ingest", uiHost: "https://analytics.example.com" })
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
})
