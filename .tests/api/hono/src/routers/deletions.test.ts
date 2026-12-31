import { expect, test } from "bun:test"

import { probe } from "../../../../probe"
import { fromRoot } from "../../../../root"

const JOBS = `
const jobs = []
Bun.cron = (schedule, work) => {
  jobs.push([schedule, work.name])
  return { unref: () => jobs.push(["unref"]) }
}
await import("./src/index")
console.log(JSON.stringify(jobs))
`

test("off Vercel the api finishes deletions by itself every 10 minutes, and a test starts no job", async () => {
  const jobs = async (env: Record<string, string>) => (await probe(JOBS, env)).answer
  expect(await jobs({ NODE_ENV: "production" })).toEqual([
    ["*/10 * * * *", expect.any(String)],
    ["unref"],
  ])
  expect(await jobs({ NODE_ENV: "production", VERCEL: "1" })).toEqual([])
  expect(await jobs({ NODE_ENV: "test" })).toEqual([])
})

const SECRET = "made-up-cron-secret"

// WHY: no database answers here, so a run that starts logs that it failed, and one that is refused logs nothing.
const PROBE = `
import { routes } from "./src/index"

const { path, requestMethod = "POST" } = (await Bun.file("vercel.json").json()).schedules["finish-deletions"]
const authorization = process.env.GIVEN
const res = await routes.request(path, { headers: authorization ? { authorization } : {}, method: requestMethod })
console.log(JSON.stringify({ body: await res.json(), status: res.status }))
`

const call = async (secret: string, given: string) => {
  const { answer, err } = await probe(PROBE, {
    CRON_SECRET: secret,
    GIVEN: given,
    POSTGRES_URL: "postgres://nobody:made-up@127.0.0.1:1/none",
  })
  return { ...answer, ran: err.includes("[finish-deletions]") }
}

test("a secret that is too short stops the api at its start, and says why", async () => {
  const start = (secret: string) =>
    probe(`await import("./src/index"); console.log("true"); process.exit()`, {
      CRON_SECRET: secret,
      HONO_APP_URL: "http://localhost:4000",
      HONO_TRUSTED_ORIGINS: "http://localhost:3000",
      NODE_ENV: "local",
      POSTGRES_URL: "postgres://nobody:made-up@127.0.0.1:1/none",
      SKIP_ENV_VALIDATION: "",
    })
  expect((await start(SECRET)).answer).toBe(true)
  await expect(start("short")).rejects.toThrow("CRON_SECRET needs 16 characters or more")
})

test("the schedule finish-deletions runs each hour", async () => {
  const { schedules } = await Bun.file(fromRoot("api/hono/vercel.json")).json()
  expect(schedules["finish-deletions"].schedule).toBe("0 * * * *")
})

test.each([
  ["set and right", SECRET, `Bearer ${SECRET}`, true],
  ["set and wrong", SECRET, "Bearer made-up-cron-secres", false],
  ["set and missing", SECRET, "", false],
  ["not set", "", "", true],
])("with the secret %s, the schedule's route runs or refuses", async (_, secret, given, ran) => {
  expect(await call(secret, given)).toEqual(
    ran
      ? { body: { data: { message: "ok" } }, ran, status: 200 }
      : {
          body: { error: { code: "UNAUTHORIZED", message: expect.any(String) } },
          ran,
          status: 401,
        },
  )
})
