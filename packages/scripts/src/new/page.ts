import type { Template } from "../new"

export const page: Template = ({ kebab, title }) => ({
  edits: [
    {
      item: `  {
    title: "${title}",
    nav: { group: "${title}", icon: RiFileLine },
    path: "/console/${kebab}",
    role: "admin",
  },
`,
      path: "web/next/src/lib/routes.ts",
      pattern: /(?<=^ {2}\},\n)(?=^ {2}\{ title: "Console")/gm,
      separator: "",
    },
    {
      item: "RiFileLine",
      path: "web/next/src/lib/routes.ts",
      pattern: /Ri\w+(?=[\w\s,]*\} from "@remixicon\/react")/g,
      separator: ", ",
    },
  ],
  files: [
    {
      path: `web/next/src/app/(console)/console/${kebab}/page.tsx`,
      text: `import { unused } from "@/lib/unused"
import { ACCESS_ROLE } from "@packages/auth/access"
import type { Metadata } from "next"

import { PageHeader } from "@/components/shell/page-header"
import { PageShell } from "@/components/shell/page-shell"
import { assertConsoleAccess } from "@/lib/auth/console"

// WHY: allowed to block, since the page awaits the session gate, and an authed area holds the current page until the next is ready rather than paint a fallback (design skill, Loading).
export const instant = false

export const metadata: Metadata = {
  title: "${title}",
  alternates: { canonical: "/console/${kebab}" },
}

const Page = async () => {
  await assertConsoleAccess(ACCESS_ROLE)
  return (
    <PageShell size="lg">
      <PageHeader title="${title}" description="${title}: a page to edit." />
    </PageShell>
  )
}

export default Page
`,
    },
  ],
})
