import { afterAll, describe, expect, test } from "bun:test"

import { posthogHosts } from "../../../../../web/next/src/lib/posthog"
import { forwardToPostHog } from "../../../../../web/next/src/lib/posthog-forward"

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

describe("forwardToPostHog", () => {
  // WHY: the headers Vercel adds to a Function's request, some of them credentials, which must stay on this side
  const platformHeaders = [
    "forwarded",
    "x-forwarded-host",
    "x-invocation-id",
    "x-matched-path",
    "x-vercel-deployment-url",
    "x-vercel-forwarded-for",
    "x-vercel-id",
    "x-vercel-ip-country",
    "x-vercel-ja4-digest",
    "x-vercel-oidc-token",
    "x-vercel-proxied-for",
    "x-vercel-proxy-signature",
    "x-vercel-proxy-signature-ts",
    "x-vercel-sc-headers",
    "x-vercel-sc-host",
  ]
  const seen: { body: string; headers: Headers; method: string; url: string }[] = []
  const echo = Bun.serve({
    fetch: async (request) => {
      seen.push({
        body: await request.text(),
        headers: request.headers,
        method: request.method,
        url: request.url,
      })
      return new Response("from upstream", {
        headers: {
          "content-type": "text/plain",
          "set-cookie": "upstream=made-up; Path=/",
          "x-upstream": "yes",
        },
        status: 202,
      })
    },
    hostname: "127.0.0.1",
    port: 0,
  })
  afterAll(() => echo.stop(true))
  const host = `http://127.0.0.1:${echo.port}`
  const { rewriteRequestPath, upstream: map } = posthogHosts({
    NEXT_PUBLIC_POSTHOG_HOST: host,
    NEXT_PUBLIC_POSTHOG_PROXY: "true",
  })
  const send = async (path: string, init: RequestInit = {}) => {
    seen.length = 0
    const response = await forwardToPostHog(
      new Request(`https://app.example.com${path}`, init),
      map!,
    )
    return { response, upstream: seen[0] }
  }

  test("forwards an event with only the headers PostHog reads, body and content type unchanged", async () => {
    const body = JSON.stringify({ event: "$pageview", properties: { distinct_id: "made-up" } })
    const { response, upstream } = await send("/ingest/i-v0-e?ip=0&ver=1", {
      body,
      headers: {
        authorization: "Bearer fake456",
        "content-type": "application/json",
        cookie: "better-auth.session_token=fake123",
        "user-agent": "made-up-agent",
        "x-forwarded-for": "203.0.113.7",
        "x-made-up": "fake789",
        ...Object.fromEntries(platformHeaders.map((name) => [name, "made-up"])),
      },
      method: "POST",
    })
    expect(upstream.url).toBe(`${host}/i/v0/e/?ip=0&ver=1`)
    expect(upstream.method).toBe("POST")
    expect(upstream.body).toBe(body)
    expect(upstream.headers.get("content-type")).toBe("application/json")
    expect(upstream.headers.get("user-agent")).toBe("made-up-agent")
    expect(upstream.headers.get("x-forwarded-for")).toBe("203.0.113.7")
    for (const name of ["authorization", "cookie", "x-made-up", ...platformHeaders]) {
      expect(upstream.headers.get(name)).toBeNull()
    }
    expect(response.status).toBe(202)
    expect(response.headers.get("x-upstream")).toBe("yes")
    expect(response.headers.get("set-cookie")).toBeNull()
    expect(await response.text()).toBe("from upstream")
  })

  test("sends each /ingest path to the host PostHog serves it from, trailing slash kept", async () => {
    for (const [path, target] of [
      ["/ingest/flags/?v=2", "/flags/?v=2"],
      ["/ingest/e/", "/e/"],
      ["/ingest/static/array.js", "/static/array.js"],
      ["/ingest/array/phc_test/config", "/array/phc_test/config"],
      [
        "/ingest/assets/1.458.0/dead-clicks-autocapture",
        "/static/1.458.0/dead-clicks-autocapture.js",
      ],
    ]) {
      const { upstream } = await send(path, {
        headers: { cookie: "better-auth.session_token=fake123" },
      })
      expect(upstream.url).toBe(`${host}${target}`)
      expect(upstream.headers.get("cookie")).toBeNull()
    }
  })

  test("the client's rewritten event and add-on paths reach PostHog's own paths", async () => {
    for (const [path, blocked] of [
      ["/i/v0/e/", "/i/v0/e/"],
      ["/static/1.458.0/posthog-recorder.js", "posthog-recorder.js"],
    ]) {
      const sent = rewriteRequestPath!(new URL(`https://app.example.com/ingest${path}`)).pathname
      expect(sent).not.toContain(blocked)
      const { upstream } = await send(sent)
      expect(upstream.url).toBe(`${host}${path}`)
    }
  })

  test("a cloud host sends scripts and config to the region's assets host", async () => {
    const { upstream: cloud } = posthogHosts({
      NEXT_PUBLIC_POSTHOG_HOST: "https://us.i.posthog.com",
      NEXT_PUBLIC_POSTHOG_PROXY: "true",
    })
    const urls: string[] = []
    const realFetch = globalThis.fetch
    globalThis.fetch = (async (input: string) => {
      urls.push(input)
      return new Response(null, { status: 204 })
    }) as typeof fetch
    try {
      for (const path of [
        "/ingest/static/array.js",
        "/ingest/array/phc_test/config",
        "/ingest/assets/1.458.0/surveys",
        "/ingest/i-v0-e",
        "/ingest/flags/",
      ]) {
        await forwardToPostHog(new Request(`https://app.example.com${path}`), cloud!)
      }
    } finally {
      globalThis.fetch = realFetch
    }
    expect(urls).toEqual([
      "https://us-assets.i.posthog.com/static/array.js",
      "https://us-assets.i.posthog.com/array/phc_test/config",
      "https://us-assets.i.posthog.com/static/1.458.0/surveys.js",
      "https://us.i.posthog.com/i/v0/e/",
      "https://us.i.posthog.com/flags/",
    ])
  })
})
