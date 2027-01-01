// WHY: the one list of every code that the API can put in the { error } envelope, so the type, the OpenAPI schema and the web client stay the same. "ERROR" is the catch-all for an HTTPException whose status api/hono/src/lib/error.ts does not map.
export const ERROR_CODES = [
  "AGENT_LOGIN_FAILED",
  "BAD_REQUEST",
  "CONFLICT",
  "DELETE_REFUSED",
  "EMAIL_MISMATCH",
  "ERROR",
  "FORBIDDEN",
  "INTERNAL_SERVER_ERROR",
  "NOT_FOUND",
  "ONLY_ORGANIZATION_OWNER",
  "SESSION_NOT_FRESH",
  "TOO_MANY_REQUESTS",
  "UNAUTHORIZED",
  "VALIDATION_ERROR",
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]

// WHY: only a sentence that the API answers with, and that the web also has to say by itself, is here. A page loads a file whole, so each one has a file of its own.
export { ACCOUNT_BLOCKED } from "./errors/account-blocked"
export { ACCOUNT_DELETED } from "./errors/account-deleted"
export { EMAIL_OR_DOMAIN } from "./errors/email-or-domain"
export { OUR_FAULT } from "./errors/our-fault"
export { SIGNED_OUT } from "./errors/signed-out"
export { SIGN_IN_AGAIN } from "./errors/sign-in-again"
export { TOO_MANY_TRIES } from "./errors/too-many-tries"
