import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { RiArrowRightSLine, RiMoreLine } from "@remixicon/react"
import { cn } from "cn"
import type { ComponentProps } from "react"

const Breadcrumb = ({ className, ...props }: ComponentProps<"nav">) => {
  return <nav aria-label="breadcrumb" className={cn(className)} data-slot="breadcrumb" {...props} />
}

const BreadcrumbList = ({ className, ...props }: ComponentProps<"ol">) => {
  return (
    <ol
      className={cn(
        "flex flex-wrap items-center gap-1.5 text-sm wrap-break-word text-muted-foreground",
        className,
      )}
      data-slot="breadcrumb-list"
      {...props}
    />
  )
}

const BreadcrumbItem = ({ className, ...props }: ComponentProps<"li">) => {
  return (
    <li
      className={cn("inline-flex items-center gap-1", className)}
      data-slot="breadcrumb-item"
      {...props}
    />
  )
}

const BreadcrumbLink = ({ className, render, ...props }: useRender.ComponentProps<"a">) => {
  return useRender({
    defaultTagName: "a",
    props: mergeProps<"a">(
      {
        className: cn("transition-colors hover:text-foreground", className),
      },
      props,
    ),
    render,
    state: {
      slot: "breadcrumb-link",
    },
  })
}

const BreadcrumbPage = ({ className, ...props }: ComponentProps<"span">) => {
  return (
    <span
      aria-current="page"
      aria-disabled="true"
      className={cn("font-normal text-foreground", className)}
      data-slot="breadcrumb-page"
      role="link"
      {...props}
    />
  )
}

const BreadcrumbSeparator = ({ children, className, ...props }: ComponentProps<"li">) => {
  return (
    <li
      aria-hidden="true"
      className={cn("[&>svg]:size-3.5", className)}
      data-slot="breadcrumb-separator"
      role="presentation"
      {...props}
    >
      {children ?? <RiArrowRightSLine />}
    </li>
  )
}

const BreadcrumbEllipsis = ({ className, ...props }: ComponentProps<"span">) => {
  return (
    <span
      aria-hidden="true"
      className={cn("flex size-5 items-center justify-center [&>svg]:size-4", className)}
      data-slot="breadcrumb-ellipsis"
      role="presentation"
      {...props}
    >
      <RiMoreLine />
      <span className="sr-only">More</span>
    </span>
  )
}

export {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
}
