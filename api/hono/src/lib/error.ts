import type { ErrorCode } from "@packages/api"
import { isLocal } from "@packages/env"
import { env } from "@packages/env/api-hono"
import type { Context, TypedResponse, ValidationTargets } from "hono"
import { validator } from "hono-openapi"
import { HTTPException } from "hono/http-exception"
import type { ContentfulStatusCode } from "hono/utils/http-status"
import type { JSONParsed } from "hono/utils/types"
import { z } from "zod"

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

// Code for an HTTPException, by status; Hono throws these for client errors (e.g. 400 on malformed JSON).
const httpExceptionCodes: Record<number, ErrorCode> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  429: "TOO_MANY_REQUESTS",
}

export const errorHandler = (err: Error, c: Context) => {
  // Our domain errors carry their own code/extra; check before HTTPException since ApiError extends it.
  if (err instanceof ApiError) {
    return jsonError(c, err.status, err.code, err.message, err.extra)
  }

  if (err instanceof z.ZodError) {
    return jsonError(c, 400, "VALIDATION_ERROR", "Invalid request payload", { issues: err.issues })
  }

  // Honor the status Hono already chose (e.g. malformed JSON is a 400, not a 500); messages are dev-set and safe to surface.
  if (err instanceof HTTPException) {
    const code = httpExceptionCodes[err.status] ? httpExceptionCodes[err.status] : "ERROR"
    return jsonError(c, err.status, code, err.message)
  }

  const message = isLocal(env.NODE_ENV) ? err.message : "Internal Server Error"
  return jsonError(c, 500, "INTERNAL_SERVER_ERROR", message)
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
      throw new ApiError(400, "VALIDATION_ERROR", "Invalid request payload", {
        issues: result.error,
      })
    }
  })
