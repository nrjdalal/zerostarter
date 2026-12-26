import { site } from "@packages/config/site"

// WHY: an auth gate's fallback streams before the gate answers, so it reads nothing in the browser and names no area that a refused visitor could learn of.
export const LoadingScreen = () => {
  const logo =
    // oxlint-disable-next-line import/namespace -- a project may have no logo
    "logo" in site && site.logo && `background:url('${site.logo}') center/80px no-repeat;`

  return (
    <div id="loading" role="status" className="fixed inset-0">
      {/* WHY: the styles travel in the screen's own HTML, so a page without the screen loads none of them. Grey at 60% opacity, a logo or a name in the text colour reads as `text-muted-foreground`, in light and in dark. */}
      <style>
        {`#loading{${logo || ""}animation:load-in 0s .4s both}@keyframes load-in{0%{opacity:0;filter:grayscale(1)}11%{opacity:.6;filter:grayscale(1)}}@keyframes load-on{50%{opacity:.75}}@media(prefers-reduced-motion:no-preference){#loading{animation:load-in 1.8s .4s ease-in-out both,load-on 2.4s 2.5s ease-in-out infinite}}`}
      </style>
      <span className="sr-only">Loading</span>
      {!logo && (
        <span
          aria-hidden="true"
          className="grid h-full place-content-center text-center font-heading text-2xl font-bold"
        >
          {site.name}
        </span>
      )}
    </div>
  )
}
