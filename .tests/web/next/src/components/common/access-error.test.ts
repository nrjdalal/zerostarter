import { expect, test } from "bun:test"

import { web } from "../../../../../root"

const { createElement } = await import(web.resolve("react"))
const { renderToStaticMarkup } = await import(web.resolve("react-dom/server"))
const { AccessError } =
  await import("../../../../../../web/next/src/components/common/access-error")

const FAILED = "Sign-in failed. Try again."

test.each([
  ["access_denied", "Sign-in stopped. Try again."],
  ["ACCOUNT_DELETED", "This account was deleted."],
  ["BANNED_USER", "This account is blocked."],
  ["email_not_found", "Use an account with an email."],
  ["internal_server_error", "Something went wrong. Try again."],
  ["signed_out", "Signed out. Sign in again."],
  ["state_mismatch", "That sign-in has ended. Try again."],
  ["account_not_linked", FAILED],
  ["constructor", FAILED],
  ["Call 555 0100", FAILED],
  ["", FAILED],
])("the code %p reads %p, and never shows itself", (code, words) => {
  const html = renderToStaticMarkup(createElement(AccessError, { code, onDismiss: () => {} }))
  expect(html.match(/<p [^>]*>(.*)<\/p>/)?.[1].replace("&#x27;", "'")).toBe(words)
  if (code) expect(html).not.toContain(code)
})
