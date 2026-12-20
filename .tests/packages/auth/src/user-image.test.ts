import { describe, expect, test } from "bun:test"

import {
  isProviderAvatarUrl,
  PUBLIC_FILES_PATH,
  userFileIdOf,
} from "../../../../packages/auth/src/user-image"

const API = "http://api.example.com"
const ID = "3f8b1c2e-9a1b-4d5e-8f70-1a2b3c4d5e6f"

describe("userFileIdOf", () => {
  test("reads the id of a stored file's URL", () => {
    expect(userFileIdOf(`${API}${PUBLIC_FILES_PATH}${ID}`, API)).toBe(ID)
  })

  test.each([
    `https://evil.example.com${PUBLIC_FILES_PATH}${ID}`,
    `${API}${PUBLIC_FILES_PATH}${ID}?track=1`,
    `${API}${PUBLIC_FILES_PATH}${ID}/x`,
    `${API}${PUBLIC_FILES_PATH}user/a/${ID}`,
    `${API}${PUBLIC_FILES_PATH}01990001-0000-7000-8000-000000000000`,
    `${API}${PUBLIC_FILES_PATH}../auth/sign-out`,
    "not a url",
  ])("reads nothing from %s", (image) => {
    expect(userFileIdOf(image, API)).toBeNull()
  })
})

describe("isProviderAvatarUrl", () => {
  test.each(["https://avatars.githubusercontent.com/u/1", "https://lh3.googleusercontent.com/a/x"])(
    "takes %s",
    (image) => {
      expect(isProviderAvatarUrl(image)).toBeTrue()
    },
  )

  test.each(["https://tracker.example.com/pixel.gif", "javascript:alert(1)", ""])(
    "refuses %s",
    (image) => {
      expect(isProviderAvatarUrl(image)).toBeFalse()
    },
  )
})
