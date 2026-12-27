import { logError } from "@packages/db"
import { ERROR_CODES, OUR_FAULT, SIGNED_OUT, TOO_MANY_TRIES } from "@packages/shared/errors"
import type { ErrorCode } from "@packages/shared/errors"
import type { Context, TypedResponse, ValidationTargets } from "hono"
import { resolver, validator } from "hono-openapi"
import type { ResponsesWithResolver } from "hono-openapi"
import { HTTPException } from "hono/http-exception"
import type { ContentfulStatusCode } from "hono/utils/http-status"
import type { JSONParsed } from "hono/utils/types"
import { z } from "zod"

// WHY: the web client gets the type through here, so a project's own codes in this file reach it too.
export { ERROR_CODES }
export type { ErrorCode }

// WHY: a person reads these in the web app, so each is a sentence of 48 characters or fewer; only a route for local use answers in a developer's words.
export const MESSAGES = {
  badRequest: "Some details are wrong.",
  forbidden: "Your role can't do this.",
  notFound: "Not found. Check the address.",
  serverError: OUR_FAULT,
  tooLarge: "The file is too large.",
  tooManyRequests: TOO_MANY_TRIES,
  unauthorized: SIGNED_OUT,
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
// Add to routes behind authMiddleware, which answers 403 to an untrusted Origin, and so also to those behind the console gate.
export const forbiddenErrorResponses: ResponsesWithResolver = {
  403: errorResponse("FORBIDDEN", MESSAGES.forbidden),
}
export const notFoundErrorResponses: ResponsesWithResolver = {
  404: errorResponse("NOT_FOUND", MESSAGES.notFound),
}
export const tooLargeErrorResponses: ResponsesWithResolver = {
  413: errorResponse("BAD_REQUEST", MESSAGES.tooLarge),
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
