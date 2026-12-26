import { describeRoute, resolver } from "hono-openapi"
import { z } from "zod"

import {
  authErrorResponses,
  conflictErrorResponses,
  forbiddenErrorResponses,
  notFoundErrorResponses,
  tooLargeErrorResponses,
  validated,
  validationErrorResponses,
} from "@/lib/error"

type Schema = Parameters<typeof resolver>[0]

const ERRORS = {
  auth: authErrorResponses,
  conflict: conflictErrorResponses,
  forbidden: forbiddenErrorResponses,
  notFound: notFoundErrorResponses,
  tooLarge: tooLargeErrorResponses,
  validation: validationErrorResponses,
}

type RouteOptions = {
  description: string
  ok: Schema
  tags: string[]
  errors?: (keyof typeof ERRORS)[]
  json?: Schema
  query?: Schema
  // WHY: a sample the spec cannot write itself (one that shows an optional input or a wrapped call); the rest are written from the spec.
  sample?: string
}

type Validator<Target extends "json" | "query", S> = S extends Schema
  ? ReturnType<typeof validated<Target, S>>
  : never

// WHY: a fixed tuple, so spreading it into a route keeps each validator's input type for `c.req.valid` and the RPC client.
type Handlers<O extends RouteOptions> = [
  ReturnType<typeof describeRoute>,
  ...(O extends { json: infer S } ? [Validator<"json", S>] : []),
  ...(O extends { query: infer S } ? [Validator<"query", S>] : []),
]

// WHY: one call declares a route's docs and request validation, so its OpenAPI entry, its 400 and its handler's input types cannot drift apart; a code sample is written from the spec in api-reference unless `sample` gives one.
export const route = <const O extends RouteOptions>(options: O): Handlers<O> => {
  const { description, errors = [], json, ok, query, sample, tags } = options
  const validators = [json && validated("json", json), query && validated("query", query)].filter(
    (v) => v !== undefined,
  )
  return [
    describeRoute({
      description,
      ...({
        "x-codeSamples": sample && [
          {
            label: "hono/client",
            lang: "typescript",
            source: `import { apiClient, unwrap } from "@/lib/api/client"\n\n${sample}`,
          },
        ],
      } as object),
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
