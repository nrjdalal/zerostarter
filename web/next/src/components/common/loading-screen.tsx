import { site } from "@packages/config/site"

// WHY: the keyframes travel in the screen's own HTML, so a page without the screen loads none of them. At 58% opacity a logo in the text colour reads as `text-muted-foreground`, in light and in dark.
const css =
  "@keyframes load-in{0%{opacity:0}11%{opacity:.58}}@keyframes load-on{50%{opacity:.75}}@media(prefers-reduced-motion:reduce){@keyframes load-in{0%{opacity:0}11%{opacity:1}}@keyframes load-on{}}"

// WHY: an auth gate's fallback streams before the gate answers, so it reads nothing in the browser and names no area that a refused visitor could learn of.
export const LoadingScreen = () => (
  <div
    role="status"
    className="fixed inset-0 grid place-content-center"
    style={{
      animation: "load-in 1.8s .3s ease-in-out both,load-on 2.4s 2.4s ease-in-out infinite",
    }}
  >
    <style>{css}</style>
    <span className="sr-only">Loading</span>
    {"logo" in site && typeof site.logo === "string" ? (
      <span
        style={{ background: `url(${site.logo}) center/contain no-repeat`, height: 80, width: 80 }}
      />
    ) : (
      <span aria-hidden="true" className="font-heading text-2xl font-bold">
        {site.name}
      </span>
    )}
  </div>
)
