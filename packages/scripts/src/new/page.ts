import type { Output, Template } from "../new"

export const consolePage = ({
  description,
  icon,
  kebab,
  table,
  title,
}: {
  description: string
  icon: string
  kebab: string
  table?: string
  title: string
}): Output => ({
  edits: [
    {
      item: `  {
    title: "${title}",
    nav: { group: "${title}", icon: ${icon} },
    path: "/console/${kebab}",
    role: "admin",
  },
`,
      path: "web/next/src/lib/routes.ts",
      pattern: /^(?= {2}\{ title: "Console")/gm,
      separator: "",
    },
    {
      item: icon,
      path: "web/next/src/lib/routes.ts",
      pattern: /Ri\w+(?=[\w\s,]*\} from "@remixicon\/react")/g,
      separator: ", ",
      shared: true,
    },
  ],
  files: [
    {
      path: `web/next/src/app/(console)/console/${kebab}/page.tsx`,
      text: `import { ACCESS_ROLE } from "@packages/auth/access"

${table ? `import { ${table} } from "@/app/(console)/console/${kebab}/components/data-table"\n` : ""}import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"
import { assertConsoleAccess, consoleMetadata } from "@/lib/auth/console"

// WHY: allowed to block, since the page awaits the session gate, and an authed area holds the current page until the next is ready rather than paint a fallback (design skill, Loading).
export const instant = false

export const generateMetadata = consoleMetadata(
  {
    title: "${title}",
    alternates: { canonical: "/console/${kebab}" },
  },
  ACCESS_ROLE,
)

const Page = async () => {
  await assertConsoleAccess(ACCESS_ROLE)
  return (
    <PageShell${table ? ' className="flex h-svh flex-col"' : ""}>
      <PageHeader title="${title}" description="${description}" />
${table ? `      <${table} />\n` : ""}    </PageShell>
  )
}

export default Page
`,
    },
  ],
})

export const page: Template = ({ kebab, title }) =>
  consolePage({ title, description: `${title}: a page to edit.`, icon: "RiFileLine", kebab })
