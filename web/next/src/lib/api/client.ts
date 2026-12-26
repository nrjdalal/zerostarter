import type { AppType } from "@api/hono"
import type { ErrorCode } from "@packages/shared/errors"
import { hc } from "hono/client"

import { config } from "@/lib/config"
import { NO_CONNECTION, OUR_FAULT, UserError } from "@/lib/user-error"

type Client = ReturnType<typeof hc<AppType>>

const hcWithType = (...args: Parameters<typeof hc>): Client => hc<AppType>(...args)

export const apiUrl = config.api.internalUrl ? config.api.internalUrl : config.api.url

const honoClient = hcWithType(apiUrl, {
  init: {
    credentials: "include",
  },
})

export const apiClient = honoClient.api

// Standard error shape, a UserError since the API writes each message for a person, matching the jsonError envelope in api/hono/src/lib/error.ts; extras like the validation `issues` array are preserved. `code` is the API's ErrorCode union plus the transport codes unwrap itself produces, and `status` is the HTTP one, absent when no answer came.
export type ApiError = UserError & {
  code: ErrorCode | "NETWORK_ERROR" | "UNKNOWN_ERROR"
  status?: number
} & Record<string, unknown>

// Success payload from the { data } envelope; a body without `data` yields never and unwrap reports it as an error.
type SuccessData<B> = B extends { data: infer D } ? D : never

export type ApiResult<B> = { data: SuccessData<B>; error: null } | { data: null; error: ApiError }

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null
}

const failed = (
  code: ApiError["code"],
  message: string,
  status?: number,
  extra?: Record<string, unknown>,
) => ({
  data: null,
  error: Object.assign(new UserError(message), extra, { code, message, status }),
})

type RpcResponse = { json: () => Promise<unknown>; ok: boolean; status: number }

// Turn a Hono RPC call into a { data, error } result (exactly one is non-null); never throws.
export const unwrap = async <R extends RpcResponse>(
  call: Promise<R>,
): Promise<ApiResult<Awaited<ReturnType<R["json"]>>>> => {
  const res = await call.catch(() => null)
  if (!res) return failed("NETWORK_ERROR", NO_CONNECTION)
  const body: unknown = await res.json().catch(() => null)
  if (res.ok && isRecord(body) && "data" in body) {
    return { data: body.data as SuccessData<Awaited<ReturnType<R["json"]>>>, error: null }
  }
  if (isRecord(body) && isRecord(body.error)) {
    const { code, message } = body.error
    // WHY: a host answers a crashed function in this same shape, with a number for its code and words of its own.
    if (typeof code === "string" && /^[A-Z]/.test(code) && typeof message === "string" && message)
      return failed(code as ApiError["code"], message, res.status, body.error)
  }
  // oxlint-disable-next-line no-console
  console.error(res, body)
  return failed("UNKNOWN_ERROR", OUR_FAULT, res.status)
}
