import type { ErrorCode } from "@/index"

export type ErrorBody = { [key: string]: unknown; code: ErrorCode; message: string }

export type Envelope<T> = { data: T } | { error: ErrorBody }

// WHY: unwrap adds two transport codes of its own to the API's ErrorCode union, so a failed fetch still reads as a closed set
type ClientError = {
  code: ErrorCode | "NETWORK_ERROR" | "UNKNOWN_ERROR"
  message: string
} & Record<string, unknown>

type SuccessData<B> = B extends { data: infer D } ? D : never

export type ApiResult<B> =
  | { data: SuccessData<B>; error: null }
  | { data: null; error: ClientError }

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null
}

type RpcResponse = { ok: boolean; json: () => Promise<unknown> }

type Body<R extends RpcResponse> = Awaited<ReturnType<R["json"]>>

// WHY: never throws, so a caller branches on exactly one non-null side of { data, error }
export const unwrap = async <R extends RpcResponse>(
  call: Promise<R>,
): Promise<ApiResult<Body<R>>> => {
  try {
    const res = await call
    const body: unknown = await res.json()
    if (res.ok && isRecord(body) && "data" in body) {
      return { data: body.data as SuccessData<Body<R>>, error: null }
    }
    if (isRecord(body) && isRecord(body.error)) {
      const code = (
        typeof body.error.code === "string" && body.error.code ? body.error.code : "ERROR"
      ) as ClientError["code"]
      const message =
        typeof body.error.message === "string" && body.error.message
          ? body.error.message
          : "Request failed"
      return { data: null, error: { ...body.error, code, message } }
    }
    return { data: null, error: { code: "UNKNOWN_ERROR", message: "Unexpected response" } }
  } catch {
    return { data: null, error: { code: "NETWORK_ERROR", message: "Network request failed" } }
  }
}

type SortOf<Q> = Q extends { sort?: infer S } ? Extract<S, string> : never

type RowOf<R extends RpcResponse, K extends PropertyKey> =
  SuccessData<Body<R>> extends Record<K, (infer Row)[]> ? Row : never

// WHY: the shape the web's data table hands its fetchPage, spelled out here so this entry imports nothing from the app
type ListInput = {
  filters: Record<string, string[]>
  page: number
  perPage: number
  search: string
  sorting: { desc: boolean; id: string }[]
}

// WHY: one paged list endpoint as a data table's fetchPage: sorts and fallback are typed from the endpoint's sort enum, and a facet value it would reject is dropped instead of failing the table with a 400
export const listFetcher =
  <Query, R extends RpcResponse, K extends keyof SuccessData<Body<R>> & string>(
    get: (args: { query: Query }) => Promise<R>,
    options: {
      facets?: { [F in keyof Query]?: readonly string[] }
      fallback?: SortOf<Query>
      qMax: number
      rows: K
      sorts?: Record<string, SortOf<Query>>
    },
  ) =>
  async ({ filters, page, perPage, search, sorting }: ListInput) => {
    const [sort] = sorting
    const query: Record<string, string | undefined> = {
      dir: !sort || sort.desc ? "desc" : "asc",
      page: `${page}`,
      perPage: `${perPage}`,
      q: search ? search.slice(0, options.qMax) : undefined,
    }
    for (const [key, allowed] of Object.entries(options.facets ?? {}) as [string, string[]][]) {
      const values = (filters[key] ?? []).filter((value) => allowed.includes(value))
      query[key] = values.length ? values.join(",") : undefined
    }
    if (options.fallback) {
      const sorts: Record<string, string> = options.sorts ?? {}
      query.sort = sort && Object.hasOwn(sorts, sort.id) ? sorts[sort.id] : options.fallback
    }
    const { data, error } = await unwrap(get({ query: query as Query }))
    if (error) throw new Error(error.message)
    const list = data as { hasNextPage: boolean; page: number; total: number } & Record<
      K,
      RowOf<R, K>[]
    >
    return {
      hasNextPage: list.hasNextPage,
      page: list.page,
      rows: list[options.rows],
      total: list.total,
    }
  }
