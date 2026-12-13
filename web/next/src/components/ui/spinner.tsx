import { RiLoaderLine } from "@remixicon/react"
import type { RemixiconComponentType } from "@remixicon/react"
import { cn } from "cn"

const Spinner = ({ className, ...props }: React.ComponentProps<RemixiconComponentType>) => {
  return (
    <RiLoaderLine
      aria-label="Loading"
      className={cn("size-4 animate-spin", className)}
      data-slot="spinner"
      role="status"
      {...props}
    />
  )
}

export { Spinner }
