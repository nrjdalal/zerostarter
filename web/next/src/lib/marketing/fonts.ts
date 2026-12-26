import localFont from "next/font/local"

// Author-only fonts for /hire and /resume, kept out of lib/fonts.ts on purpose: next/font scopes a font's preload to the routes whose module graph instantiates it, and the root layout imports lib/fonts.ts, so any font declared there with its preload on loads on every page (the landing) and wastes ~116KB. Only these two pages and their shared components/marketing/author-page.tsx import this module, so their preload stays scoped to /hire and /resume. Wholesale fork-excluded via .gitpickignore.
export const caveat = localFont({
  src: "../../fonts/marketing/caveat-latin-wght-normal.woff2",
  variable: "--font-caveat",
  weight: "400 700",
})

export const lora = localFont({
  adjustFontFallback: "Times New Roman",
  src: "../../fonts/marketing/lora-latin-wght-italic.woff2",
  style: "italic",
  variable: "--font-lora",
  weight: "400 700",
})
