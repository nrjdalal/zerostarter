type Node = { [key: string]: any; type: string }

const DECLARATIONS = new Set([
  "ClassDeclaration",
  "FunctionDeclaration",
  "TSEnumDeclaration",
  "TSInterfaceDeclaration",
  "TSTypeAliasDeclaration",
])

export const declares = (node: Node, name: string) =>
  node.type === "VariableDeclaration"
    ? node.declarations.some((d: Node) => d.id.type === "Identifier" && d.id.name === name)
    : DECLARATIONS.has(node.type) && node.id?.name === name

const plugin = {
  meta: { name: "local" },
  rules: {
    "export-at-declaration": {
      create: (context: { report: (report: { message: string; node: Node }) => void }) => ({
        ExportNamedDeclaration: (node: Node) => {
          if (node.declaration || node.source) return
          const body: Node[] = node.parent.body
          for (const specifier of node.specifiers) {
            const name = specifier.local.name
            if (body.some((n) => declares(n, name)))
              context.report({
                message: `Export ${name} where it is declared, not in an export list.`,
                node: specifier,
              })
          }
        },
      }),
      meta: { type: "suggestion" },
    },
  },
}

export default plugin
