import { cn } from "cn"

const shikiReset =
  "[&_pre]:m-0! [&_pre]:overflow-visible! [&_pre]:bg-transparent! [&_pre]:p-0! [&_pre]:font-mono! [&_pre]:text-sm!"

// Focusable with an accessible name, since overflow no keyboard can reach is a dead focus stop.
export const ShikiRegion = ({
  html,
  label,
  className,
}: {
  className?: string
  html: string
  label: string
}) => {
  return (
    <div
      aria-label={label}
      className={cn(
        "overflow-x-auto py-5 outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
        shikiReset,
        className,
      )}
      dangerouslySetInnerHTML={{ __html: html }}
      role="region"
      style={{ colorScheme: "light dark" }}
      tabIndex={0}
    />
  )
}
