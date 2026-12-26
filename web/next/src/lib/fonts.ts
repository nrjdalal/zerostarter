import localFont from "next/font/local"

export const dmSans = localFont({
  src: "../fonts/dm-sans-latin-wght-normal.woff2",
  variable: "--font-dm-sans",
  weight: "100 1000",
})

// WHY: the italic is a face of the family that next/font names after the export above, declared alone so that only a page that draws it loads it.
export const dmSansItalic = localFont({
  adjustFontFallback: false,
  declarations: [{ prop: "font-family", value: "dmSans" }],
  preload: false,
  src: "../fonts/dm-sans-latin-wght-italic.woff2",
  style: "italic",
  weight: "100 1000",
})

export const jetbrainsMono = localFont({
  adjustFontFallback: false,
  fallback: ["jetbrainsMono Fallback"],
  preload: false,
  src: "../fonts/jetbrains-mono-latin-wght-normal.woff2",
  variable: "--font-jetbrains-mono",
  weight: "100 800",
})
