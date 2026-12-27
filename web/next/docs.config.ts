import { site } from "@packages/config/site"

import type { DocsConfig } from "./src/lib/docs"

// Single source of truth for docs structure and metadata. Groups are ordered arrays; each item is a single-key record keyed by a page URL (value = metadata) or a subgroup label (value = nested items). Keys are literal URLs ("/docs" = the docs index).
// title/description are synced into each MDX's frontmatter by the web/next build/dev (packages/scripts/src/docs.ts); `label` overrides the sidebar label (defaults to title). Group name is independent of the page URL, so pages regroup without changing links.
const docsConfig = {
  console: {
    "Getting Started": [
      {
        "/console/docs": {
          title: "Introduction",
          description: "Internal documentation.",
        },
      },
    ],
  },
  docs: {
    "Get Started": [
      {
        "/docs": {
          title: "Introduction",
          description: site.description,
        },
      },
      {
        "/docs/getting-started/setup": {
          title: "Quickstart",
          description: "Go from one command to a running, signed-in app, and where to go next.",
        },
      },
      {
        "/docs/getting-started/architecture": {
          title: "Architecture",
          description:
            "The stack, and why each piece is here: one typed monorepo from Postgres to the DOM.",
        },
      },
      {
        "/docs/getting-started/project-structure": {
          title: "Project Structure",
          description:
            "How the monorepo fits together: two apps, their packages, one import graph.",
        },
      },
      {
        "/docs/getting-started/cli": {
          title: "CLI",
          description:
            "Scaffold, re-scaffold, and re-baseline a fork: the init, reinit, and sync commands.",
        },
      },
    ],
    // oxlint-disable-next-line perfectionist/sort-objects -- the docs sidebar shows its groups in this order, Get Started first
    "Core Concepts": [
      {
        "/docs/getting-started/type-safe-api": {
          title: "The Type-Safe API",
          description:
            "How one AppType flows from Hono routes to a fully-typed client, with no codegen.",
          label: "Type-Safe API",
        },
      },
      {
        "/docs/getting-started/realtime": {
          title: "Realtime",
          description:
            "WebSockets on Hono: one typed client, a Bun and Node adapter split for Vercel, and a REST-baseline fallback.",
        },
      },
      {
        "/docs/manage/api-conventions": {
          title: "API Conventions",
          description:
            "The { data } / { error } envelope, error codes, and middleware every route shares.",
        },
      },
      {
        "/docs/manage/rate-limiting": {
          title: "Rate Limiting",
          description:
            "Layered rate limits keyed by user, API key, or IP, with a higher tier for authenticated requests.",
        },
      },
      {
        "/docs/manage/security-headers": {
          title: "Security Headers",
          description:
            "The security headers both hosts send, and a Content Security Policy in report-only mode.",
        },
      },
      {
        "/docs/manage/database": {
          title: "Database",
          description: "PostgreSQL with Drizzle: the schema, and the generate-then-migrate loop.",
        },
      },
      {
        "/docs/manage/authentication": {
          title: "Auth & Organizations",
          description:
            "Better Auth with OAuth, organizations, teams, and the role gate behind /console.",
        },
      },
      {
        "/docs/manage/allowlist": {
          title: "Allowlist",
          description:
            "Grant console access by domain or address, without promoting people one at a time.",
        },
      },
      {
        "/docs/manage/activity": {
          title: "Activity",
          description:
            "A readable trail of every console write: who changed a role, banned an account, edited the allowlist, or removed a signup.",
        },
      },
      {
        "/docs/manage/organizations": {
          title: "Organizations & Teams",
          description:
            "Multi-tenant from Better Auth: the org and team data model, roles, invitations, and active-org switching.",
          label: "Organizations",
        },
      },
      {
        "/docs/manage/file-uploads": {
          title: "File Uploads",
          description:
            "One upload route, presets as plain data, and a folder or an S3 bucket to keep the files in.",
        },
      },
      {
        "/docs/manage/environment": {
          title: "Environment Variables",
          description:
            "One validated .env, read per-consumer so client code can never touch server secrets.",
          label: "Environment",
        },
      },
    ],
    // oxlint-disable-next-line perfectionist/sort-objects -- the docs sidebar shows its groups in this order, Get Started first
    "Build with Agents": [
      {
        "/docs/getting-started/working-with-agents": {
          title: "Working with Agents",
          description:
            "The loop an AI agent uses here: skills, a local login, agent-browser, and llms.txt.",
        },
      },
      {
        "/docs/resources/ai-skills": {
          title: "AI Skills",
          description:
            "The bundled SKILL.md recipes that teach an agent this repo's conventions and traps.",
        },
      },
      {
        "/docs/manage/llms-txt": {
          title: "llms.txt",
          description:
            "Auto-generated, whole-codebase context for LLMs at /llms.txt and /llms-full.txt.",
        },
      },
    ],
    "Build Your App": [
      {
        "/docs/manage/dashboard": {
          title: "Dashboard",
          description:
            "The protected app shell: sidebar, org switcher, and the layout wrappers to build on.",
        },
      },
      {
        "/docs/manage/data-tables": {
          title: "Data Tables",
          description:
            "One data-table module: TanStack Table composed the shadcn way, URL-synced state, and virtualized infinite scroll fed by useInfiniteQuery.",
        },
      },
      {
        "/docs/manage/forms": {
          title: "Forms",
          description:
            "Build a form from shared fields on TanStack Form, shadcn and Zod: a short sample for each need, from one text field to lists, steps and autosave.",
        },
      },
      {
        "/docs/manage/theming": {
          title: "Theming",
          description:
            "Dark mode, OKLCH design tokens, and Tailwind v4: restyle without fighting the system.",
        },
      },
      {
        "/docs/manage/content": {
          title: "Content",
          description:
            "Author docs and blog posts in MDX, with full-text search and draft/publish built in.",
          label: "Content (Blog & Docs)",
        },
      },
      {
        "/docs/manage/waitlist": {
          title: "Waitlist",
          description:
            "Collect addresses before launch on a public page, and read them back at Console > Waitlist > Signups.",
        },
      },
      {
        "/docs/manage/features": {
          title: "Features",
          description:
            "Toggle optional surfaces from one config, chosen at init and flippable anytime.",
        },
      },
      {
        "/docs/manage/seo": {
          title: "SEO & Metadata",
          description:
            "Titles, canonical URLs, dynamic OG images, sitemap, and robots: indexable and shareable by default.",
        },
      },
      {
        "/docs/manage/analytics": {
          title: "Analytics & Feedback",
          description:
            "Optional PostHog analytics and a feedback link, plus Speed Insights on every Vercel deploy.",
        },
      },
    ],
    Deploy: [
      {
        "/docs/deployment/vercel": {
          title: "Deploy to Vercel",
          description:
            "Ship web and api as two Vercel projects on one database; migrations run on deploy.",
          label: "Vercel",
        },
      },
      {
        "/docs/deployment/docker": {
          title: "Deploy with Docker",
          description: "Run the whole stack anywhere with the multi-stage Dockerfiles and Compose.",
          label: "Docker",
        },
      },
    ],
    "Ship & Maintain": [
      {
        "/docs/manage/code-quality": {
          title: "Code Quality",
          description:
            "Oxlint, bun fmt, bun check, the git hooks that keep every commit formatted and linted, and the CI run that builds every pull request.",
        },
      },
      {
        "/docs/manage/release": {
          title: "Releases",
          description:
            "The automated canary-to-main flow that versions the repo and drafts the changelog.",
        },
      },
      {
        "/docs/getting-started/scripts": {
          title: "Scripts",
          description: "Every bun script, grouped by when you'd reach for it.",
        },
      },
      {
        "/docs/getting-started/roadmap": {
          title: "Roadmap",
          description: `What ${site.name} ships today, and where it's headed.`,
        },
      },
    ],
    // oxlint-disable-next-line perfectionist/sort-objects -- the docs sidebar shows its groups in this order, Get Started first
    Resources: [
      {
        "/docs/resources/ide-setup": {
          title: "IDE Setup",
          description: "VS Code and Cursor settings for the Oxc toolchain.",
        },
      },
      {
        "/docs/resources/infisical": {
          title: "Infisical",
          description: "Optional secrets management: pull your .env from a shared vault.",
        },
      },
      {
        "/docs/contributing": {
          title: "Contributing",
          description: `How to propose a change to ${site.name}: branch off canary, keep docs in sync, open a PR.`,
        },
      },
    ],
  },
} satisfies DocsConfig

export default docsConfig
