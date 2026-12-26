import { createAuthMiddleware } from "better-auth/api"

// WHY: an after hook runs for a refused call too, and that one must log out nobody.
export const logOutOthers = createAuthMiddleware(async ({ context, path }) => {
  const { adapter, returned, session } = context
  if (path !== "/revoke-other-sessions" || !session || returned instanceof Error) return
  await adapter.deleteMany({
    model: "session",
    where: [
      { field: "userId", value: session.user.id },
      { field: "token", operator: "ne", value: session.session.token },
    ],
  })
})
