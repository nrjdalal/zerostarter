import { expect, test } from "bun:test"

import { leanTree } from "../../../../../web/next/src/lib/page-tree"

const page = (name: string) => ({
  name,
  $id: `${name}.mdx`,
  $ref: `${name}.mdx`,
  description: `About ${name}`,
  type: "page" as const,
  url: `/docs/${name}`,
})
const tree = {
  name: "Docs",
  $id: "root",
  $ref: { folder: "" },
  children: [
    page("one"),
    {
      name: "Guides",
      $ref: { folder: "guides" },
      children: [page("two")],
      description: "About guides",
      index: page("guides"),
      type: "folder" as const,
    },
    page("three"),
  ],
}

test("the tree each page carries holds names and urls alone", () => {
  const lean = (name: string) => ({ name, type: "page" as const, url: `/docs/${name}` })
  expect(leanTree(tree)).toEqual({
    name: "Docs",
    $id: "root",
    $ref: { folder: "" },
    children: [
      lean("one"),
      { name: "Guides", children: [lean("two")], index: lean("guides"), type: "folder" },
      lean("three"),
    ],
  })
  expect(tree.children[0]).toEqual(page("one"))
})
