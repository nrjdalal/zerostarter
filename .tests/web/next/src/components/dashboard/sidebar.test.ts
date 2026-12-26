import { afterAll, beforeEach, describe, expect, spyOn, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

process.env.SKIP_ENV_VALIDATION = "true"

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register({ url: "http://localhost:3000" })

const source = await Bun.file(fromRoot("web/next/src/components/dashboard/sidebar.tsx")).text()

test("the sidebar imports none of the create-organization dialog's form code", () => {
  for (const mod of [
    "@/components/ui/dialog",
    "@/components/form/form",
    "@/lib/zod",
    "@tanstack/react-form",
  ])
    expect(source.includes(`from "${mod}"`)).toBe(false)
})

describe("org switcher's saved org", () => {
  test("clears a saved org the user no longer belongs to, so the dashboard stops restoring it", () => {
    const clear = source.slice(source.indexOf("const clearStaleLastOrgId"))
    expect(clear).toContain("orgs.some((org) => org.id === saved)")
    expect(clear).toContain("max-age=0")
  })

  test("runs the check through useQuery once the org list loads, with no effect", () => {
    const switcher = source.slice(source.indexOf("export const OrgSwitcher = () =>"))
    expect(switcher).toContain("clearStaleLastOrgId(session.user.id, orgs)")
    expect(switcher).toContain("enabled: !!session?.user.id && !!orgs")
    expect(source).not.toContain("useEffect")
  })
})

test("the org switcher's loading state is a bare Spinner named Loading organization, read once", () => {
  const switcher = source.slice(source.indexOf("export const OrgSwitcher = () =>"))
  expect(switcher).not.toContain('isOrgLoading ? ""')
  expect(switcher).toContain(
    'isOrgLoading ? (\n            <Spinner aria-label="Loading organization" />\n',
  )
  expect(switcher).not.toContain("sr-only")
})

const org = (id: string) => ({ id, name: `Org ${id}`, slug: `org-${id}` })

const USER = { id: "user-1", name: "Agent", email: "agent@local.host" }

// WHY: `row` is the session's own row and `cookie` is the copy that answers for it for up to 5 minutes.
let cookie: string | null = null
let joined: ReturnType<typeof org>[] = []
let refused = ""
let row: string | null = null
let sent: string[] = []
let slow = ""
// WHY: a held path answers what it read as the request came in, once the test lets it go, so a test picks the moment a late answer lands.
const held = new Map<string, Promise<void>>()
const hold = (path: string) => {
  const { promise, resolve } = Promise.withResolvers<void>()
  held.set(path, promise)
  return () => {
    if (held.get(path) === promise) held.delete(path)
    resolve()
  }
}
// WHY: each switch stamps the session's row, so a switch away and back never reads as the session from before it.
let updatedAt = 0
// WHY: the one that another tab makes active just after this tab's own switch is answered.
let next = ""

const answers: Record<string, (request: { body: any; url: URL }) => Response> = {
  "get-session": ({ url }) => {
    if (url.searchParams.get("disableCookieCache")) cookie = row
    const session = {
      id: "session-1",
      activeOrganizationId: cookie,
      updatedAt: new Date(updatedAt),
    }
    return Response.json({ session, user: USER })
  },
  "organization/create": ({ body }) => {
    joined = [...joined, { ...org("new"), name: body.name }]
    row = "new"
    return Response.json(joined.at(-1))
  },
  "organization/get-full-organization": ({ url }) => {
    const asked = url.searchParams.get("organizationId") ?? cookie
    const found = joined.find(({ id }) => id === asked)
    if (asked && !found) {
      row = null
      return Response.json({ message: "no" }, { status: 403 })
    }
    return Response.json(found ?? null)
  },
  "organization/list": () => Response.json(joined.slice(0, 100)),
  "organization/set-active": ({ body }) => {
    row = body.organizationId
    return Response.json(joined.find(({ id }) => id === row))
  },
}

// WHY: the auth client reads the session again 10 ms after a switch, so an answer takes longer than that for a late one to show.
const ANSWER_MS = 25
let inFlight = 0

// WHY: the auth client keeps the `fetch` it finds as it loads, so the fake one stands in before the sidebar's import.
const fetch = spyOn(globalThis, "fetch").mockImplementation(
  Object.assign(
    async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input))
      const path = url.pathname.replace("/api/auth/", "")
      sent.push(path)
      const body = init?.body && JSON.parse(String(init.body))
      const answer =
        path === refused
          ? Response.json({ message: "no" }, { status: 500 })
          : answers[path]!({ body, url })
      inFlight++
      await Promise.all([Bun.sleep(path === slow ? ANSWER_MS * 6 : ANSWER_MS), held.get(path)])
      inFlight--
      init?.signal?.throwIfAborted()
      // WHY: a browser holds the new cookie only once the answer is in, so a read sent before that still names the old one.
      if (path === "organization/set-active" && answer.ok) {
        cookie = body.organizationId
        updatedAt++
        if (next) {
          cookie = row = next
          updatedAt++
        }
      }
      return answer
    },
    { preconnect: globalThis.fetch.preconnect },
  ),
)

const { createElement } = await import(web.resolve("react"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { flushSync } = await import(web.resolve("react-dom"))
// WHY: the hook imports the ESM build, and the context lives per build, so the provider comes from the same one.
const { QueryClient, QueryClientProvider } = await import(
  Bun.resolveSync("@tanstack/react-query", fromRoot("web/next"))
)
const { SidebarProvider } = await import("../../../../../../web/next/src/components/ui/sidebar")
const { authClient } = await import("../../../../../../web/next/src/lib/auth/client")
const { OrgSwitcher } = await import("../../../../../../web/next/src/components/dashboard/sidebar")

const until = async (done: () => unknown) => {
  while (!done()) await Bun.sleep(1)
}

// WHY: a read can start 10 ms after the last one ends, so the page has settled once nothing is on its way for 40 turns in a row.
const settle = async () => {
  for (let quiet = 0; quiet < 40; quiet++) {
    await Bun.sleep(1)
    if (inFlight) quiet = 0
  }
}

beforeEach(() => {
  cookie = row = null
  joined = []
  next = refused = slow = ""
  held.clear()
  document.cookie = `last-active-org_${USER.id}=; path=/; max-age=0`
})

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  fetch.mockRestore()
  await GlobalRegistrator.unregister()
})

const LOADING = "(loading)"

const withSwitcher = async (
  step: (page: { press: (label: string) => Promise<void>; seen: string[] }) => Promise<void>,
) => {
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const seen: string[] = []
  const look = () => {
    const name = host.querySelector("button .font-medium")
    if (!name) return
    const now = name.querySelector("[aria-label='Loading organization']")
      ? LOADING
      : name.textContent
    if (seen.at(-1) !== now) seen.push(now)
  }
  const watch = setInterval(look, 1)
  const press = async (label: string) => {
    const find = () =>
      [...document.querySelectorAll<HTMLElement>("button, [role=menuitem]")].find(
        ({ textContent }) => textContent.includes(label),
      )
    await until(find)
    find()!.click()
  }
  // WHY: the auth client's stores outlive a page by a second, so each page empties them and has the ones still up read again.
  sent = []
  const { atoms, notify } = authClient.$store
  for (const store of [atoms.activeOrganization, atoms.listOrganizations, atoms.session])
    store!.set({ ...store!.value, data: null, error: null, isPending: true, isRefetching: false })
  for (const signal of ["$activeOrgSignal", "$listOrg", "$sessionSignal"]) notify(signal)
  flushSync(() =>
    root.render(
      createElement(
        QueryClientProvider,
        { client },
        createElement(SidebarProvider, null, createElement(OrgSwitcher)),
      ),
    ),
  )
  try {
    await settle()
    await step({ press, seen })
  } finally {
    clearInterval(watch)
    flushSync(() => root.unmount())
    client.clear()
    host.remove()
  }
}

describe("org switcher's name", () => {
  test.each([
    { name: "before the second is through", during: true },
    { name: "just after the second is through", during: false },
  ])(
    "two switches in a row never show the first again when its read lands $name",
    async ({ during }) => {
      joined = [org("a"), org("b"), org("c")]
      cookie = row = "a"
      await withSwitcher(async ({ press, seen }) => {
        const landFirstRead = hold("get-session")
        sent = []
        await press("Org a")
        await press("Org b")
        await until(() => sent.includes("get-session"))
        await until(() => seen.at(-1) === "Org b")
        held.delete("get-session")
        const endSecondSwitch = hold("organization/set-active")
        await press("Org b")
        await press("Org c")
        await until(() => sent.length === 3)
        if (during) {
          landFirstRead()
          await until(() => inFlight === 1)
          await Bun.sleep(5)
          endSecondSwitch()
        } else {
          endSecondSwitch()
          await until(() => seen.at(-1) === "Org c")
          landFirstRead()
        }
        await settle()
        expect(seen).toEqual([LOADING, "Org a", LOADING, "Org b", LOADING, "Org c"])
        const each = ["organization/set-active", "get-session"]
        expect(sent).toEqual([...each, ...each])
      })
    },
  )

  test("with none active it says so at once, though the list is still on its way", async () => {
    slow = "organization/list"
    const stillOnTheWay = until(() =>
      document.body.textContent.includes("Select Organization"),
    ).then(() => inFlight)
    await withSwitcher(async () => {
      expect(await stillOnTheWay).toBe(1)
    })
  })

  test("a session slower than the list keeps it loading until the name is there", async () => {
    joined = [org("a")]
    cookie = row = "a"
    slow = "get-session"
    await withSwitcher(async ({ seen }) => {
      expect(seen).toEqual([LOADING, "Org a"])
    })
  })

  test("a switch shows the new one when the read after it fails", async () => {
    joined = [org("a"), org("b")]
    cookie = row = "a"
    await withSwitcher(async ({ press, seen }) => {
      refused = "get-session"
      await press("Org a")
      await press("Org b")
      await settle()
      expect(seen).toEqual([LOADING, "Org a", LOADING, "Org b"])
    })
  })

  test("a refused switch keeps the old one", async () => {
    joined = [org("a"), org("b")]
    cookie = row = "a"
    refused = "organization/set-active"
    await withSwitcher(async ({ press, seen }) => {
      await press("Org a")
      await press("Org b")
      await settle()
      expect(seen).toEqual([LOADING, "Org a", LOADING, "Org a"])
    })
  })

  test("a switch back in another tab shows, though this tab has not read its own switch yet", async () => {
    joined = [org("a"), org("b")]
    cookie = row = "a"
    await withSwitcher(async ({ press, seen }) => {
      sent = []
      next = "a"
      await press("Org a")
      await press("Org b")
      await settle()
      expect(sent).toEqual(["organization/set-active", "get-session"])
      expect(seen.at(-1)).toBe("Org a")
    })
  })

  test("a later switch in another tab shows on the next read of the session", async () => {
    joined = [org("a"), org("b")]
    cookie = row = "a"
    await withSwitcher(async ({ press, seen }) => {
      await press("Org a")
      await press("Org b")
      await settle()
      expect(seen.at(-1)).toBe("Org b")
      cookie = row = "a"
      updatedAt++
      await authClient.$store.atoms.session!.get().refetch()
      await settle()
      expect(seen.at(-1)).toBe("Org a")
    })
  })

  const failed = "Can't load your organizations. Reload the page."
  test.each([
    { name: "loads until a slow list has the new one's name", late: "organization/list" },
    { name: "shows the new one though another tab's switch lands meanwhile", elsewhere: "b" },
    {
      name: "gives way to a later switch in another tab",
      late: "organization/list",
      later: "b",
      shown: "Org b",
    },
    {
      name: "never shows the old one again when a read from before it lands late",
      early: true,
      late: "organization/set-active",
    },
    { name: "says so when the list fails", refuse: "organization/list", shown: failed },
  ])(
    "a create $name, with no whole organization",
    async ({
      early = false,
      elsewhere = "",
      late = "",
      later = "",
      refuse = "",
      shown = "Acme",
    }) => {
      joined = [org("a"), org("b")]
      cookie = row = "a"
      await withSwitcher(async ({ press, seen }) => {
        await press("Org a")
        await press("Create organization")
        const find = () => document.querySelector<HTMLInputElement>("#create-org input")
        await until(find)
        // WHY: React replaces `value` on the input itself and skips an event whose value it already set, so the prototype's setter types it.
        const { set } = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!
        set!.call(find(), "Acme")
        find()!.dispatchEvent(new Event("input", { bubbles: true }))
        next = later
        refused = refuse
        slow = late
        sent = []
        if (elsewhere) {
          cookie = row = elsewhere
          updatedAt++
          void authClient.$store.atoms.session!.get().refetch()
        }
        const landFirstRead = early && hold("get-session")
        document
          .querySelector("#create-org")!
          .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
        await until(() => cookie === (later || "new"))
        if (landFirstRead) landFirstRead()
        await settle()
        expect(seen).toEqual([LOADING, "Org a", LOADING, shown])
        expect(sent).not.toContain("organization/get-full-organization")
      })
    },
  )

  test("a restored one shows though the session's cookie is older than the restore", async () => {
    joined = [org("a"), org("b")]
    row = "b"
    document.cookie = `last-active-org_${USER.id}=b; path=/`
    await withSwitcher(async ({ seen }) => {
      expect(seen).toEqual([LOADING, "Org b"])
      expect(sent).not.toContain("organization/get-full-organization")
    })
  })

  test("a slow list keeps it loading until the name is there and asks for no whole organization", async () => {
    joined = [org("a")]
    cookie = row = "a"
    slow = "organization/list"
    await withSwitcher(async ({ seen }) => {
      expect(seen).toEqual([LOADING, "Org a"])
      expect(sent.toSorted()).toEqual(["get-session", "organization/list"])
    })
  })

  test("a list that fails says so and asks for no whole organization", async () => {
    joined = [org("a")]
    cookie = row = "a"
    refused = "organization/list"
    await withSwitcher(async ({ seen }) => {
      expect(seen).toEqual([LOADING, failed])
      expect(sent.toSorted()).toEqual(["get-session", "organization/list"])
    })
  })

  test("one the person has left shows no name, and the session lets go of it", async () => {
    joined = [org("a")]
    cookie = row = "left"
    await withSwitcher(async ({ seen }) => {
      expect(seen).toEqual([LOADING, "Select Organization"])
      expect(row).toBeNull()
    })
  })

  test("one past the 100 the list holds still shows its name", async () => {
    joined = Array.from({ length: 101 }, (_, index) => org(String(index)))
    cookie = row = "100"
    await withSwitcher(async ({ seen }) => {
      expect(seen).toEqual([LOADING, "Org 100"])
      sent = []
      window.dispatchEvent(new Event("visibilitychange"))
      await settle()
      expect(seen).toEqual([LOADING, "Org 100"])
      expect(sent).not.toContain("organization/get-full-organization")
    })
  })
})

test("the Documentation link predicts its prefetch, so a dashboard page loads no docs code before that", () => {
  const footer = source.slice(source.indexOf("export const DashboardFooter = ("))
  expect(footer).toContain('render={<ForesightLink href={"/docs" as Route} onClick={close} />}')
})
