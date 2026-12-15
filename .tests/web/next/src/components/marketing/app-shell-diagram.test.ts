import { expect, test } from "bun:test"

const diagram = () =>
  Bun.file(
    new URL(
      "../../../../../../web/next/src/components/marketing/app-shell-diagram.tsx",
      import.meta.url,
    ),
  ).text()

test("the diagram's text fades no further than the muted foreground token, which holds 4.5:1 on the background", async () => {
  expect(await diagram()).not.toMatch(/\btext-foreground\/([0-9]|[1-5]\d)\b/)
})
