import { logError } from "@packages/db"
import type { Context, TypedResponse, ValidationTargets } from "hono"
import { resolver, validator } from "hono-openapi"
import type { ResponsesWithResolver } from "hono-openapi"
import { HTTPException } from "hono/http-exception"
import type { ContentfulStatusCode } from "hono/utils/http-status"
import type { JSONParsed } from "hono/utils/types"
import { z } from "zod"

// Every code the API can put in the { error } envelope. Single source of truth: the TS union, the OpenAPI schema, and the web client all derive from this list. "ERROR" is the catch-all for an HTTPException whose status isn't mapped below.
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

// WHY: a person reads these in the web app, so each is a sentence of 48 characters or fewer; only the local agent routes answer in a developer's words.
export const MESSAGES = {
  badRequest: "Some details are wrong. Check them.",
  forbidden: "Your role does not allow this.",
  notFound: "Not found. Check the address.",
  serverError: "Something went wrong. Try again.",
  tooManyRequests: "Too many tries. Wait a minute.",
  unauthorized: "You are signed out. Sign in again.",
}

// Spelled out as hono's own JSONRespondReturn is, from the types it exports: the inferred return names an alias hono's d.ts bundle keeps private, which the api's declaration emit cannot reference (TS2883 since hono 4.13.11).
export const jsonError = <S extends ContentfulStatusCode>(
  c: Context,
  status: S,
  code: ErrorCode,
  message: string,
  extra?: Record<string, unknown>,
): Response & TypedResponse<JSONParsed<ErrorBody>, S, "json"> => {
  return c.json({ error: { ...extra, code, message } }, status)
}

type ErrorBody = { error: { [key: string]: unknown; code: ErrorCode; message: string } }

// Throw this anywhere and onError shapes the { error } envelope. Extends HTTPException so Hono treats it as a known error; carries our envelope's domain code and any extras (e.g. validation issues).
export class ApiError extends HTTPException {
  readonly code: ErrorCode
  readonly extra?: Record<string, unknown>
  constructor(
    status: ContentfulStatusCode,
    code: ErrorCode,
    message: string,
    extra?: Record<string, unknown>,
  ) {
    super(status, { message })
    this.code = code
    this.extra = extra
  }
}

// Code and message for an HTTPException, by status; Hono throws these for client errors (e.g. 400 on malformed JSON).
const httpExceptions: Record<number, [ErrorCode, string]> = {
  400: ["BAD_REQUEST", MESSAGES.badRequest],
  401: ["UNAUTHORIZED", MESSAGES.unauthorized],
  403: ["FORBIDDEN", MESSAGES.forbidden],
  404: ["NOT_FOUND", MESSAGES.notFound],
  429: ["TOO_MANY_REQUESTS", MESSAGES.tooManyRequests],
}

export const errorHandler = (err: Error, c: Context) => {
  // Our domain errors carry their own code/extra; check before HTTPException since ApiError extends it.
  if (err instanceof ApiError) {
    return jsonError(c, err.status, err.code, err.message, err.extra)
  }

  // WHY: nobody chose the words of any other error for a person to read, so they go to the log and the answer says one of ours.
  logError(err)

  if (err instanceof z.ZodError) {
    return jsonError(c, 400, "VALIDATION_ERROR", MESSAGES.badRequest, { issues: err.issues })
  }

  // Honor the status Hono already chose (e.g. malformed JSON is a 400, not a 500).
  if (err instanceof HTTPException) {
    const [code, message] = httpExceptions[err.status] ?? ["ERROR", MESSAGES.serverError]
    return jsonError(c, err.status, code, message)
  }

  return jsonError(c, 500, "INTERNAL_SERVER_ERROR", MESSAGES.serverError)
}

// WHY: every route validates through this one hook, so a failed request answers the same 400 VALIDATION_ERROR with its issues, shaped by onError, and hono-openapi still writes the target into the spec.
export const validated = <
  Target extends keyof ValidationTargets,
  Schema extends Parameters<typeof validator>[1],
>(
  target: Target,
  schema: Schema,
) =>
  validator(target, schema, (result) => {
    if (!result.success) {
      throw new ApiError(400, "VALIDATION_ERROR", MESSAGES.badRequest, {
        issues: result.error,
      })
    }
  })

export const errorEnvelope = z.object({
  error: z.object({ code: z.enum(ERROR_CODES), message: z.string() }),
})

// Validation errors also carry the failing fields, so document that on the 400 response.
const validationErrorEnvelope = z.object({
  error: z.object({
    code: z.enum(ERROR_CODES),
    issues: z
      .array(z.object({ message: z.string(), path: z.array(z.union([z.string(), z.number()])) }))
      .optional(),
    message: z.string(),
  }),
})

const errorResponse = (code: string, message: string) => ({
  content: {
    "application/json": {
      example: { error: { code, message } },
      schema: resolver(errorEnvelope),
    },
  },
  description: message,
})

// 429 + 500 can hit any matched route (global rate limiter + onError), so they apply everywhere.
export const globalErrorResponses: ResponsesWithResolver = {
  429: errorResponse("TOO_MANY_REQUESTS", MESSAGES.tooManyRequests),
  500: errorResponse("INTERNAL_SERVER_ERROR", MESSAGES.serverError),
}

// Add to routes behind authMiddleware, the only thing that returns 401.
export const authErrorResponses: ResponsesWithResolver = {
  401: errorResponse("UNAUTHORIZED", MESSAGES.unauthorized),
}
export const conflictErrorResponses: ResponsesWithResolver = {
  409: errorResponse("CONFLICT", "Already on the list: @example.com."),
}
// Add to routes behind the console gate, the only thing that returns 403.
export const forbiddenErrorResponses: ResponsesWithResolver = {
  403: errorResponse("FORBIDDEN", MESSAGES.forbidden),
}
export const notFoundErrorResponses: ResponsesWithResolver = {
  404: errorResponse("NOT_FOUND", MESSAGES.notFound),
}
// Add to routes with a request validator, the only thing that returns 400; the 400 also carries the per-field issues.
export const validationErrorResponses: ResponsesWithResolver = {
  400: {
    content: {
      "application/json": {
        example: {
          error: {
            code: "VALIDATION_ERROR",
            issues: [{ message: "Invalid email address", path: ["email"] }],
            message: MESSAGES.badRequest,
          },
        },
        schema: resolver(validationErrorEnvelope),
      },
    },
    description: MESSAGES.badRequest,
  },
}
