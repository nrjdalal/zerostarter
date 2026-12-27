import { site } from "@packages/config/site"
import type { Context } from "hono"
import { html, raw } from "hono/html"

// Inlined from @scalar/api-reference 1.89.0, listed in packages/scripts/src/pins.json, which `bun run sync:deps` reads to name a newer Scalar: move both together (https://www.jsdelivr.com/package/npm/@scalar/api-reference).
const SCALAR_ESM_URL = "https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.89.0/esm.js"

const config = {
  _integration: "hono",
  defaultOpenAllTags: true,
  expandAllResponses: true,
  url: "/api/openapi.json",
}

// Copied from @scalar/hono-api-reference 0.12.34: the dark theme it shipped (MIT, Copyright (c) 2023-present Scalar), kept so the page looks as it did; listed in packages/scripts/src/pins.json.
const darkTheme = `
:where(:root:not(:has([data-scalar-registered-theme]))) .dark-mode {
  --scalar-color-1: rgba(255, 255, 245, .86);
  --scalar-color-2: rgba(255, 255, 245, .6);
  --scalar-color-3: rgba(255, 255, 245, .38);
  --scalar-color-disabled: rgba(255, 255, 245, .25);
  --scalar-color-ghost: rgba(255, 255, 245, .25);
  --scalar-color-accent: #e36002;
  --scalar-background-1: #1e1e20;
  --scalar-background-2: #2a2a2a;
  --scalar-background-3: #505053;
  --scalar-background-4: rgba(255, 255, 255, 0.06);
  --scalar-background-accent: #e360021f;
  --scalar-border-color: rgba(255, 255, 255, 0.1);
  --scalar-scrollbar-color: rgba(255, 255, 255, 0.24);
  --scalar-scrollbar-color-active: rgba(255, 255, 255, 0.48);
  --scalar-backdrop-brightness: 0.5;
  --scalar-shadow-1: 0 1px 3px 0 rgb(0, 0, 0, 0.1);
  --scalar-shadow-2: rgba(15, 15, 15, 0.2) 0px 3px 6px, rgba(15, 15, 15, 0.4) 0px 9px 24px, 0 0 0 1px rgba(255, 255, 255, 0.1);
  --scalar-button-1: #f6f6f6;
  --scalar-button-1-color: #000;
  --scalar-button-1-hover: #e7e7e7;
  --scalar-color-green: #3dd68c;
  --scalar-color-red: #f66f81;
  --scalar-color-yellow: #f9b44e;
  --scalar-color-blue: #788beb;
  --scalar-color-orange: #ff8d4d;
  --scalar-color-purple: #b191f9;
}
:where(:root:not(:has([data-scalar-registered-theme]))) .dark-mode .sidebar {
  --scalar-sidebar-background-1: #161618;
  --scalar-sidebar-item-hover-color: var(--scalar-color-accent);
  --scalar-sidebar-item-hover-background: transparent;
  --scalar-sidebar-item-active-background: transparent;
  --scalar-sidebar-border-color: transparent;
  --scalar-sidebar-color-1: var(--scalar-color-1);
  --scalar-sidebar-color-2: var(--scalar-color-2);
  --scalar-sidebar-color-active: var(--scalar-color-accent);
  --scalar-sidebar-search-background: #252529;
  --scalar-sidebar-search-border-color: transparent;
  --scalar-sidebar-search-color: var(--scalar-color-3);
}
`

const page = html`<!doctype html>
  <html>
    <head>
      <title>API Reference | ${site.name}</title>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <style>
        ${raw(darkTheme)}
      </style>
    </head>
    <body>
      <div id="app"></div>
      <script type="module">
        import { createApiReference } from "${raw(SCALAR_ESM_URL)}"
        createApiReference("#app", ${raw(JSON.stringify(config))})
      </script>
    </body>
  </html>`

const inlineModule = String(page).match(/<script type="module">([\s\S]*?)<\/script>/)?.[1] ?? ""
const inlineModuleHash = new Bun.CryptoHasher("sha256").update(inlineModule).digest("base64")

const apiReferencePolicy = [
  "base-uri 'none'",
  "connect-src 'self'",
  "default-src 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
  "img-src 'self'",
  `script-src 'sha256-${inlineModuleHash}' https://cdn.jsdelivr.net`,
  "style-src 'self' 'unsafe-inline'",
].join("; ")

export const apiReference = (c: Context) => {
  c.header("Content-Security-Policy-Report-Only", apiReferencePolicy)
  return c.html(page)
}

type Property = { example?: unknown }
type Operation = {
  parameters?: { in: string; name: string; schema?: Property }[]
  "x-codeSamples"?: unknown
  requestBody?: {
    content?: {
      "application/json"?: {
        schema?: { properties?: Record<string, Property>; required?: string[] }
      }
    }
  }
}

export const codeSamples = (call: string) => [
  {
    label: "hono/client",
    lang: "typescript",
    source: `import { apiClient, unwrap } from "@/lib/api/client"\n\n${call}`,
  },
]

// WHY: builds each operation's hono/client sample from its path, method and the examples on its query parameters and required body fields, so a route never hand-writes one; an operation that brings its own keeps it.
export const addCodeSamples = (spec: { paths?: Record<string, Record<string, unknown>> }) => {
  for (const [path, methods] of Object.entries(spec.paths ?? {})) {
    for (const [method, value] of Object.entries(methods)) {
      const operation = value as Operation
      if (operation["x-codeSamples"]) continue
      const schema = operation.requestBody?.content?.["application/json"]?.schema
      const json = Object.entries(schema?.properties ?? {})
        .filter(([key]) => schema?.required?.includes(key))
        .map(([key, property]) => `${key}: ${JSON.stringify(property.example)}`)
      const queries = (operation.parameters ?? []).filter((parameter) => parameter.in === "query")
      const query = queries
        .filter((parameter) => parameter.schema?.example !== undefined)
        .map(
          (parameter) => `${parameter.name}: ${JSON.stringify(String(parameter.schema?.example))}`,
        )
      const parts = [
        ...(queries.length ? [`query: { ${query.join(", ")} }`] : []),
        ...(json.length ? [`json: { ${json.join(", ")} }`] : []),
      ]
      const input = parts.length ? `{ ${parts.join(", ")} }` : ""
      const segments = path
        .replace(/^\/api/, "")
        .split("/")
        .slice(1)
        .map((segment) =>
          /^[A-Za-z_$][\w$]*$/.test(segment) ? `.${segment}` : `[${JSON.stringify(segment)}]`,
        )
      const call = `apiClient${segments.join("")}.$${method}(${input})`
      operation["x-codeSamples"] = codeSamples(`const { data, error } = await unwrap(${call})`)
    }
  }
}
