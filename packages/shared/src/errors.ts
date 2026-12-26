// Every code the API can put in the { error } envelope. Single source of truth: the TS union, the OpenAPI schema, and the web client all derive from this list. "ERROR" is the catch-all for an HTTPException whose status api/hono/src/lib/error.ts does not map.
export const ERROR_CODES = [
  "AGENT_LOGIN_FAILED",
  "BAD_REQUEST",
  "CONFLICT",
  "ERROR",
  "FORBIDDEN",
  "INTERNAL_SERVER_ERROR",
  "NOT_FOUND",
  "TOO_MANY_REQUESTS",
  "UNAUTHORIZED",
  "VALIDATION_ERROR",
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]

// WHY: only a sentence that the API answers with, and that the web also has to say by itself, is here. Each is an export of its own, since a bundler drops an unused export but never an unused key.
export const ACCOUNT_BLOCKED = "This account is blocked."
export const EMAIL_OR_DOMAIN = "Enter an email or a domain like @example.com."
export const OUR_FAULT = "Something went wrong. Try again."
export const SIGN_IN_AGAIN = "Sign in again to delete your account."
export const SIGNED_OUT = "You are signed out. Sign in again."
export const TOO_MANY_TRIES = "Too many tries. Wait a minute."
