import type { Context, Env, TypedResponse, ValidationTargets } from "hono"
import { validator } from "hono-openapi"
import { HTTPException } from "hono/http-exception"
import type { ContentfulStatusCode } from "hono/utils/http-status"
import type { JSONParsed } from "hono/utils/types"
import { z } from "zod"

import type { ErrorBody } from "@/client"
import type { ErrorCode } from "@/index"

// WHY: the inferred return names an alias hono's d.ts keeps private, which declaration emit cannot reference (TS2883)
export const jsonError = <S extends ContentfulStatusCode>(
  c: Context,
  status: S,
  code: ErrorCode,
  message: string,
  extra?: Record<string, unknown>,
): Response & TypedResponse<JSONParsed<{ error: ErrorBody }>, S, "json"> => {
  return c.json({ error: { ...extra, code, message } }, status)
}

// WHY: extends HTTPException so Hono treats it as a known error, while it carries the envelope's code and extras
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

const httpExceptionCodes: Record<number, ErrorCode> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  429: "TOO_MANY_REQUESTS",
}

// WHY: expose comes from the app's own env, so the package reads no env and an unexpected error's message reaches the client only where expose is true
export const errorHandler = (expose: boolean) => (err: Error, c: Context) => {
  // WHY: before HTTPException, since ApiError extends it
  if (err instanceof ApiError) {
    return jsonError(c, err.status, err.code, err.message, err.extra)
  }

  if (err instanceof z.ZodError) {
    return jsonError(c, 400, "VALIDATION_ERROR", "Invalid request payload", { issues: err.issues })
  }

  // WHY: keeps the status Hono chose (malformed JSON is a 400), and its messages are dev-set and safe to show
  if (err instanceof HTTPException) {
    const code = httpExceptionCodes[err.status] ? httpExceptionCodes[err.status] : "ERROR"
    return jsonError(c, err.status, code, err.message)
  }

  const message = expose ? err.message : "Internal Server Error"
  return jsonError(c, 500, "INTERNAL_SERVER_ERROR", message)
}

// WHY: every route validates through this one hook, so a failed request answers the same 400 VALIDATION_ERROR with its issues, shaped by onError, and hono-openapi still writes the target into the spec.
export const validated = <
  Target extends keyof ValidationTargets,
  Schema extends Parameters<typeof validator>[1],
>(
  target: Target,
  schema: Schema,
): ReturnType<typeof validator<Schema, Target, Env, string>> =>
  validator(target, schema, (result) => {
    if (!result.success) {
      throw new ApiError(400, "VALIDATION_ERROR", "Invalid request payload", {
        issues: result.error,
      })
    }
  })
