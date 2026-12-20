import { describe, expect, test } from "bun:test"

import { avatarKeyOf, isAllowedImage } from "../../../../../packages/auth/src/lib/avatar"

const API = "https://api.example.com"
const OWN = `${API}/api/files/avatars/user_1/0199-ab.webp`

describe("avatarKeyOf", () => {
  test("reads the key of a stored avatar's URL", () => {
    expect(avatarKeyOf(OWN, API)).toBe("avatars/user_1/0199-ab.webp")
  })

  test.each([
    "not a url",
    "https://evil.example.com/api/files/avatars/user_1/0199-ab.webp",
    `${API}/api/files/avatars/user_1/0199-ab.webp?track=1`,
    `${API}/api/files/avatars/user_1/../../../auth/sign-out`,
    `${API}/api/files/avatars/user_1/%2e%2e/0199-ab.webp`,
    `${API}/api/files/other/user_1/0199-ab.webp`,
    `${API}/api/files/avatars/user_1/0199-ab.svg`,
  ])("reads no key from %p", (image) => {
    expect(avatarKeyOf(image, API)).toBeNull()
  })
})

describe("isAllowedImage", () => {
  test.each([
    null,
    OWN,
    "https://avatars.githubusercontent.com/u/1?v=4",
    "https://lh3.googleusercontent.com/a/abc=s96-c",
  ])("allows %p", (image) => {
    expect(isAllowedImage(image, API, "user_1")).toBeTrue()
  })

  test("refuses a stored avatar when no user is signed in", () => {
    expect(isAllowedImage(OWN, API)).toBeFalse()
  })

  test.each([
    "",
    "https://tracker.example.com/pixel.gif",
    "http://avatars.githubusercontent.com/u/1",
    "https://avatars.githubusercontent.com.evil.example.com/u/1",
    "data:image/png;base64,AAAA",
    `${API}/api/files/avatars/user_2/0199-ab.webp`,
    `${API}/api/files/avatars/user_10/0199-ab.webp`,
  ])("refuses %p", (image) => {
    expect(isAllowedImage(image, API, "user_1")).toBeFalse()
  })
})
