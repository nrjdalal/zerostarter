import { site } from "@packages/config/site"
import {
  RiArrowRightSLine,
  RiBookOpenLine,
  RiDatabase2Line,
  RiFocus3Line,
  RiGitForkLine,
  RiGithubFill,
  RiGlobalLine,
  RiGroupLine,
  RiHeartFill,
  RiLayoutGridLine,
  RiLockLine,
  RiRobot2Line,
  RiRocketLine,
  RiShieldKeyholeLine,
  RiSpeedLine,
  RiStackLine,
} from "@remixicon/react"
import { cn } from "cn"
import type { Metadata, Route } from "next"
import { cacheLife } from "next/cache"
import Image from "next/image"
import { Fragment } from "react"
import type { ReactNode } from "react"
import { createHighlighterCore } from "shiki/core"
import { createJavaScriptRegexEngine } from "shiki/engine/javascript"

import { ForesightLink } from "@/components/common/foresight-link"
import { Navbar } from "@/components/common/navbar"
import { ApiStatus } from "@/components/marketing/api-status"
import { AppShellDiagram } from "@/components/marketing/app-shell-diagram"
import { CodeCard } from "@/components/marketing/code-card"
import { CodeWindow } from "@/components/marketing/code-window"
import { MarketingBackdrops } from "@/components/marketing/marketing-backdrops"
import { buttonVariants } from "@/components/ui/button"

export const metadata: Metadata = {
  alternates: { canonical: "/" },
}

type Tech = { name: string; icon: { light: string; dark: string } }

export const techStack: Tech[] = [
  {
    name: "Base UI",
    icon: { dark: "/marketing/base-ui-dark.svg", light: "/marketing/base-ui-light.svg" },
  },
  {
    name: "Better Auth",
    icon: { dark: "/marketing/better-auth-dark.svg", light: "/marketing/better-auth-light.svg" },
  },
  { name: "Bun", icon: { dark: "/marketing/bun.svg", light: "/marketing/bun.svg" } },
  { name: "Docker", icon: { dark: "/marketing/docker.svg", light: "/marketing/docker.svg" } },
  {
    name: "Drizzle ORM",
    icon: { dark: "/marketing/drizzle-orm-dark.svg", light: "/marketing/drizzle-orm-light.svg" },
  },
  { name: "Fumadocs", icon: { dark: "/marketing/fumadocs.png", light: "/marketing/fumadocs.png" } },
  { name: "Hono", icon: { dark: "/marketing/hono.svg", light: "/marketing/hono.svg" } },
  { name: "Next.js", icon: { dark: "/marketing/nextjs.svg", light: "/marketing/nextjs.svg" } },
  { name: "Oxc", icon: { dark: "/marketing/oxc.svg", light: "/marketing/oxc.svg" } },
  {
    name: "PostgreSQL",
    icon: { dark: "/marketing/postgresql.svg", light: "/marketing/postgresql.svg" },
  },
  { name: "PostHog", icon: { dark: "/marketing/posthog.svg", light: "/marketing/posthog.svg" } },
  {
    name: "React",
    icon: { dark: "/marketing/react-dark.svg", light: "/marketing/react-light.svg" },
  },
  {
    name: "shadcn/ui",
    icon: { dark: "/marketing/shadcn-ui-dark.svg", light: "/marketing/shadcn-ui-light.svg" },
  },
  {
    name: "Tailwind CSS",
    icon: { dark: "/marketing/tailwindcss.svg", light: "/marketing/tailwindcss.svg" },
  },
  {
    name: "TanStack Query",
    icon: { dark: "/marketing/tanstack.svg", light: "/marketing/tanstack.svg" },
  },
  { name: "tsdown", icon: { dark: "/marketing/tsdown.svg", light: "/marketing/tsdown.svg" } },
  {
    name: "Turborepo",
    icon: { dark: "/marketing/turborepo-dark.svg", light: "/marketing/turborepo-light.svg" },
  },
  {
    name: "TypeScript",
    icon: { dark: "/marketing/typescript.svg", light: "/marketing/typescript.svg" },
  },
  {
    name: "Vercel",
    icon: { dark: "/marketing/vercel-dark.svg", light: "/marketing/vercel-light.svg" },
  },
  { name: "Zod", icon: { dark: "/marketing/zod.svg", light: "/marketing/zod.svg" } },
]

const featureCards = [
  {
    title: "Auth & organizations",
    description:
      "GitHub and Google OAuth, secure sessions, organizations, teams, and admin roles wired through Better Auth.",
    icon: RiLockLine,
  },
  {
    title: "Database & migrations",
    description:
      "PostgreSQL and Drizzle on Bun's SQL driver, with migrations generated locally and applied automatically on Vercel deploys.",
    icon: RiDatabase2Line,
  },
  {
    title: "Role-gated console",
    description:
      "A protected /console area powered by the Better Auth admin plugin. Access control is handled; the product surface is yours.",
    icon: RiShieldKeyholeLine,
  },
  {
    title: "Rate-limited API",
    description:
      "Production-ready limits by IP, user, or API key, with Arcjet IP detection and environment-driven defaults.",
    icon: RiSpeedLine,
  },
  {
    title: "Multi-tenant, day one",
    description:
      "Organizations, teams, roles, invitations, and active-org switching are built into the dashboard from the first run.",
    icon: RiGroupLine,
  },
  {
    title: "Fork and rebrand",
    description:
      "Edit one site.ts and the CLI rebrands the whole fork: name, dev URLs, and metadata. Re-baseline on the latest starter anytime with a single sync.",
    icon: RiGitForkLine,
  },
]

const whyPoints = [
  {
    title: "Minimal footprint, maximum leverage",
    description:
      "Two apps over a few shared packages, one import graph. No framework soup to fight, no speculative layer to delete: every package earns its place.",
    icon: RiStackLine,
  },
  {
    title: "Automation from PR to release",
    description:
      "One canary-to-main flow runs the checks, writes the changelog, versions the repo, and cuts the release, so shipping never rides on remembering the steps.",
    icon: RiRocketLine,
  },
  {
    title: "Centralized where it matters",
    description:
      "Brand, env, auth, schema, and build config each live in one file. Edit site.ts and the CLI rebrands the entire fork; the rest stay just as single-sourced.",
    icon: RiFocus3Line,
  },
  {
    title: "Docs as part of the product",
    description:
      "Structured docs, a generated API reference, and llms.txt ship with the code, and a strict build fails when a doc drifts, so onboarding stays true for humans and agents.",
    icon: RiBookOpenLine,
  },
]

const PrimaryActions = ({ className }: { className?: string }) => {
  return (
    <div className={cn("flex items-center justify-center gap-3", className)}>
      <a
        href={site.social.github}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(buttonVariants({ size: "lg", variant: "outline" }), "h-11 px-4 md:px-6")}
      >
        <RiGithubFill />
        GitHub
      </a>
      <ForesightLink
        href={"/docs" as Route}
        className={cn(buttonVariants({ size: "lg" }), "group h-11 px-4 md:px-6")}
      >
        Get Started
        <RiArrowRightSLine className="size-4 transition-transform group-hover:translate-x-0.5" />
      </ForesightLink>
    </div>
  )
}

const Eyebrow = ({ children }: { children: ReactNode }) => {
  return (
    <span className="mb-4 inline-flex items-center gap-2 rounded-full border bg-muted/50 px-3.5 py-1.5 text-sm text-muted-foreground">
      <span className="size-1.5 rounded-full bg-success" aria-hidden />
      {children}
    </span>
  )
}

// Holds hyphenated compounds on one line from sm up, with real hyphens so find-in-page and copy-paste keep working; a U+2011 would hold the line but break both. Below sm they wrap, since a long compound at text-4xl overflows a 320px viewport. The separating space stays outside the span, or it turns non-breaking too and glues the compound to the next word.
const NoBreakCompounds = ({ text }: { text: string }) => {
  const words = text.split(" ")
  return words.map((word, index) => (
    <Fragment key={`${word}-${index}`}>
      {word.includes("-") ? <span className="sm:whitespace-nowrap">{word}</span> : word}
      {index < words.length - 1 ? " " : ""}
    </Fragment>
  ))
}

const Home = async () => {
  "use cache"
  cacheLife("max")
  const initCode = `bunx zerostarter init
bun run dev`

  const typescriptCode = `import { apiClient, unwrap } from "@/lib/api/client"

// fully typed { data, error }
const { data, error } = await unwrap(apiClient.health.$get())`

  const agentCode = `# sign an agent in, drive the app
agent-browser open "$(bunx portless get zerostarter)"
agent-browser snapshot   # read the UI
agent-browser click "@e5"   # act`

  const deployCode = `# two Vercel projects, one database
vercel --prod

# or the whole stack, anywhere
docker compose up --build`

  // WHY: importing from "shiki" itself puts every language and theme it knows, 11 MB, on the server.
  const highlighter = await createHighlighterCore({
    engine: createJavaScriptRegexEngine(),
    langs: [import("shiki/langs/bash.mjs"), import("shiki/langs/typescript.mjs")],
    themes: [import("shiki/themes/github-dark.mjs"), import("shiki/themes/github-light.mjs")],
  })

  const highlight = (code: string, lang: "typescript" | "bash") =>
    highlighter.codeToHtml(code, {
      // github-dark's comment token #6a737d fails AA on the code card; nudge it lighter (dark theme only).
      colorReplacements: { "github-dark": { "#6a737d": "#8b949e" } },
      defaultColor: false,
      lang,
      themes: { dark: "github-dark", light: "github-light" },
    })

  const initHtml = highlight(initCode, "bash")
  const typescriptHtml = highlight(typescriptCode, "typescript")
  const agentHtml = highlight(agentCode, "bash")
  const deployHtml = highlight(deployCode, "bash")

  return (
    <>
      <Navbar />
      <main className="relative isolate flex flex-col">
        <MarketingBackdrops />
        {/* Hero */}
        <section aria-labelledby="hero-title" className="flex min-h-svh flex-col">
          <div className="flex flex-1 flex-col justify-center px-4 py-24 text-center md:px-6">
            <div>
              <ForesightLink
                href={"/docs" as Route}
                className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border bg-muted/50 px-3.5 py-1.5 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:bg-muted"
              >
                <span className="size-1.5 rounded-full bg-success" aria-hidden />
                Starter for Enterprise
                <RiArrowRightSLine className="size-3.5" />
              </ForesightLink>
              {/* max-w-4xl lands the tagline on three lines from lg up in DM Sans and in its narrower fallback alike, so the font swap on a cold load does not rewrap it and move the centered hero; max-w-5xl let the fallback fit two */}
              <h1
                id="hero-title"
                className="mx-auto max-w-4xl text-4xl font-bold tracking-tight text-balance sm:text-5xl md:text-6xl"
              >
                <NoBreakCompounds text={site.tagline} />
              </h1>
              <p className="mx-auto mt-6 max-w-2xl text-lg text-balance text-muted-foreground sm:text-xl">
                {site.description}
              </p>
              <div className="mx-auto mt-8 max-w-2xl">
                <CodeWindow label="Quickstart" html={initHtml} code={initCode} />
              </div>
              <PrimaryActions className="mt-6" />
              <div className="mt-8 flex justify-center">
                <ApiStatus />
              </div>
            </div>
          </div>

          {/* Tech stack, pinned to the bottom of the hero */}
          <div
            tabIndex={0}
            role="group"
            aria-label="Technologies wired into the starter. Scrolling pauses while focused."
            data-marquee
            className="relative overflow-hidden border-y bg-sidebar py-6 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <div className="animate-marquee flex w-max gap-10 px-6">
              {[...techStack, ...techStack].map((tech, index) => (
                <div
                  key={`${tech.name}-${index}`}
                  className="flex items-center gap-2 whitespace-nowrap text-muted-foreground"
                >
                  <span className="relative size-4 shrink-0">
                    <Image
                      src={tech.icon.light}
                      alt=""
                      fill
                      sizes="1rem"
                      className="block dark:hidden"
                    />
                    <Image
                      src={tech.icon.dark}
                      alt=""
                      fill
                      sizes="1rem"
                      className="hidden dark:block"
                    />
                  </span>
                  <span className="text-sm font-medium">{tech.name}</span>
                </div>
              ))}
            </div>
            <div className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-linear-to-r from-sidebar to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-linear-to-l from-sidebar to-transparent" />
            <style
              dangerouslySetInnerHTML={{
                __html: `@media (prefers-reduced-motion: no-preference){@keyframes marquee{from{transform:translate3d(0,0,0)}to{transform:translate3d(-50%,0,0)}}[data-marquee] .animate-marquee{animation:marquee 50s linear infinite;will-change:transform}[data-marquee]:hover .animate-marquee,[data-marquee]:focus-within .animate-marquee,[data-resting] [data-marquee] .animate-marquee{animation-play-state:paused}}`,
              }}
            />
          </div>
        </section>

        {/* Type safety */}
        <section aria-labelledby="type-safety" className="px-4 py-24 text-center md:px-6">
          <Eyebrow>Type safety</Eyebrow>
          <h2
            id="type-safety"
            className="mx-auto text-3xl font-bold tracking-tight text-balance sm:text-4xl"
          >
            One contract from database to UI
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-balance text-muted-foreground">
            Hono RPC exposes your API as a single{" "}
            <code className="font-mono text-foreground">AppType</code>, so the client infers every
            request and response automatically. Rename a route and the frontend stops compiling. No
            codegen. No duplicated types. No drift.
          </p>
          <div className="mx-auto mt-9 max-w-2xl">
            <CodeWindow
              label="web/next/src/lib/api/client.ts"
              html={typescriptHtml}
              code={typescriptCode}
            />
          </div>
        </section>

        {/* Features bento */}
        <section aria-labelledby="whats-wired" className="px-4 py-24 md:px-6">
          <div className="mx-auto max-w-6xl">
            <div className="mx-auto mb-10 max-w-2xl text-center">
              <Eyebrow>Infrastructure included</Eyebrow>
              <h2
                id="whats-wired"
                className="text-3xl font-bold tracking-tight text-balance sm:text-4xl"
              >
                Wired together, not just installed
              </h2>
              <p className="mt-4 text-lg text-balance text-muted-foreground">
                The boring, critical pieces every serious SaaS needs are already connected and
                working on first run. The dashboard ships as an auth-gated shell and the console
                ships with worked examples to copy, ready for your product logic.
              </p>
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2">
              {/* Agents, full-width row */}
              <div className="relative grid items-stretch gap-x-14 gap-y-6 overflow-hidden rounded-lg border bg-card p-6 sm:col-span-2 sm:grid-cols-2">
                <div className="relative sm:-mr-4">
                  <RiRobot2Line className="size-5 text-muted-foreground" />
                  <h3 className="mt-3.5 text-lg font-semibold">
                    Agents operate the real app, behind auth
                  </h3>
                  <p className="mt-1.5 text-base text-muted-foreground">
                    SKILL.md playbooks, AGENTS.md, and generated llms.txt give Claude Code, Cursor,
                    and Copilot the repo-specific context they need. A dev-only login lets
                    agent-browser drive the running app for real, no mocks and no fixtures.
                  </p>
                  <div className="mt-3.5 flex flex-wrap gap-2">
                    {/* KEEP ORDER: the home page's agent-file chips, in the order the copy beside them names them */}
                    {["SKILL.md", "llms.txt", "AGENTS.md"].map((chip) => (
                      <span
                        key={chip}
                        className="rounded border bg-background px-2 py-1 font-mono text-xs text-muted-foreground"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>
                </div>
                <CodeCard html={agentHtml} label="Agent session" />
              </div>

              {featureCards.slice(0, 2).map((feature) => (
                <div
                  key={feature.title}
                  className="relative overflow-hidden rounded-lg border bg-card p-6"
                >
                  <div className="relative">
                    <feature.icon className="size-5 text-muted-foreground" />
                    <h3 className="mt-3.5 text-lg font-semibold">{feature.title}</h3>
                    <p className="mt-1.5 text-base text-muted-foreground">{feature.description}</p>
                  </div>
                </div>
              ))}

              {/* Deploy, full-width row */}
              <div className="relative grid items-stretch gap-x-14 gap-y-6 overflow-hidden rounded-lg border bg-card p-6 sm:col-span-2 sm:grid-cols-2">
                <div className="relative sm:-mr-4">
                  <RiRocketLine className="size-5 text-muted-foreground" />
                  <h3 className="mt-3.5 text-lg font-semibold">Deploy without assembly</h3>
                  <p className="mt-1.5 text-base text-muted-foreground">
                    Web and API deploy as two apps sharing one PostgreSQL database, with production
                    and Docker configs included from the first commit. On Vercel, the API runs
                    migrations during deploy.
                  </p>
                  <div className="mt-3.5 flex flex-wrap gap-2">
                    {(
                      [
                        {
                          name: "Vercel",
                          icon: {
                            dark: "/marketing/vercel-dark.svg",
                            light: "/marketing/vercel-light.svg",
                          },
                        },
                        {
                          name: "Docker",
                          icon: { dark: "/marketing/docker.svg", light: "/marketing/docker.svg" },
                        },
                        {
                          name: "PostgreSQL",
                          icon: {
                            dark: "/marketing/postgresql.svg",
                            light: "/marketing/postgresql.svg",
                          },
                        },
                      ] satisfies Tech[]
                    ).map((tech) => (
                      <span
                        key={tech.name}
                        className="inline-flex items-center gap-1.5 rounded border bg-background px-2 py-1 font-mono text-xs text-muted-foreground"
                      >
                        <span className="relative size-3 shrink-0">
                          <Image
                            src={tech.icon.light}
                            alt=""
                            fill
                            sizes="0.75rem"
                            className="block dark:hidden"
                          />
                          <Image
                            src={tech.icon.dark}
                            alt=""
                            fill
                            sizes="0.75rem"
                            className="hidden dark:block"
                          />
                        </span>
                        {tech.name}
                      </span>
                    ))}
                  </div>
                </div>
                <CodeCard html={deployHtml} label="Deploy" />
              </div>

              {featureCards.slice(2).map((feature) => (
                <div
                  key={feature.title}
                  className="relative overflow-hidden rounded-lg border bg-card p-6"
                >
                  <div className="relative">
                    <feature.icon className="size-5 text-muted-foreground" />
                    <h3 className="mt-3.5 text-lg font-semibold">{feature.title}</h3>
                    <p className="mt-1.5 text-base text-muted-foreground">{feature.description}</p>
                  </div>
                </div>
              ))}

              {/* App shell, full-width row */}
              <div className="relative grid items-center gap-x-14 gap-y-6 overflow-hidden rounded-lg border bg-card p-6 sm:col-span-2 sm:grid-cols-2">
                <div className="relative sm:-mr-4">
                  <RiLayoutGridLine className="size-5 text-muted-foreground" />
                  <h3 className="mt-3.5 text-lg font-semibold">The shell is already built</h3>
                  <p className="mt-1.5 text-base text-muted-foreground">
                    A collapsible sidebar, page header, user menu, and organization switcher ship
                    wired to real sessions. <code className="font-mono">/dashboard</code> is
                    auth-gated and <code className="font-mono">/console</code> is role-gated, so the
                    only thing left to add is your product logic.
                  </p>
                </div>
                <AppShellDiagram />
              </div>

              {/* SEO & OG, full-width row */}
              <div className="relative grid items-center gap-x-14 gap-y-6 overflow-hidden rounded-lg border bg-card p-6 sm:col-span-2 sm:grid-cols-2">
                <div className="relative sm:-mr-4">
                  <RiGlobalLine className="size-5 text-muted-foreground" />
                  <h3 className="mt-3.5 text-lg font-semibold">
                    Indexable and shareable by default
                  </h3>
                  <p className="mt-1.5 text-base text-muted-foreground">
                    takumi renders a unique social card for every page at request time, alongside a
                    generated sitemap, robots, and metadata. The preview here is this page&apos;s
                    own, rendered live.
                  </p>
                </div>
                <div className="relative overflow-hidden rounded-md border">
                  {/* WHY: /og with no title draws the same card as /og/home, and Vercel makes no picture smaller that was made at build time, as /og/home is. */}
                  <Image
                    src={`/og?v=${process.env.BUILD_VERSION}`}
                    alt="Open Graph preview for this page"
                    width={1200}
                    height={630}
                    sizes="(min-width: 1200px) 521px, (min-width: 640px) 45vw, 80vw"
                    className="h-auto w-full"
                  />
                </div>
              </div>

              {/* Docs, full-width row */}
              <div className="relative grid items-center gap-x-14 gap-y-6 overflow-hidden rounded-lg border bg-card p-6 sm:col-span-2 sm:grid-cols-2">
                <div className="relative sm:-mr-4">
                  <RiBookOpenLine className="size-5 text-muted-foreground" />
                  <h3 className="mt-3.5 text-lg font-semibold">Docs agents can read</h3>
                  <p className="mt-1.5 text-base text-muted-foreground">
                    Fumadocs, full-text search, MDX content, and generated llms.txt make the project
                    readable for developers, contributors, and coding agents.
                  </p>
                </div>
                <div className="relative flex flex-col gap-2 font-mono text-sm">
                  {[
                    { note: "docs/<path>.md", route: "/docs.md" },
                    { note: "blog/<path>.md", route: "/blog.md" },
                    { note: "llms-full.txt", route: "/llms.txt" },
                  ].map((row) => (
                    <a
                      key={row.route}
                      href={row.route}
                      className="flex justify-between rounded-md border bg-background px-3.5 py-2.5 transition-colors hover:bg-muted/50"
                    >
                      {row.route}
                      <span className="text-muted-foreground">{row.note}</span>
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Why ZeroStarter */}
        <section aria-labelledby="why" className="px-4 py-24 md:px-6">
          <div className="mx-auto max-w-6xl">
            <div className="mx-auto mb-10 max-w-2xl text-center">
              <Eyebrow>Why {site.name}</Eyebrow>
              <h2 id="why" className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
                Not another starter. A better default.
              </h2>
              <p className="mt-4 text-lg text-balance text-muted-foreground">
                Most starters give you folders and dependencies. {site.name} gives you the decisions
                already made and wired: one file rebrands the fork, one command re-baselines it on
                upstream, and a canary-to-main pipeline versions and ships it. You inherit a way of
                building, not just a pile of code.
              </p>
            </div>
            <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2">
              {whyPoints.map((point) => (
                <div key={point.title} className="flex gap-4">
                  <point.icon
                    aria-hidden
                    className="mt-0.5 size-6 shrink-0 text-muted-foreground"
                  />
                  <div>
                    <h3 className="text-lg font-semibold">{point.title}</h3>
                    <p className="mt-1.5 text-base text-muted-foreground">{point.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section aria-labelledby="get-started" className="px-4 py-24 md:px-6">
          <div className="mx-auto max-w-6xl rounded-2xl border bg-card px-6 py-16 text-center sm:py-20">
            <div className="mx-auto max-w-xl">
              <h2
                id="get-started"
                className="text-3xl font-bold tracking-tight text-balance sm:text-4xl"
              >
                Start at zero. Ship like you have done this before.
              </h2>
              <p className="mt-4 text-lg text-balance text-muted-foreground">
                {site.name} is the foundation for building real SaaS products with speed, clarity,
                and discipline: production-ready infrastructure, clean architecture, automated
                workflows, and documentation both humans and agents can trust. It does not choose
                your payments or email vendor; the parts that make your product yours stay yours.
              </p>
              <PrimaryActions className="mt-8" />
              <p className="mt-6 text-sm text-muted-foreground">
                Open source. Use it freely, including for commercial products.
              </p>
            </div>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </>
  )
}

export default Home

const MarketingFooter = () => {
  return (
    <footer className="border-t bg-sidebar">
      <p className="mx-auto flex max-w-6xl items-center justify-center gap-1.5 px-4 py-5 text-sm text-muted-foreground md:px-6">
        <RiHeartFill className="size-4 fill-red-500/70 text-red-500/70" aria-hidden />
        Made by{" "}
        <a
          href={site.social.x}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium transition-colors hover:text-foreground"
        >
          @nrjdalal
        </a>
      </p>
    </footer>
  )
}
