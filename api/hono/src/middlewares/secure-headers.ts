import { Hono } from "hono"
import { secureHeaders } from "hono/secure-headers"

export const securityHeaders = secureHeaders({
  contentSecurityPolicyReportOnly: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
  overwrite: false,
  permissionsPolicy: { camera: [], geolocation: [], microphone: [] },
  strictTransportSecurity: false,
  xFrameOptions: "DENY",
})

const sample = await new Hono()
  .use(securityHeaders)
  .get("/", (c) => c.body(null))
  .request("/")

export const securityHeaderMap: Record<string, string> = Object.fromEntries(sample.headers)
