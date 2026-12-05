import { describe, expect, test } from "bun:test"

import { Glob } from "bun"

const web = new URL("../../../../../../web/next/src/", import.meta.url).pathname
const wrapper = await Bun.file(`${web}components/ui/dropdown-menu.tsx`).text()

// WHY: UI SDK's MenuItem runs onSelect for a pointer and for Enter or Space; onClick fires on the pointer alone.
const itemsWithOnClick = async () => {
  const hits: string[] = []
  for await (const rel of new Glob("**/*.tsx").scan(web)) {
    const source = await Bun.file(`${web}${rel}`).text()
    for (const item of source.match(/<DropdownMenuItem\b(?:=>|[^>])*>/g) ?? [])
      if (/\sonClick=/.test(item)) hits.push(rel)
  }
  return hits
}

describe("DropdownMenuItem", () => {
  test("no caller passes onClick, so Enter and Space run the action too", async () => {
    expect(await itemsWithOnClick()).toEqual([])
  })

  test("the wrapper's props leave out onClick, so check-types refuses a new one", () => {
    expect(wrapper).toMatch(
      /function DropdownMenuItem\([\s\S]*?Omit<\s*React\.ComponentProps<typeof MenuPrimitive\.MenuItem>,\s*"onClick"\s*>/,
    )
  })
})
