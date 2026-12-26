// WHY: add a flag here as one entry, then run `bun run sync`
export const FEATURES = [
  {
    name: "allowlist",
    forkDefault: false,
    help: "Console access by email domain or address",
    key: "allowlist",
    label: "Allowlist (grant console access by domain)",
    off: "the API 404s, the console page renders the not-found, the nav drops it, and console access is granted per person only",
    surface:
      "Console > Access > Allowlist, `/api/v1/admin/allowlist*`, and the console grant it drives",
  },
  {
    name: "API reference",
    forkDefault: true,
    help: "The /api/docs API reference",
    key: "apiDocs",
    label: "API docs",
    off: 'all 404 and the navbar "API Docs" link is hidden',
    surface:
      "`/api/docs` Scalar reference UI, the `/api/openapi.json` spec, `/api/auth/reference` and `/api/auth/open-api/*`",
  },
  {
    name: "blog",
    forkDefault: true,
    help: "The /blog",
    key: "blog",
    label: "Blog",
    off: "`/blog` 404s, the navbar link, `/og/blog`, sitemap, and `llms.txt` blog entries all drop",
    surface: "`/blog` and its posts",
  },
  {
    name: "docs",
    forkDefault: true,
    help: "The /docs",
    key: "docs",
    label: "Docs",
    off: "`/docs` 404s, the navbar link, `/og/docs`, search (`/api/search`), sitemap, and `llms.txt` docs entries all drop",
    surface: "`/docs`",
  },
  {
    name: "internal docs",
    forkDefault: true,
    help: "The /console/docs internal docs",
    key: "internalDocs",
    label: "Internal (console) docs",
    off: "the console docs render the not-found page and their search (`/api/console/search`) 404s",
    surface: "`/console/docs` (internal docs, member and above)",
  },
  {
    name: "organizations",
    forkDefault: false,
    help: "Organizations and teams, with the dashboard org switcher",
    key: "organizations",
    label: "Organizations (and teams)",
    off: "those routes 404, and the dashboard drops the switcher and stops restoring the last active org; the plugin and its tables stay, so turning it on needs no migration",
    surface:
      "Organizations and teams: the dashboard org switcher and Better Auth's `/api/auth/organization/*`",
  },
  {
    name: "waitlist",
    forkDefault: false,
    help: "The /waitlist (off leaves a plain landing home)",
    key: "waitlist",
    label: "Waitlist (else a plain landing home)",
    off: "`/waitlist` and `/api/waitlist` 404, the console page renders the not-found, the nav drops it, and a fresh fork's home becomes a plain landing page",
    surface:
      "`/waitlist` page and its API, plus Console > Waitlist > Signups and `/api/v1/admin/waitlist*`",
  },
] as const

export type FeatureKey = (typeof FEATURES)[number]["key"]
