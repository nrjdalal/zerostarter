import { definePackageConfig } from "@packages/tooling/tsdown"

// WHY: a file goes in this package only when both the API and the web app import it; packages/auth counts as the API.
export default definePackageConfig({ entry: ["src/errors.ts"], unbundle: true })
