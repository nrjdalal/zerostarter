import { describeRoute, resolver } from "hono-openapi"
import { z } from "zod"

import {
  authErrorResponses,
  conflictErrorResponses,
  forbiddenErrorResponses,
  notFoundErrorResponses,
  validated,
  validationErrorResponses,
} from "@/lib/error"

type Schema = Parameters<typeof resolver>[0]

const ERRORS = {
  auth: authErrorResponses,
  conflict: conflictErrorResponses,
  forbidden: forbiddenErrorResponses,
  notFound: notFoundErrorResponses,
}

type RouteOptions = {
  description: string
  // The 200 body's `data`; the envelope around it is added here.
  ok: Schema
  tags: string[]
  errors?: (keyof typeof ERRORS)[]
  json?: Schema
  param?: Schema
  query?: Schema
}

type Validator<Target extends "json" | "param" | "query", S> = S extends Schema
  ? ReturnType<typeof validated<Target, S>>
  : never

// Spelled as a fixed tuple, so spreading it into a route keeps each validator's input type for `c.req.valid` and the RPC client.
type Handlers<O extends RouteOptions> = [
  ReturnType<typeof describeRoute>,
  ...(O extends { json: infer S } ? [Validator<"json", S>] : []),
  ...(O extends { param: infer S } ? [Validator<"param", S>] : []),
  ...(O extends { query: infer S } ? [Validator<"query", S>] : []),
]

// WHY: one call declares a route's docs and request validation, so its OpenAPI entry, its 400 and its handler's input types cannot drift apart; code samples are written from the spec in api-reference.
export const route = <const O extends RouteOptions>(options: O): Handlers<O> => {
  const { description, errors = [], json, ok, param, query, tags } = options
  const validators = [
    json && validated("json", json),
    param && validated("param", param),
    query && validated("query", query),
  ].filter((v) => v !== undefined)
  return [
    describeRoute({
      description,
      responses: {
        200: {
          content: { "application/json": { schema: resolver(z.object({ data: ok })) } },
          description: "OK",
        },
        ...(validators.length ? validationErrorResponses : {}),
        ...Object.assign({}, ...errors.map((key) => ERRORS[key])),
      },
      tags,
    }),
    ...validators,
  ] as Handlers<O>
}
