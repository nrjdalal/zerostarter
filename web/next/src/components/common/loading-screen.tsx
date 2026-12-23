import { site } from "@packages/config/site"
import { cn } from "cn"

// WHY: an auth gate's fallback streams before the gate answers, so it reads nothing in the browser and names no area that a refused visitor could learn of.
export const LoadingScreen = () => {
  // WHY: a project's own site.ts may hold no logo, so its type cannot be counted on here.
  const logo = "logo" in site && typeof site.logo === "string" && `url(${site.logo})`

  const fade =
    "absolute inset-0 animate-in delay-500 duration-1600 ease-in-out fill-mode-backwards fade-in motion-reduce:animate-none"

  return (
    <div role="status">
      <span className="sr-only">Loading</span>
      <div
        aria-hidden="true"
        className="fixed inset-0 grid animate-in place-content-center delay-300 duration-200 fill-mode-backwards fade-in"
      >
        <div className="relative animate-out font-heading text-2xl font-bold delay-2400 duration-1200 ease-in-out direction-alternate fade-out-75 repeat-infinite motion-reduce:animate-none">
          {logo ? (
            <>
              <span
                className="block size-20 bg-muted-foreground mask-exclude [mask-mode:luminance,alpha] mask-contain mask-center mask-no-repeat dark:mask-intersect dark:[mask-mode:luminance]"
                style={{ maskImage: `${logo}, ${logo}` }}
              />
              <span
                className={cn(fade, "bg-contain bg-center bg-no-repeat")}
                style={{ backgroundImage: logo }}
              />
            </>
          ) : (
            <>
              <span className="text-muted-foreground">{site.name}</span>
              <span className={fade}>{site.name}</span>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
