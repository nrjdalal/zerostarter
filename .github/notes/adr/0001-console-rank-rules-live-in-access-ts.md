# 0001. The console's rank rules live in access.ts, and the admin plugin holds no statements

Status: accepted

## Context

Better Auth's admin plugin mounts `/api/auth/admin/*` and authorizes on statements alone. It has no notion of rank, of the actor's position relative to the target, or of the last owner. With the stock `adminAc`, one set-role request made an admin an owner (verified before the statements were narrowed).

## Decision

Every rung holds no statements. The rank rules are pure functions in `packages/auth/src/access.ts`: the ladder, the rank comparison, `refuseRoleChange`, `refuseBan` and the allowlist matching. The console routes (`api/hono/src/routers/admin.ts`) and the console gate (`requireConsoleRole` in `packages/auth/src/hono.ts`) call them, and so does the web, so a menu never offers what the server refuses. The plugin keeps only the `role`, `banned`, `banReason` and `banExpires` columns and its check that refuses a banned user. Only the database lookups, such as the last-owner count, stay in the routes.

## Consequences

A second rank comparison written inline is how a lower rung quietly gains a power, so every comparison goes through access.ts. A fork that wants the plugin's own endpoints widens one statement at a time and accepts that the ladder does not constrain them (`packages/auth/src/schema.ts`).
