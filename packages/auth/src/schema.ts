import type { BetterAuthOptions } from "better-auth"
import {
  admin as adminPlugin,
  openAPI as openAPIPlugin,
  organization as organizationPlugin,
} from "better-auth/plugins"
import { userAc } from "better-auth/plugins/admin/access"

import { ACCESS_ROLE, CONSOLE_ROLES, roleAtLeast } from "@/access"

export const adapterConfig = { provider: "pg" } as const

// Everything that decides the database schema, in one place, so the auth instance and the schema generator read one declaration: the plugins, with the tables and columns they bring, and the app's own columns. packages/db/src/schema/auth.ts is generated from it (bun run sync:auth-schema) and never edited by hand. Nothing here may reach the database: the auth CLI loads this file under Node through auth-schema.config.ts, which says why the db client cannot come along.
export const schemaOptions = {
  plugins: [
    openAPIPlugin(),
    organizationPlugin({
      teams: { enabled: true },
    }),
    // No statements on any rung: the plugin authorizes on statements alone and knows no rank, so the console's own routes enforce the ladder.
    adminPlugin({
      // Derived, not restated: the rungs the plugin treats as admin are the rungs the ladder admits to Access, and every rung is declared so the plugin's own validation passes.
      adminRoles: CONSOLE_ROLES.filter((role) => roleAtLeast(role, ACCESS_ROLE)),
      roles: Object.fromEntries(CONSOLE_ROLES.map((role) => [role, userAc])),
    }),
  ],
  // The console's own columns on user, declared here so the generated schema carries them, never accepted from a client: deleteAt is when the account closes, set by the person's own request and returned to them, roleSetAt is stamped by every deliberate rung change and lastActiveAt by every session write (last-active.ts) so the users list sorts on a column, and neither of these two is returned.
  user: {
    additionalFields: {
      deleteAt: { input: false, required: false, type: "date" },
      lastActiveAt: { input: false, required: false, returned: false, type: "date" },
      roleSetAt: { input: false, required: false, returned: false, type: "date" },
    },
  },
} satisfies Pick<BetterAuthOptions, "plugins" | "user">
