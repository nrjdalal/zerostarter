import { beforeEach, describe, expect, test } from "bun:test"

import { openDom, submit, waitFor } from "../../../../../dom"
import { fromRoot } from "../../../../../root"

const source = await Bun.file(fromRoot("web/next/src/components/dashboard/sidebar.tsx")).text()
const switcher = source.slice(source.indexOf("export const OrgSwitcher = ("))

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
    expect(switcher).toContain("clearStaleLastOrgId(session.user.id, orgs)")
    expect(switcher).toContain("enabled: !!session?.user.id && !!orgs")
    expect(source).not.toContain("useEffect")
  })
})

const org = (id: string) => ({ id, name: `Org ${id}`, slug: `org-${id}` })

const USER = { id: "user-1", name: "Agent", email: "agent@local.host" }

// WHY: `row` is the session's own row and `cookie` is the copy that answers for it for up to 5 minutes.
let cookie: string | null = null
let joined: ReturnType<typeof org>[] = []
let refused = ""
let row: string | null = null
let sent: string[] = []
let sessionId = ""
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
    if (!sessionId) return Response.json(null)
    if (url.searchParams.get("disableCookieCache")) cookie = row
    const session = {
      id: sessionId,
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

const { createElement, createRoot, flushSync, typeInto } = await openDom(async (href, init) => {
  const url = new URL(href)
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
})

// WHY: the hook imports the ESM build, and the context lives per build, so the provider comes from the same one.
const { QueryClient, QueryClientProvider } = await import(
  Bun.resolveSync("@tanstack/react-query", fromRoot("web/next"))
)
const { SidebarProvider } = await import("../../../../../../web/next/src/components/ui/sidebar")
const { authClient } = await import("../../../../../../web/next/src/lib/auth/client")
const { OrgSwitcher } = await import("../../../../../../web/next/src/components/dashboard/sidebar")
const { ORG_NAME_COOKIE, readOrgName, writeOrgName } =
  await import("../../../../../../web/next/src/lib/auth/org-name")

const savedName = () => {
  const pair = document.cookie.split("; ").find((one) => one.startsWith(`${ORG_NAME_COOKIE}=`))
  const value = pair && decodeURIComponent(pair.slice(ORG_NAME_COOKIE.length + 1))
  return readOrgName(value, { id: sessionId, activeOrganizationId: cookie })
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
  sessionId = "session-1"
  held.clear()
  document.cookie = `last-active-org_${USER.id}=; path=/; max-age=0`
  document.cookie = `${ORG_NAME_COOKIE}=; path=/; max-age=0`
})

const LOADING = "Loading organization"
const FAILED = "Can't load. Reload the page."

const withSwitcher = async (
  step: (page: { press: (label: string) => Promise<void>; seen: string[] }) => Promise<void>,
  saved?: ReturnType<typeof org>,
  again = false,
) => {
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const seen: string[] = []
  const look = () => {
    const name = host.querySelector("button .font-medium")
    if (!name) return
    const now = name.textContent
    if (seen.at(-1) !== now) seen.push(now)
  }
  const watch = setInterval(look, 1)
  const press = async (label: string) => {
    const find = () =>
      [...document.querySelectorAll<HTMLElement>("button, [role=menuitem]")].find(
        ({ textContent }) => textContent.includes(label),
      )
    await waitFor(find)
    find()!.click()
  }
  // WHY: the auth client's stores outlive a page by a second, so each page empties them and has the ones still up read again.
  sent = []
  const { atoms, notify } = authClient.$store
  if (!again) {
    for (const store of [atoms.activeOrganization, atoms.listOrganizations, atoms.session])
      store!.set({ ...store!.value, data: null, error: null, isPending: true, isRefetching: false })
    for (const signal of ["$activeOrgSignal", "$listOrg", "$sessionSignal"]) notify(signal)
  }
  flushSync(() =>
    root.render(
      createElement(
        QueryClientProvider,
        { client },
        createElement(SidebarProvider, null, createElement(OrgSwitcher, { saved })),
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

const typeNew = async (press: (label: string) => Promise<void>) => {
  await press("Org a")
  await press("Create organization")
  const find = () => document.querySelector<HTMLInputElement>("#create-org input")
  await waitFor(find)
  typeInto(find()!, "Acme")
}

const readSession = async () => {
  updatedAt++
  await authClient.$store.atoms.session!.get().refetch()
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
        await waitFor(() => sent.includes("get-session"))
        await waitFor(() => seen.at(-1) === "Org b")
        held.delete("get-session")
        const endSecondSwitch = hold("organization/set-active")
        await press("Org b")
        await press("Org c")
        await waitFor(() => sent.length === 3)
        if (during) {
          landFirstRead()
          await waitFor(() => inFlight === 1)
          await Bun.sleep(5)
          endSecondSwitch()
        } else {
          endSecondSwitch()
          await waitFor(() => seen.at(-1) === "Org c")
          landFirstRead()
        }
        await settle()
        expect(seen).toEqual([LOADING, "Org a", "Org b", "Org c"])
        const each = ["organization/set-active", "get-session"]
        expect(sent).toEqual([...each, ...each])
      })
    },
  )

  test("with none active it says so at once, though the list is still on its way", async () => {
    slow = "organization/list"
    const stillOnTheWay = waitFor(() =>
      document.body.textContent.includes("Select Organization"),
    ).then(() => inFlight)
    await withSwitcher(async () => {
      expect(await stillOnTheWay).toBe(1)
    })
  })

  test("a session slower than the list keeps it empty until the name is there", async () => {
    joined = [org("a")]
    cookie = row = "a"
    slow = "get-session"
    await withSwitcher(async ({ seen }) => {
      expect(seen).toEqual([LOADING, "Org a"])
    })
  })

  test("until a name is known it shows nothing at all, and a screen reader gets one label", async () => {
    joined = [org("a")]
    cookie = row = "a"
    slow = "organization/list"
    const name = () => document.querySelector("[data-slot=dropdown-menu-trigger] .font-medium")
    const empty = waitFor(() => name()?.textContent === LOADING).then(() => ({
      name: name()!.innerHTML,
      loaders: name()!.closest("button")!.querySelectorAll("[role=status], [data-slot=skeleton]")
        .length,
      slug: name()!.nextElementSibling!.innerHTML,
    }))
    await withSwitcher(async () => {
      expect(await empty).toEqual({
        name: `<span class="sr-only">${LOADING}</span>`,
        loaders: 0,
        slug: "",
      })
    })
  })

  test("a switch from none keeps saying so until the new one stands", async () => {
    joined = [org("a")]
    await withSwitcher(async ({ press, seen }) => {
      await press("Select Organization")
      await press("Org a")
      await settle()
      expect(seen).toEqual([LOADING, "Select Organization", "Org a"])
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
      expect(seen).toEqual([LOADING, "Org a", "Org b"])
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
      expect(seen).toEqual([LOADING, "Org a"])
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

  test.each([
    { name: "shows the new one's name while a slow list is read again", late: "organization/list" },
    {
      name: "shows the new one though another tab's switch lands meanwhile",
      between: ["Org b"],
      elsewhere: "b",
    },
    {
      name: "gives way to a later switch in another tab",
      between: ["Acme"],
      late: "organization/list",
      later: "b",
      shown: "Org b",
    },
    {
      name: "never shows the old one again when a read from before it lands late",
      early: true,
      late: "organization/set-active",
    },
    {
      name: "says so when the list fails",
      between: ["Acme"],
      refuse: "organization/list",
      shown: FAILED,
    },
  ])(
    "a create $name, with no whole organization",
    async ({
      between = [],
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
        await typeNew(press)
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
        submit(document.querySelector("#create-org"))
        await waitFor(() => cookie === (later || "new"))
        if (landFirstRead) landFirstRead()
        await settle()
        expect(seen).toEqual([LOADING, "Org a", ...between, shown])
        expect(sent).not.toContain("organization/get-full-organization")
      })
    },
  )

  test("a create past the 100 the list holds shows its name while it is read whole", async () => {
    joined = Array.from({ length: 101 }, (_, index) => org(String(index)))
    joined[0] = org("a")
    cookie = row = "a"
    await withSwitcher(async ({ press, seen }) => {
      await typeNew(press)
      submit(document.querySelector("#create-org"))
      await waitFor(() => cookie === "new")
      await settle()
      expect(sent).toContain("organization/get-full-organization")
      expect(seen).toEqual([LOADING, "Org a", "Acme"])
    })
  })

  test("a create stays empty while the session names the new one before its name is known", async () => {
    joined = [org("a")]
    cookie = row = "a"
    await withSwitcher(async ({ press, seen }) => {
      await typeNew(press)
      const endSwitch = hold("organization/set-active")
      const landList = hold("organization/list")
      submit(document.querySelector("#create-org"))
      await waitFor(() => sent.includes("organization/set-active"))
      cookie = "new"
      await readSession()
      await waitFor(() => seen.at(-1) !== "Org a")
      endSwitch()
      landList()
      await settle()
      expect(seen).toEqual([LOADING, "Org a", LOADING, "Acme"])
    })
  })

  test("a created one never shows again during a later switch", async () => {
    joined = [org("a")]
    cookie = row = "a"
    await withSwitcher(async ({ press, seen }) => {
      await typeNew(press)
      submit(document.querySelector("#create-org"))
      await waitFor(() => cookie === "new")
      await settle()
      cookie = row = null
      await readSession()
      await settle()
      await press("Select Organization")
      await press("Org a")
      await settle()
      const none = [LOADING, "Select Organization"]
      expect(seen).toEqual([LOADING, "Org a", "Acme", ...none, "Org a"])
    })
  })

  test("a restored one shows though the session's cookie is older than the restore", async () => {
    joined = [org("a"), org("b")]
    row = "b"
    document.cookie = `last-active-org_${USER.id}=b; path=/`
    await withSwitcher(async ({ seen }) => {
      expect(seen).toEqual([LOADING, "Org b"])
      expect(sent).not.toContain("organization/get-full-organization")
    })
  })

  test("a slow list keeps it empty until the name is there and asks for no whole organization", async () => {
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
      expect(seen).toEqual([LOADING, FAILED])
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

describe("org switcher's saved name", () => {
  test("a sidebar opened again after a log out in another tab saves no name", async () => {
    joined = [org("a")]
    cookie = row = "a"
    await withSwitcher(async () => {
      expect(savedName()).toEqual(org("a"))
    })
    // WHY: the auth client keeps listening for a second after the last sidebar has gone, and keeps what it read for longer.
    await Bun.sleep(1100)
    sessionId = ""
    slow = "get-session"
    const cleared = `${ORG_NAME_COOKIE}=; path=/; max-age=0`
    document.cookie = cleared
    await withSwitcher(
      async () => {
        expect(sent).toContain("get-session")
        expect(document.cookie).not.toContain(ORG_NAME_COOKIE)
      },
      undefined,
      true,
    )
  })

  const SESSION = { id: "session-1", expiresAt: new Date(Date.now() + 60_000) }

  test("shows at once and stays while the session and the list are on their way", async () => {
    joined = [org("a")]
    cookie = row = "a"
    slow = "organization/list"
    await withSwitcher(async ({ seen }) => {
      expect(seen).toEqual(["Org a"])
    }, org("a"))
  })

  test("gives way to a new name as soon as the list has it, and the new one is saved", async () => {
    joined = [{ ...org("a"), name: "Renamed" }]
    cookie = row = "a"
    writeOrgName(SESSION, org("a"))
    await withSwitcher(async ({ seen }) => {
      expect(seen).toEqual(["Org a", "Renamed"])
      expect(savedName()?.name).toBe("Renamed")
    }, org("a"))
  })

  test("gives way to the active one once the session names another", async () => {
    joined = [org("a"), org("b")]
    cookie = row = "b"
    slow = "organization/list"
    await withSwitcher(async ({ seen }) => {
      expect(seen).toEqual(["Org a", LOADING, "Org b"])
    }, org("a"))
  })

  test("is gone once the person has left the organization", async () => {
    joined = [org("b")]
    cookie = row = "a"
    writeOrgName(SESSION, org("a"))
    await withSwitcher(async ({ seen }) => {
      expect(seen).toEqual(["Org a", LOADING, "Select Organization"])
      expect(document.cookie).not.toContain(ORG_NAME_COOKIE)
    }, org("a"))
  })

  test.each([
    { name: "to a new name", list: [{ ...org("a"), name: "Renamed" }], shown: ["Renamed"] },
    {
      name: "to nothing when the person has left",
      list: [],
      shown: [LOADING, "Select Organization"],
    },
    { name: "to the error when it fails", refuse: "organization/list", shown: [LOADING, FAILED] },
  ])(
    "gives way $name as the list answers, though the session is still on its way",
    async ({ list = [], refuse = "", shown }) => {
      joined = [...list]
      cookie = row = "a"
      refused = refuse
      const landSession = hold("get-session")
      // WHY: what shows between the two answers has to stay long enough to be seen.
      void waitFor(() => sent.includes("organization/list") && inFlight === 1)
        .then(() => Bun.sleep(10))
        .then(landSession)
      await withSwitcher(async ({ seen }) => {
        expect(seen).toEqual(["Org a", ...shown])
      }, org("a"))
    },
  )

  test("never comes back once the list has failed, though the list is read again", async () => {
    joined = [org("a")]
    cookie = row = "a"
    refused = "organization/list"
    await withSwitcher(
      async ({ seen }) => {
        refused = ""
        await authClient.$store.atoms.listOrganizations!.get().refetch()
        await settle()
        expect(seen).toEqual(["Saved", FAILED, LOADING, "Org a"])
      },
      { ...org("a"), name: "Saved" },
    )
  })

  test("asks for no whole organization before the session names the active one", async () => {
    joined = [org("b")]
    cookie = row = "b"
    slow = "get-session"
    await withSwitcher(async ({ seen }) => {
      expect(seen).toEqual(["Org a", LOADING, "Org b"])
      expect(sent).not.toContain("organization/get-full-organization")
    }, org("a"))
  })

  test("never comes back in a tab whose person signed out elsewhere", async () => {
    joined = [org("a")]
    cookie = row = "a"
    await withSwitcher(async ({ seen }) => {
      const read = async () => {
        await authClient.$store.atoms.session!.get().refetch()
        await settle()
      }
      sessionId = ""
      await read()
      await read()
      expect(seen).toEqual(["Org a", "Select Organization"])
    }, org("a"))
  })

  test("is kept for the next load when the session's read fails", async () => {
    joined = [org("a")]
    cookie = row = "a"
    refused = "get-session"
    writeOrgName(SESSION, org("a"))
    await withSwitcher(async ({ seen }) => {
      expect(seen).toEqual(["Org a", "Select Organization"])
      expect(savedName()?.name).toBe("Org a")
    }, org("a"))
  })

  test.each([
    { name: "a new name", change: () => (joined = [{ ...org("a"), name: "Renamed" }]) },
    { name: "a new slug", change: () => (joined = [{ ...org("a"), slug: "renamed" }]) },
    { name: "a new session", change: () => (sessionId = "session-2") },
    {
      name: "a new organization of the same name and slug",
      change: () => {
        joined = [{ ...org("a"), id: "c" }]
        cookie = row = "c"
      },
    },
  ])("is saved again with $name read while the page is open", async ({ change }) => {
    joined = [org("a")]
    cookie = row = "a"
    await withSwitcher(async () => {
      expect(savedName()).toEqual(org("a"))
      change()
      const { listOrganizations, session } = authClient.$store.atoms
      await Promise.all([listOrganizations!.get().refetch(), session!.get().refetch()])
      await settle()
      expect(savedName()).toEqual(joined[0])
    })
  })

  test("gives way to the error when the list fails, and is kept for the next load", async () => {
    joined = [org("a")]
    cookie = row = "a"
    refused = "organization/list"
    writeOrgName(SESSION, org("a"))
    await withSwitcher(async ({ seen }) => {
      expect(seen).toEqual(["Org a", FAILED])
      expect(savedName()?.name).toBe("Org a")
    }, org("a"))
  })

  test("follows each switch, there and back", async () => {
    joined = [org("a"), org("b")]
    cookie = row = "a"
    await withSwitcher(async ({ press }) => {
      expect(savedName()?.name).toBe("Org a")
      for (const [from, to] of [
        ["Org a", "Org b"],
        ["Org b", "Org a"],
      ]) {
        await press(from)
        await press(to)
        await settle()
        expect(savedName()?.name).toBe(to)
      }
    })
  })
})

test("the Documentation link predicts its prefetch, so a dashboard page loads no docs code before that", () => {
  const footer = source.slice(source.indexOf("export const DashboardFooter = ("))
  expect(footer).toContain('render={<ForesightLink href={"/docs" as Route} onClick={close} />}')
})
