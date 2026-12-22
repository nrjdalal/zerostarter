type Node = { [key: string]: any; type: string }

const DECLARATIONS = new Set([
  "ClassDeclaration",
  "FunctionDeclaration",
  "TSEnumDeclaration",
  "TSInterfaceDeclaration",
  "TSTypeAliasDeclaration",
])

const declares = (node: Node, name: string) =>
  node.type === "VariableDeclaration"
    ? node.declarations.some((d: Node) => d.id.type === "Identifier" && d.id.name === name)
    : DECLARATIONS.has(node.type) && node.id?.name === name

type Context = { report: (report: { message: string; node: Node }) => void }

const nameOf = (node: Node, computed: boolean) =>
  node.type === "Literal" ? node.value : computed ? undefined : node.name

const isErrorType = (node: Node) =>
  node.value === "error" ||
  (node.type === "TemplateLiteral" &&
    node.expressions.length === 0 &&
    node.quasis[0].value.cooked === "error")

const COPY = "Something went wrong"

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
    "no-error-copy": {
      create: (context: Context) => {
        const check = (node: Node) => {
          if (typeof node.value === "string" && node.value.includes(COPY))
            context.report({ message: "Show the failure line through ErrorState.", node })
        }
        return {
          JSXText: check,
          Literal: check,
          TemplateElement: (node: Node) => check({ ...node, value: node.value.cooked }),
        }
      },
      meta: { type: "suggestion" },
    },
    "no-error-toast": {
      create: (context: Context) => ({
        CallExpression: (node: Node) => {
          const { callee } = node
          if (
            callee.type !== "MemberExpression" ||
            callee.object.name !== "toast" ||
            nameOf(callee.property, callee.computed) !== "add"
          )
            return
          const [options] = node.arguments
          if (options?.type !== "ObjectExpression") return
          const isError = options.properties.some(
            (p: Node) =>
              p.type === "Property" && nameOf(p.key, p.computed) === "type" && isErrorType(p.value),
          )
          if (isError)
            context.report({
              message: "Show an error toast through toastError(error, fallback).",
              node,
            })
        },
      }),
      meta: { type: "suggestion" },
    },
  },
}

export default plugin
