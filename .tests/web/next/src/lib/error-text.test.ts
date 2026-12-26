import { afterEach, describe, expect, spyOn, test } from "bun:test"

import { unwrap } from "../../../../../web/next/src/lib/api/client"
import {
  errorText,
  errorWords,
  NO_CONNECTION,
  OUR_FAULT,
  UserError,
} from "../../../../../web/next/src/lib/error-text"
import { fromRoot } from "../../../../root"

const { BASE_ERROR_CODES } = await import(Bun.resolveSync("better-auth", fromRoot("packages/auth")))

const log = spyOn(console, "error").mockImplementation(() => {})
afterEach(() => log.mockClear())

const ours = new Set([OUR_FAULT, ...errorWords.values()])

describe("errorText", () => {
  test("shows a sentence this project wrote, and logs nothing", () => {
    expect(errorText(new UserError("Your name was not saved. Try again."))).toBe(
      "Your name was not saved. Try again.",
    )
    expect(log).not.toHaveBeenCalled()
  })

  test.each([
    ...Object.values<object>(BASE_ERROR_CODES).map((error) => ({ ...error, status: 400 })),
    new Error("Failed query: select * from user"),
    new TypeError("Failed to fetch"),
    new TypeError("Cannot read properties of undefined (reading 'id')"),
    "text",
    null,
    undefined,
    {},
  ])("shows none of a library's words, and logs them: %p", (error) => {
    expect(ours).toContain(errorText(error))
    expect(log).toHaveBeenCalledWith(error)
  })

  test("a status with words of its own shows them, before the caller's", () => {
    expect(errorText({ status: 429 })).toBe("Too many tries. Wait a minute.")
    expect(errorText({ status: 401 }, "Not saved.")).toBe("You are signed out. Sign in again.")
    expect(errorText({ status: 500 }, "Not saved.")).toBe("Not saved.")
  })
})

describe("unwrap", () => {
  const answer = (body: string, status = 500) =>
    unwrap(Promise.resolve(new Response(body, { status })))

  test("keeps the API's sentence, its code and its extras", async () => {
    const { error } = await answer(
      JSON.stringify({ error: { code: "CONFLICT", issues: [1], message: "Already there." } }),
      409,
    )
    expect(error).toBeInstanceOf(UserError)
    expect(error).toMatchObject({ code: "CONFLICT", issues: [1] })
    expect(errorText(error)).toBe("Already there.")
  })

  test.each([
    ["a page in place of JSON", "<h1>502 Bad Gateway</h1>"],
    ["an error with no message", JSON.stringify({ error: { code: "X" } })],
    [
      "the host's own error in our shape",
      JSON.stringify({ error: { code: "500", message: "A server error has occurred" } }),
    ],
    ["another shape", JSON.stringify({ message: "ECONNREFUSED 127.0.0.1" })],
  ])("%s reads as our fault, and the console gets the answer", async (_, body) => {
    expect(errorText((await answer(body)).error)).toBe(OUR_FAULT)
    expect(log).toHaveBeenCalledTimes(1)
  })

  test("a call that never arrived reads as no connection", async () => {
    const { error } = await unwrap(Promise.reject(new TypeError("Failed to fetch")))
    expect(error?.code).toBe("NETWORK_ERROR")
    expect(errorText(error)).toBe(NO_CONNECTION)
  })
})
