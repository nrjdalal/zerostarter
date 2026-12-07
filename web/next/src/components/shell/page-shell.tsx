import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import * as React from "react"

const pageShellVariants = cva("mx-auto w-full p-4 sm:p-6", {
  defaultVariants: {
    size: "md",
  },
  variants: {
    size: {
      full: "max-w-none",
      lg: "max-w-6xl",
      md: "max-w-4xl",
      sm: "max-w-2xl",
    },
  },
})

// The content container for a protected (dashboard/console) page: owns centering, width, and padding so pages never hand-roll mx-auto/max-w/p-* classes.
const PageShell = ({
  className,
  size,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof pageShellVariants>) => {
  return (
    <div data-slot="page-shell" className={cn(pageShellVariants({ size }), className)} {...props} />
  )
}

export { PageShell, pageShellVariants }
