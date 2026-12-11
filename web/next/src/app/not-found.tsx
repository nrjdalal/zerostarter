import { GateNavbar } from "@/components/common/navbar"
import { RouteNotFound } from "@/components/common/route-not-found"

// Without this Next serves its own bare document (<html id="__next_error__">), which renders outside the root layout: no theme class, no fonts, so a 404 flashes white before or instead of the app's own styling. This one renders inside the layout, so it is themed like the rest of the app. It reaches the HTML only for a path no route matches. A notFound() thrown outside any Suspense boundary, a docs or blog page's, still arrives in Next's internal fallback and shows the nearest not-found after hydration, which is the flash tracked in .github/notes/plans/console-notfound-status.md; the dashboard's and the console's gates read under Suspense, so theirs renders in the themed document, with the navbar GateNavbar gives back.
// It carries the main landmark itself, since nothing above it does: the root layout stops at <body>.
const NotFound = () => {
  return (
    <>
      <GateNavbar />
      <main className="flex min-h-svh flex-col">
        <RouteNotFound
          action="Back home"
          className="flex-1"
          description="This page does not exist, or it moved. Check the address, or head back to the start."
          href="/"
          title="Page not found"
        />
      </main>
    </>
  )
}

export default NotFound
