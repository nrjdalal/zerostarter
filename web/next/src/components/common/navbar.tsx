"use client"

import type { Session } from "@packages/auth"
import { isBanned, isClosed } from "@packages/auth/access"
import { features, site } from "@packages/config/site"
import type { Feature } from "@packages/config/site"
import {
  RiDiscordFill,
  RiExternalLinkLine,
  RiGithubFill,
  RiMenuLine,
  RiTwitterXFill,
} from "@remixicon/react"
import { useQuery } from "@tanstack/react-query"
import { cn } from "cn"
import type { Route } from "next"
import Link, { useLinkStatus } from "next/link"
import { useState } from "react"

import { Access } from "@/components/common/access"
import { ForesightLink } from "@/components/common/foresight-link"
import { ModeToggle } from "@/components/common/mode-toggle"
import { Button, buttonVariants } from "@/components/ui/button"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Spinner } from "@/components/ui/spinner"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { authClient } from "@/lib/auth/client"

const socialLinks = [
  {
    href: site.social.discord,
    icon: RiDiscordFill,
    label: "Discord",
  },
  {
    href: site.social.github,
    icon: RiGithubFill,
    label: "GitHub",
  },
  {
    href: site.social.x,
    icon: RiTwitterXFill,
    label: "X",
  },
]

const SocialLinks = ({ onClick }: { onClick?: () => void }) => {
  return (
    <div className="flex items-center gap-5 lg:gap-3">
      {socialLinks
        .filter((link) => link.href)
        .map((link) => (
          <Tooltip key={link.href}>
            <TooltipTrigger
              render={
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-foreground/60 transition-colors hover:text-foreground"
                  aria-label={link.label}
                  onClick={onClick}
                />
              }
            >
              <link.icon className="size-6" aria-hidden="true" />
            </TooltipTrigger>
            <TooltipContent>{link.label}</TooltipContent>
          </Tooltip>
        ))}
    </div>
  )
}

// A link with a `feature` is shown only when that feature is enabled; /hire has none, so it always shows (and is stripped from forks by the CLI).
const allNavLinks: {
  href: Route
  label: string
  external?: boolean
  feature?: Feature
  predict?: true
}[] = [
  { feature: "docs", href: "/docs" as Route, label: "Documentation", predict: true },
  { external: true, feature: "apiDocs", href: "/api/docs" as Route, label: "API Docs" },
  { feature: "blog", href: "/blog" as Route, label: "Blog", predict: true },
  { href: "/hire", label: "Hire", predict: true },
]
const navLinks = allNavLinks.filter((link) => !link.feature || features[link.feature])

const NavLinks = ({ active, onNavigate }: { active?: string; onNavigate?: () => void }) => {
  return navLinks.map((link) => {
    if (link.external) {
      return (
        <a
          key={link.href}
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-foreground/60 transition-colors hover:text-foreground/80"
          onClick={onNavigate}
        >
          {link.label}
          <RiExternalLinkLine className="-mt-3 inline size-3.5" />
        </a>
      )
    }
    const NavLink = link.predict ? ForesightLink : Link
    return (
      <NavLink
        key={link.href}
        href={link.href}
        className={cn(
          "font-medium transition-colors",
          link.href === active ? "text-foreground" : "text-foreground/60 hover:text-foreground/80",
        )}
        onClick={onNavigate}
      >
        {link.label}
      </NavLink>
    )
  })
}

const DashboardLabel = ({ className }: { className?: string }) => {
  return useLinkStatus().pending ? <Spinner /> : <span className={className}>Dashboard</span>
}

export const Navbar = ({ active }: { active?: string }) => {
  const { data: session, isPending } = useQuery({
    queryFn: async () => {
      const { data, error } = await authClient.getSession({ query: { disableCookieCache: true } })
      if (error) throw error
      return data as Session | null
    },
    queryKey: ["navbar-session"],
  })

  const [open, setOpen] = useState(false)
  // WHY: a page that opens with the session already read shows its label at once, so a click on the logo does not blink. The class goes once the fade ends, since a page brought back by the Back button would run it again.
  const [fade, setFade] = useState(isPending ? "animate-in fade-in duration-1000" : undefined)

  return (
    <header
      className="fixed top-0 left-0 z-50 w-full border-b bg-background"
      onAnimationEnd={() => setFade(undefined)}
    >
      <div className="flex min-h-14 items-center justify-between pr-5 pl-3.5">
        <Link href="/" className="flex items-center gap-2 font-bold">
          {site.name}
        </Link>
        <div className="flex items-center gap-2.5">
          <nav aria-label="Main navigation" className="mx-5 hidden items-center gap-8 lg:flex">
            <NavLinks active={active} />
          </nav>

          <div className="mr-5 hidden items-center gap-2.5 lg:flex">
            <SocialLinks />
          </div>

          {/* Shell paints immediately; only the label fades in once auth resolves, so the box never pops and a logged-in user never sees a flash of Login. */}
          {isPending ? (
            <Button
              className="pointer-events-none w-24"
              variant="outline"
              aria-hidden
              tabIndex={-1}
            />
          ) : session?.user && !isBanned(session.user) && !isClosed(session.user) ? (
            <Link href="/dashboard" className={cn(buttonVariants({ variant: "outline" }), "w-24")}>
              <DashboardLabel className={fade} />
            </Link>
          ) : (
            <Access labelClassName={fade} />
          )}

          <div className="lg:-mr-2.5">
            <ModeToggle />
          </div>

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              render={
                <Button
                  className="-mr-2.5 lg:hidden"
                  aria-label="Open menu"
                  size="icon"
                  variant="outline"
                />
              }
            >
              <RiMenuLine aria-hidden="true" />
            </SheetTrigger>
            <SheetContent side="right">
              <SheetHeader>
                <SheetTitle
                  render={
                    <Link
                      href="/"
                      className="-mt-1 flex items-center gap-2 text-2xl font-bold"
                      onClick={() => setOpen(false)}
                    />
                  }
                >
                  {site.name}
                </SheetTitle>
              </SheetHeader>
              <nav className="ml-4 flex flex-col gap-5">
                <NavLinks active={active} onNavigate={() => setOpen(false)} />
                {site.social.github && (
                  <a
                    href={site.social.github}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(buttonVariants({ size: "sm" }), "mt-2 w-fit")}
                    onClick={() => setOpen(false)}
                  >
                    <RiGithubFill className="size-4" />
                    Get {site.name}
                  </a>
                )}
              </nav>
              <div className="mt-2.5 ml-4 flex items-center gap-2.5">
                <SocialLinks onClick={() => setOpen(false)} />
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  )
}
