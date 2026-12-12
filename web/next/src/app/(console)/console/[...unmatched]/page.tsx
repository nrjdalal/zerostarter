import { notFound } from "next/navigation"

// WHY: allowed to block, since the page only ever answers notFound(), which leaves instant validation no segment to render.
export const instant = false

// Catch-all so an unknown console path still renders inside the console layout and lands in its not-found boundary. Without it Next has no route to match, falls through to the global 404, and answers differently from a path that exists but sits above the viewer's rung, which is enough to enumerate which console pages are real. Specific segments win over a catch-all, so no existing route is affected.
const Page = () => {
  notFound()
}

export default Page
