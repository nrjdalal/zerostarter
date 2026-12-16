import { describe, expect, test } from "bun:test"

import { join } from "pathe"

import type { apiClient } from "@/lib/api/client"

import { scan } from "../../../../../glob"

const root = join(import.meta.dir, "../../../../../..")
const src = "web/next/src"

describe("web code reaches the api through lib/api/client", () => {
  test("no file outside lib/ builds an api url from config by hand", async () => {
    const found: string[] = []
    for await (const path of scan(`${src}/**/*.{ts,tsx}`, root)) {
      if (path.startsWith(`${src}/lib/`)) continue
      const text = await Bun.file(join(root, path)).text()
      if (/config\.api\.\w+[^`\n]*\}\/api\//.test(text)) found.push(path)
    }
    expect(found).toEqual([])
  })
})

// WHY: never called; check-types:tests compiles it, so a route whose input type goes any on the RPC client, or a client that loses AppType, fails the type check
export const rpcTypes = async (api: typeof apiClient) => {
  const body = <T>(res: Promise<{ json(): Promise<T> }>) => res.then((r) => r.json())

  const health: string = (await body(api.health.$get())).data.version
  const providers: string[] = (await body(api.auth.providers.$get())).data.providers
  const session: string = (await body(api.v1.session.$get())).data.token
  const user: string = (await body(api.v1.user.$get())).data.email

  const count: number = (await body(api.waitlist.$get())).data.count
  const joined: string = (await body(api.waitlist.$post({ json: { email: "a@b.co" } }))).data
    .message
  // @ts-expect-error the email is a string
  await api.waitlist.$post({ json: { email: 1 } })

  const users = (await body(api.v1.admin.users.$get({ query: { role: "admin", sort: "email" } })))
    .data
  const userIds: string[] = users.users.map((row) => row.id)
  // @ts-expect-error sort takes a listed column
  await api.v1.admin.users.$get({ query: { sort: "nope" } })
  const roles = await body(api.v1.admin.users.role.$patch({ json: { ids: [], role: "member" } }))
  // @ts-expect-error role takes a console role
  await api.v1.admin.users.role.$patch({ json: { ids: [], role: "nope" } })
  const bans = await body(api.v1.admin.users.status.$patch({ json: { banned: true, ids: [] } }))
  // @ts-expect-error banned is a boolean
  await api.v1.admin.users.status.$patch({ json: { banned: "yes", ids: [] } })

  const events = (await body(api.v1.admin.activity.$get({ query: { q: "ada" } }))).data.events
  // @ts-expect-error the query has no sort
  await api.v1.admin.activity.$get({ query: { sort: "createdAt" } })

  const rules = (await body(api.v1.admin.allowlist.$get({ query: { kind: "domain" } }))).data.rules
  // @ts-expect-error sort takes a listed column
  await api.v1.admin.allowlist.$get({ query: { sort: "nope" } })
  const rule = (await body(api.v1.admin.allowlist.$post({ json: { value: "@b.co" } }))).data.rule
  // @ts-expect-error the value is a string
  await api.v1.admin.allowlist.$post({ json: { value: 1 } })
  const removed = await body(api.v1.admin.allowlist.$delete({ json: { ids: [] } }))
  // @ts-expect-error ids is a list
  await api.v1.admin.allowlist.$delete({ json: { ids: "a" } })

  const signups = (await body(api.v1.admin.waitlist.$get({ query: { sort: "email" } }))).data
    .signups
  // @ts-expect-error sort takes a listed column
  await api.v1.admin.waitlist.$get({ query: { sort: "nope" } })
  const swept = await body(api.v1.admin.waitlist.$delete({ json: { ids: [] } }))
  // @ts-expect-error ids is a list
  await api.v1.admin.waitlist.$delete({ json: { ids: "a" } })

  const results = [roles, bans, removed, swept].map((res) => res.data.results.length)
  const ids: string[] = [...events, ...rules, ...signups, rule].map((row) => row.id)
  return [health, providers, session, user, count, joined, userIds, results, ids]
}
