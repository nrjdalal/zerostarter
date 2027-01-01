"use client"

import { dayAndTime } from "@/lib/time"

// WHY: the server does not know the reader's time zone, so the page comes with UTC and a script that writes the reader's own time while the page is still being read, before anything is painted.
const inScript = `<script>{const t=document.currentScript.parentNode;t.textContent=(${dayAndTime})(t.dateTime)}</script>`

export const LocalTime = ({ value }: { value: Date | string }) => {
  const at = new Date(value).toISOString()
  const html =
    typeof window === "undefined" ? `${dayAndTime(at, "UTC")} UTC${inScript}` : dayAndTime(at)
  return (
    <time
      className="whitespace-nowrap"
      dangerouslySetInnerHTML={{ __html: html }}
      dateTime={at}
      suppressHydrationWarning
    />
  )
}
