import { RiArrowLeftSLine, RiArrowRightSLine, RiMoreLine } from "@remixicon/react"
import { cn } from "cn"
import type { ComponentProps } from "react"

import { Button } from "@/components/ui/button"

const Pagination = ({ className, ...props }: ComponentProps<"nav">) => {
  return (
    <nav
      aria-label="pagination"
      className={cn("mx-auto flex w-full justify-center", className)}
      data-slot="pagination"
      role="navigation"
      {...props}
    />
  )
}

const PaginationContent = ({ className, ...props }: ComponentProps<"ul">) => {
  return (
    <ul
      className={cn("flex items-center gap-0.5", className)}
      data-slot="pagination-content"
      {...props}
    />
  )
}

const PaginationItem = ({ ...props }: ComponentProps<"li">) => {
  return <li data-slot="pagination-item" {...props} />
}

type PaginationLinkProps = {
  isActive?: boolean
} & ComponentProps<"a"> &
  Pick<ComponentProps<typeof Button>, "size">

const PaginationLink = ({ className, isActive, size = "icon", ...props }: PaginationLinkProps) => {
  return (
    <Button
      className={cn(className)}
      nativeButton={false}
      render={
        <a
          aria-current={isActive ? "page" : undefined}
          data-active={isActive}
          data-slot="pagination-link"
          {...props}
        />
      }
      size={size}
      variant={isActive ? "outline" : "ghost"}
    />
  )
}

const PaginationPrevious = ({
  className,
  text = "Previous",
  ...props
}: { text?: string } & ComponentProps<typeof PaginationLink>) => {
  return (
    <PaginationLink
      aria-label="Go to previous page"
      className={cn("pl-1.5!", className)}
      size="default"
      {...props}
    >
      <RiArrowLeftSLine data-icon="inline-start" />
      <span className="hidden sm:block">{text}</span>
    </PaginationLink>
  )
}

const PaginationNext = ({
  className,
  text = "Next",
  ...props
}: { text?: string } & ComponentProps<typeof PaginationLink>) => {
  return (
    <PaginationLink
      aria-label="Go to next page"
      className={cn("pr-1.5!", className)}
      size="default"
      {...props}
    >
      <span className="hidden sm:block">{text}</span>
      <RiArrowRightSLine data-icon="inline-end" />
    </PaginationLink>
  )
}

const PaginationEllipsis = ({ className, ...props }: ComponentProps<"span">) => {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-8 items-center justify-center [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      data-slot="pagination-ellipsis"
      {...props}
    >
      <RiMoreLine />
      <span className="sr-only">More pages</span>
    </span>
  )
}

export {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
}
