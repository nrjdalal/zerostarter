"use client"

import type { Session } from "@packages/auth"
import { isBanned } from "@packages/auth/access"
import { features, site } from "@packages/config/site"
import type { Feature } from "@packages/config/site"
import {
  RiArrowRightUpLine,
  RiDiscordFill,
  RiGithubFill,
  RiMenuLine,
  RiTwitterXFill,
} from "@remixicon/react"
import { useQuery } from "@tanstack/react-query"
import { cn } from "cn"
import Link from "next/link"
import { usePathname, useSelectedLayoutSegment } from "next/navigation"
import { useEffect, useState } from "react"

import { Access } from "@/components/common/access"
import { ForesightLink } from "@/components/common/foresight-link"
import { ModeToggle } from "@/components/common/mode-toggle"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Spinner } from "@/components/ui/spinner"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { authClient } from "@/lib/auth/client"
import { isActive } from "@/lib/utils"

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

const inShell = (area: string | null) => area === "(console)" || area === "(protected)"

export const Navbar = () => {
  return inShell(useSelectedLayoutSegment()) ? null : <SiteNavbar />
}

export const GateNavbar = () => {
  return inShell(useSelectedLayoutSegment()) ? <SiteNavbar /> : null
}

export const SiteNavbar = () => {
  const pathname = usePathname()
  const { data: session, isPending } = useQuery({
    queryFn: async () => {
      const { data, error } = await authClient.getSession({ query: { disableCookieCache: true } })
      if (error) throw new Error(error.message)
      return data as Session | null
    },
    queryKey: ["navbar-session"],
  })

  const [toDashboard, setToDashboard] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    setToDashboard(false)
  }, [pathname])

  // A link with a `feature` is shown only when that feature is enabled; /hire has none, so it always shows (and is stripped from forks by the CLI).
  const allNavLinks: {
    href: string
    label: string
    external?: boolean
    feature?: Feature
    predict?: true
  }[] = [
    { feature: "docs", href: "/docs", label: "Documentation", predict: true },
    { external: true, feature: "apiDocs", href: "/api/docs", label: "API Docs" },
    { feature: "blog", href: "/blog", label: "Blog", predict: true },
    { href: "/hire", label: "Hire", predict: true },
  ]
  const navLinks = allNavLinks.filter((link) => !link.feature || features[link.feature])

  return (
    <header className="fixed top-0 left-0 z-50 w-full border-b bg-background">
      <div className="flex min-h-14 items-center justify-between pr-5 pl-3.5">
        <Link href="/" className="flex items-center gap-2 font-bold">
          {site.name}
        </Link>
        <div className="flex items-center gap-2.5">
          {/* Desktop Navigation */}
          <nav aria-label="Main navigation" className="mx-5 hidden items-center gap-8 lg:flex">
            {navLinks.map((link) => {
              const active = !link.external && isActive(pathname, link.href, { exact: false })
              if (link.external) {
                return (
                  <a
                    key={link.href}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-foreground/60 transition-colors hover:text-foreground/80"
                  >
                    {link.label}
                    <RiArrowRightUpLine className="-mt-3 inline size-3.5" />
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
                    active ? "text-foreground" : "text-foreground/60 hover:text-foreground/80",
                  )}
                >
                  {link.label}
                </NavLink>
              )
            })}
          </nav>

          {/* Social Links */}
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
          ) : session?.user && !isBanned(session.user) ? (
            <Button
              role="link"
              className="w-24"
              variant="outline"
              onClick={() => setToDashboard(true)}
              render={<Link href="/dashboard" />}
            >
              {toDashboard ? (
                <Spinner />
              ) : (
                <span className="animate-in duration-1000 fade-in">Dashboard</span>
              )}
            </Button>
          ) : (
            <Access labelClassName="animate-in fade-in duration-1000" />
          )}

          <div className="lg:-mr-2.5">
            <ModeToggle />
          </div>

          {/* Mobile Navigation */}
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              render={
                <Button
                  className="-mr-2.5 size-8 lg:hidden [&_svg]:size-4!"
                  aria-label="Open menu"
                  size="sm"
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
                {navLinks.map((link) => {
                  const active = !link.external && isActive(pathname, link.href, { exact: false })
                  if (link.external) {
                    return (
                      <a
                        key={link.href}
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-foreground/60 transition-colors hover:text-foreground/80"
                        onClick={() => setOpen(false)}
                      >
                        {link.label}
                        <RiArrowRightUpLine className="-mt-3 inline size-3.5" />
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
                        active ? "text-foreground" : "text-foreground/60 hover:text-foreground/80",
                      )}
                      onClick={() => setOpen(false)}
                    >
                      {link.label}
                    </NavLink>
                  )
                })}
                {site.social.github && (
                  <Button
                    role="link"
                    size="sm"
                    className="mt-2 w-fit"
                    onClick={() => setOpen(false)}
                    render={
                      <a href={site.social.github} target="_blank" rel="noopener noreferrer" />
                    }
                  >
                    <RiGithubFill className="size-4" />
                    Get {site.name}
                  </Button>
                )}
              </nav>
              {/* Mobile Social Links */}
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
