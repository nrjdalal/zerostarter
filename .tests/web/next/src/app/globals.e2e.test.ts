import { describe, expect, test } from "bun:test"

import { features } from "../../../../../packages/config/src/site"
import { routes } from "../../../../../web/next/src/lib/routes"
import { AGENT_EMAIL, enabled, WEB, withAgent } from "../../../../stack"
import { hydrated, openView, until } from "../../../../view"

const CONTROLS =
  "button, [role=button], [role=checkbox], [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], [role=option], [role=radio], [role=switch], [role=tab]"

// WHY: a disabled control keeps the arrow, and the sidebar's rail shows which way it resizes.
const ARROWS = `[...document.querySelectorAll(${JSON.stringify(CONTROLS)})]
  .filter((node) => node.checkVisibility() && !node.matches(":disabled, [aria-disabled=true], [data-sidebar=rail]"))
  .filter((node) => getComputedStyle(node).cursor !== "pointer")
  .map((node) => node.getAttribute("aria-label") || node.textContent || node.outerHTML)`

const button = (label: string) =>
  `[...document.querySelectorAll("button")].find((node) => node.textContent.includes(${JSON.stringify(label)}))`

const paths = routes.filter(({ feature }) => !feature || features[feature]).map(({ path }) => path)

describe.skipIf(!enabled)("web/next/src/app/globals.css", () => {
  test("every control that a click acts on shows the pointer", async () => {
    await withAgent(async (agent) => {
      await using view = await openView({ client: agent })
      const arrows: Record<string, string[]> = {}
      for (const path of paths) {
        await view.navigate(`${WEB}${path}`)
        // WHY: a table's rows, with their checkboxes and menus, come after its spinner.
        await view.evaluate(
          until(
            `document.querySelector("button")?.checkVisibility() && !document.querySelector("svg[role=status]")`,
          ),
        )
        arrows[path] = await view.evaluate<string[]>(ARROWS)
      }
      expect(arrows).toEqual(Object.fromEntries(paths.map((path) => [path, []])))

      for (const [path, label, item] of [
        ["/dashboard", AGENT_EMAIL, "[role=menuitem]"],
        ["/console/users", "Role", "[role=option]"],
      ]) {
        await view.navigate(`${WEB}${path}`)
        await view.evaluate(hydrated(button(label)))
        await view.evaluate(`${button(label)}.click()`)
        await view.evaluate(until(`document.querySelector("${item}")`))
        expect(await view.evaluate<string[]>(ARROWS)).toEqual([])
      }
    })
  })
})
