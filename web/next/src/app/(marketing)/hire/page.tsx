import { site } from "@packages/config/site"
import {
  RiArrowRightUpLine,
  RiFileTextLine,
  RiGithubFill,
  RiLinkedinFill,
  RiMailLine,
  RiTwitterXFill,
} from "@remixicon/react"
import { cn } from "cn"
import type { Metadata } from "next"
import Link from "next/link"
import type { ReactNode } from "react"

import { Navbar } from "@/components/common/navbar"
import { Button } from "@/components/ui/button"
import { config } from "@/lib/config"
import { caveat, lora } from "@/lib/marketing/fonts"

const ogImageUrl = `${config.app.url}/og?${new URLSearchParams({
  title: "Neeraj Dalal",
  description: "AI-native product engineer",
  section: "Hire",
}).toString()}`

export const metadata: Metadata = {
  title: "Neeraj Dalal",
  alternates: { canonical: "/hire" },
  description:
    "AI-native product engineer building SaaS, developer tools, and agent infrastructure.",
  openGraph: {
    images: [
      {
        alt: "Neeraj Dalal - AI-native product engineer",
        height: 630,
        url: ogImageUrl,
        width: 1200,
      },
    ],
    siteName: site.name,
    type: "website",
    url: `${config.app.url}/hire`,
  },
  twitter: {
    card: "summary_large_image",
    images: [ogImageUrl],
  },
}

const proof: { value: string; label: string }[] = [
  { label: "shipping production software", value: "6+ years" },
  { label: "GitHub stars across open source", value: "1,000+" },
  { label: "public repositories", value: "250+" },
  { label: "installs across VS Code extensions", value: "10,000+" },
  { label: "weekly npm downloads", value: "30,000+" },
]

// KEEP ORDER: the roles /hire shows, best fit first
const roles = [
  "AI product engineer",
  "Senior full-stack engineer",
  "Founding engineer",
  "Developer-experience engineer",
  "Developer-tools engineer",
  "Platform / product engineer",
  "TypeScript / Next.js engineer",
]

const sections: {
  title: string
  projects: {
    href: string
    title: string
    description: string
    external?: boolean
  }[]
}[] = [
  {
    title: "building",
    projects: [
      {
        title: "ZeroStarter",
        description: "Production-ready SaaS infrastructure with world-class human and agent DX.",
        external: false,
        href: config.app.url,
      },
      {
        title: "Playground",
        description:
          "An agent factory on ZeroStarter where Claude Code sessions plan, build, review and ship software.",
        href: "https://github.com/nrjdalal/playground",
      },
    ],
  },
  {
    title: "working",
    projects: [
      {
        title: "LightWork AI",
        description: "The future of property management.",
        href: "https://lightwork.co",
      },
    ],
  },
  {
    title: "npm",
    projects: [
      {
        title: "GitPick",
        description: "Clone exactly what you need aka straightforward project scaffolding!",
        href: "https://github.com/nrjdalal/gitpick",
      },
      {
        title: "Smart Registry",
        description:
          "A zero-configuration (no registry.json required), shadcn add / open in v0 compatible registry builder.",
        href: "https://github.com/nrjdalal/smart-registry",
      },
      {
        title: "Karabiner Human Config",
        description: "The easiest way to write Karabiner-Elements configuration files, ever!",
        href: "https://github.com/nrjdalal/karabiner-human-config",
      },
      {
        title: "inscope",
        description:
          "Per-workspace identity for Claude Code: each directory auto-resolves its own login, MCP servers, GitHub account, and skills.",
        href: "https://github.com/nrjdalal/inscope",
      },
      {
        title: "pglaunch",
        description:
          "Generate multiple PostgreSQL connection strings/databases using CLI for development environments!",
        href: "https://github.com/nrjdalal/pglaunch",
      },
    ],
  },
  {
    title: "github",
    projects: [
      {
        title: "Spacewall",
        description: "Spacewall is an open-source, Linktree-like website builder.",
        href: "https://github.com/nrjdalal/spacewall",
      },
      {
        title: "Awesome Templates",
        description:
          "Explore a curated collection of up-to-date templates for various projects and frameworks, refreshed every 8 hours.",
        href: "https://github.com/nrjdalal/awesome-templates",
      },
      {
        title: "rdt.li",
        description: "Self hostable, feature rich, minimalistic and open source URL shortener.",
        href: "https://github.com/nrjdalal/rdt-li",
      },
    ],
  },
]

const linkClass = "border-border hover:border-ring border-b transition-colors"

const Section = ({ title, children }: { title: string; children: ReactNode }) => {
  const id = title.replaceAll(" ", "-")
  return (
    <section aria-labelledby={id} className="space-y-8">
      <h2
        id={id}
        className={cn(caveat.className, "text-3xl font-bold tracking-wide text-muted-foreground")}
      >
        {title}
      </h2>
      {children}
    </section>
  )
}

const Page = () => {
  return (
    <>
      <Navbar active="/hire" />
      <main className="min-h-svh bg-background py-24 text-lg text-foreground">
        <div className="container mx-auto max-w-3xl space-y-16 px-4 md:px-6">
          {/* hook */}
          <div className="space-y-8">
            <h1 className={cn(caveat.className, "text-3xl font-bold tracking-wide")}>nrjdalal</h1>

            <div className="space-y-4">
              <p>
                AI-native product engineer building SaaS products, developer tools, and agent
                infrastructure.{" "}
                <span className={cn(lora.className, "font-medium tracking-wide italic")}>
                  I learn by shipping.
                </span>
              </p>
              <p>
                Six-plus years shipping production web apps, internal platforms, open-source
                developer tools, and AI-native systems. Right now I'm a Product Engineer at{" "}
                <a
                  href="https://lightwork.co"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkClass}
                >
                  LightWork AI
                </a>
                , building AI agent tooling and core product surfaces for an AI-powered
                property-management platform.
              </p>
              <p>
                Before that I helped take SaaS and AI products from 0 to 1, shipped scraping- and
                automation-heavy SaaS, and built open-source tools now used by projects including{" "}
                <span className={cn(lora.className, "font-medium tracking-wide italic")}>
                  TanStack, SST, Electric SQL, and Storybook
                </span>
                . I care about clean systems, fast builds, strong types, useful docs, and software
                that survives real users.
              </p>
              <p className="font-medium">
                Available for senior product engineering, full-stack TypeScript, AI tooling,
                developer-experience, and founding-engineer roles.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button
                size="lg"
                variant="secondary"
                render={
                  <a href="https://github.com/nrjdalal" target="_blank" rel="noopener noreferrer" />
                }
              >
                <RiGithubFill />
                GitHub
              </Button>
              <Button
                size="lg"
                variant="secondary"
                render={
                  <a href="https://x.com/nrjdalal" target="_blank" rel="noopener noreferrer" />
                }
              >
                <RiTwitterXFill />
                @nrjdalal
              </Button>
              <Button
                size="lg"
                variant="secondary"
                render={
                  <a
                    href="https://linkedin.com/in/nrjdalal"
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                }
              >
                <RiLinkedinFill />
                LinkedIn
              </Button>
              <Button
                size="lg"
                variant="secondary"
                render={<a href="mailto:nrjdalal.dev@gmail.com" />}
              >
                <RiMailLine />
                nrjdalal.dev@gmail.com
              </Button>
              <Button size="lg" variant="secondary" render={<Link href="/resume" />}>
                <RiFileTextLine />
                Resume
              </Button>
            </div>
          </div>

          {/* proof */}
          <div className="grid grid-cols-2 gap-x-8 gap-y-8 sm:grid-cols-3">
            {proof.map((stat) => (
              <div key={stat.value} className="space-y-1">
                <div className="text-2xl font-semibold tracking-tight">{stat.value}</div>
                <div className="text-sm text-muted-foreground">{stat.label}</div>
              </div>
            ))}
          </div>

          {/* work */}
          <div className="grid gap-8 sm:grid-cols-2">
            {sections.map((section) => (
              <Section key={section.title} title={section.title}>
                {section.projects.map((project) => (
                  <div key={project.title} className="space-y-2">
                    {project.external === false ? (
                      <Link href={project.href} className={linkClass}>
                        {project.title}
                      </Link>
                    ) : (
                      <>
                        <a
                          href={project.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={linkClass}
                        >
                          {project.title}
                        </a>
                        <RiArrowRightUpLine className="mb-2 inline size-4 text-muted-foreground" />
                      </>
                    )}
                    <p className="mt-2 text-muted-foreground">{project.description}</p>
                  </div>
                ))}
              </Section>
            ))}
          </div>

          <Section title="writing">
            <div className="space-y-2">
              <Link href="/blog/a-biography-written-in-code" className={linkClass}>
                A Biography Written in Code
              </Link>
              <p className="mt-2 text-muted-foreground">
                The résumé is the clean version. The real one is six years, 250 repositories, and
                the path from shell scripts to AI-agent infrastructure, the mistakes and patterns
                behind the output. Read it if you want to understand how I think, not just what I
                shipped.
              </p>
            </div>
          </Section>

          <Section title="hire me">
            <div className="space-y-4">
              <p>
                I'm best suited for teams building ambitious products with a small, high-agency
                engineering group. I can own features end to end, move between frontend and backend
                without handoff friction, and build the internal tooling that keeps a team fast,
                especially with TypeScript-heavy systems, AI product workflows, developer
                experience, monorepos, scraping and data pipelines, or turning early ambiguity into
                something shippable.
              </p>
              <p className="text-muted-foreground">{roles.join(" · ")}</p>
              <p>
                <span className={cn(lora.className, "font-medium tracking-wide italic")}>
                  The speed of a builder, the taste of someone who maintains tools for other
                  developers, and the judgment that comes from shipping enough software to know
                  where the sharp edges are.
                </span>
              </p>
            </div>
          </Section>

          <Section title="hobbies">
            <div className="space-y-4">
              <p>
                When I'm not coding, you'll find me consuming content and playing games.{" "}
                <span className={cn(lora.className, "font-medium tracking-wide italic")}>
                  This year, I want to travel more and explore new places
                </span>
                .
              </p>
              <p className="text-muted-foreground">
                Lost touch with fitness somewhere along the way - working on getting back to it.
              </p>
            </div>
          </Section>

          <Section title="connect">
            <p>
              Want to chat? Leave a message on{" "}
              <a
                href="https://x.com/nrjdalal"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="X (Twitter)"
                className={linkClass}
              >
                <RiTwitterXFill className="-mt-1 inline size-5" />
              </a>{" "}
              or send an email to{" "}
              <a href="mailto:nrjdalal.dev@gmail.com" className={linkClass}>
                nrjdalal.dev@gmail.com
              </a>
              .
            </p>
          </Section>
        </div>
      </main>
    </>
  )
}

export default Page
