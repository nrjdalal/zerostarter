import type { Item, Node, Root } from "fumadocs-core/page-tree"

const leanPage = ({ name, type, url }: Item): Item => ({ name, type, url })

const leanNode = (node: Node): Node => {
  if (node.type === "separator") return node
  if (node.type === "page") return leanPage(node)
  const { $ref: _ref, description: _description, ...folder } = node
  return {
    ...folder,
    children: node.children.map(leanNode),
    ...(node.index && { index: leanPage(node.index) }),
  }
}

// WHY: every page carries this tree, which only the breadcrumb and the mobile contents title read, so it holds names and urls.
export const leanTree = (tree: Root): Root => ({ ...tree, children: tree.children.map(leanNode) })
