import { expect, test } from "bun:test"

import { fileInputProps } from "../../../../packages/config/src/files"

test("a user-avatar input takes one image, and no GIF", () => {
  expect(fileInputProps("user-avatar")).toEqual({
    accept: "image/avif,image/jpeg,image/png,image/webp",
    multiple: false,
    type: "file",
  })
})
