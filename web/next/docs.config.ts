import { site } from "@packages/config/site"

import type { DocsConfig } from "./src/lib/docs"

// Single source of truth for docs structure and metadata. Groups are ordered arrays; each item is a single-key record keyed by a page URL (value = metadata) or a subgroup label (value = nested items). Keys are literal URLs ("/docs" = the docs index).
// title/description are synced into each MDX's frontmatter by the web/next build/dev (packages/scripts/src/docs.ts); `label` overrides the sidebar label (defaults to title). Group name is independent of the page URL, so pages regroup without changing links.
const docsConfig = {
  console: {
    "Getting Started": [
      {
        "/console/docs": {
          description: "Internal documentation.",
          title: "Introduction",
        },
      },
    ],
  },
  // oxlint-disable-next-line sort-keys -- the docs sidebar shows its groups in this order, Get Started first
  docs: {
    "Get Started": [
      {
        "/docs": {
          description: site.description,
          title: "Introduction",
        },
      },
      {
        "/docs/getting-started/setup": {
          description: "Go from one command to a running, signed-in app, and where to go next.",
          title: "Quickstart",
        },
      },
      {
        "/docs/getting-started/architecture": {
          description:
            "The stack, and why each piece is here: one typed monorepo from Postgres to the DOM.",
          title: "Architecture",
        },
      },
      {
        "/docs/getting-started/project-structure": {
          description:
            "How the monorepo fits together: two apps, their packages, one import graph.",
          title: "Project Structure",
        },
      },
      {
        "/docs/getting-started/cli": {
          description:
            "Scaffold, re-scaffold, and re-baseline a fork: the init, reinit, and sync commands.",
          title: "CLI",
        },
      },
    ],
    "Core Concepts": [
      {
        "/docs/getting-started/type-safe-api": {
          description:
            "How one AppType flows from Hono routes to a fully-typed client, with no codegen.",
          label: "Type-Safe API",
          title: "The Type-Safe API",
        },
      },
      {
        "/docs/getting-started/realtime": {
          description:
            "WebSockets on Hono: one typed client, a Bun and Node adapter split for Vercel, and a REST-baseline fallback.",
          title: "Realtime",
        },
      },
      {
        "/docs/manage/api-conventions": {
          description:
            "The { data } / { error } envelope, error codes, and middleware every route shares.",
          title: "API Conventions",
        },
      },
      {
        "/docs/manage/rate-limiting": {
          description:
            "Layered rate limits keyed by user, API key, or IP, with a higher tier for authenticated requests.",
          title: "Rate Limiting",
        },
      },
      {
        "/docs/manage/security-headers": {
          description:
            "The security headers both hosts send, and a Content Security Policy in report-only mode.",
          title: "Security Headers",
        },
      },
      {
        "/docs/manage/database": {
          description: "PostgreSQL with Drizzle: the schema, and the generate-then-migrate loop.",
          title: "Database",
        },
      },
      {
        "/docs/manage/authentication": {
          description:
            "Better Auth with OAuth, organizations, teams, and the role gate behind /console.",
          title: "Auth & Organizations",
        },
      },
      {
        "/docs/manage/allowlist": {
          description:
            "Grant console access by domain or address, without promoting people one at a time.",
          title: "Allowlist",
        },
      },
      {
        "/docs/manage/activity": {
          description:
            "A readable trail of every console write: who changed a role, banned an account, edited the allowlist, or removed a signup.",
          title: "Activity",
        },
      },
      {
        "/docs/manage/organizations": {
          description:
            "Multi-tenant from Better Auth: the org and team data model, roles, invitations, and active-org switching.",
          label: "Organizations",
          title: "Organizations & Teams",
        },
      },
      {
        "/docs/manage/environment": {
          description:
            "One validated .env, read per-consumer so client code can never touch server secrets.",
          label: "Environment",
          title: "Environment Variables",
        },
      },
    ],
    "Build with Agents": [
      {
        "/docs/getting-started/working-with-agents": {
          description:
            "The loop an AI agent uses here: skills, a local login, agent-browser, and llms.txt.",
          title: "Working with Agents",
        },
      },
      {
        "/docs/resources/ai-skills": {
          description:
            "The bundled SKILL.md recipes that teach an agent this repo's conventions and traps.",
          title: "AI Skills",
        },
      },
      {
        "/docs/manage/llms-txt": {
          description:
            "Auto-generated, whole-codebase context for LLMs at /llms.txt and /llms-full.txt.",
          title: "llms.txt",
        },
      },
    ],
    "Build Your App": [
      {
        "/docs/manage/dashboard": {
          description:
            "The protected app shell: sidebar, org switcher, and the layout wrappers to build on.",
          title: "Dashboard",
        },
      },
      {
        "/docs/manage/data-tables": {
          description:
            "One data-table module: TanStack Table composed the shadcn way, URL-synced state, and virtualized infinite scroll fed by useInfiniteQuery.",
          title: "Data Tables",
        },
      },
      {
        "/docs/manage/theming": {
          description:
            "Dark mode, OKLCH design tokens, and Tailwind v4: restyle without fighting the system.",
          title: "Theming",
        },
      },
      {
        "/docs/manage/content": {
          description:
            "Author docs and blog posts in MDX, with full-text search and draft/publish built in.",
          label: "Content (Blog & Docs)",
          title: "Content",
        },
      },
      {
        "/docs/manage/waitlist": {
          description:
            "Collect addresses before launch on a public page, and read them back at Console > Waitlist > Signups.",
          title: "Waitlist",
        },
      },
      {
        "/docs/manage/features": {
          description:
            "Toggle optional surfaces (allowlist, API reference, blog, docs, internal docs, waitlist) from one config, chosen at init and flippable anytime.",
          title: "Features",
        },
      },
      {
        "/docs/manage/seo": {
          description:
            "Dynamic OG images, sitemap, and robots: indexable and shareable by default.",
          title: "SEO & Metadata",
        },
      },
      {
        "/docs/manage/analytics": {
          description:
            "Optional PostHog analytics and a feedback link, plus Speed Insights on every Vercel deploy.",
          title: "Analytics & Feedback",
        },
      },
    ],
    Deploy: [
      {
        "/docs/deployment/vercel": {
          description:
            "Ship web and api as two Vercel projects on one database; migrations run on deploy.",
          label: "Vercel",
          title: "Deploy to Vercel",
        },
      },
      {
        "/docs/deployment/docker": {
          description: "Run the whole stack anywhere with the multi-stage Dockerfiles and Compose.",
          label: "Docker",
          title: "Deploy with Docker",
        },
      },
    ],
    "Ship & Maintain": [
      {
        "/docs/manage/code-quality": {
          description:
            "Oxlint, bun fmt, bun check, the git hooks that keep every commit formatted and linted, and the CI run that builds every pull request.",
          title: "Code Quality",
        },
      },
      {
        "/docs/manage/release": {
          description:
            "The automated canary-to-main flow that versions the repo and drafts the changelog.",
          title: "Releases",
        },
      },
      {
        "/docs/getting-started/scripts": {
          description: "Every bun script, grouped by when you'd reach for it.",
          title: "Scripts",
        },
      },
      {
        "/docs/getting-started/roadmap": {
          description: `What ${site.name} ships today, and where it's headed.`,
          title: "Roadmap",
        },
      },
    ],
    Resources: [
      {
        "/docs/resources/ide-setup": {
          description: "VS Code and Cursor settings for the Oxc toolchain.",
          title: "IDE Setup",
        },
      },
      {
        "/docs/resources/infisical": {
          description: "Optional secrets management: pull your .env from a shared vault.",
          title: "Infisical",
        },
      },
      {
        "/docs/contributing": {
          description: `How to propose a change to ${site.name}: branch off canary, keep docs in sync, open a PR.`,
          title: "Contributing",
        },
      },
    ],
  },
} satisfies DocsConfig

export default docsConfig
