import type { apiClient } from "@/lib/api/client"

type Expect<T extends true> = T
type Equal<A, B> =
  (<G>() => G extends A ? 1 : 2) extends <G>() => G extends B ? 1 : 2 ? true : false

type Users = typeof apiClient.v1.admin.users
type Body = NonNullable<Parameters<Users["role"]["$patch"]>[0]>["json"]
type ListBody = Awaited<ReturnType<Awaited<ReturnType<Users["$get"]>>["json"]>>

// WHY: check-types fails here when route() loosens a handler's type, since a loose route would still compile everywhere else
export type Checks = [
  Expect<Equal<Body["ids"], string[]>>,
  Expect<Equal<Extract<ListBody, { data: unknown }>["data"]["total"], number>>,
  Expect<Equal<keyof Parameters<Users["status"]["$patch"]>[0]["json"], "banned" | "ids">>,
]

export const wrongBody = (client: typeof apiClient) => {
  // @ts-expect-error a wrong key in the body must fail
  void client.v1.admin.users.role.$patch({ json: { id: "a", role: "member" } })
  // @ts-expect-error a missing body must fail
  void client.v1.admin.users.role.$patch({})
}
