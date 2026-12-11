import RootNotFound from "@/app/not-found"
import { SiteNavbar } from "@/components/common/navbar"

// Answers a viewer the console's layout refuses: that notFound() is thrown above the console's own not-found, so it lands here, outside the shell. The root layout hides the site navbar for the console's area, so this page carries it, as the root not-found has it for an unknown path.
const NotFound = () => {
  return (
    <>
      <SiteNavbar />
      <RootNotFound />
    </>
  )
}

export default NotFound
