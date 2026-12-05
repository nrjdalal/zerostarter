import { createColorScheme, createLocalStorage } from "@ui-sdk/core"

// WHY: key "theme" keeps a choice next-themes saved, so it carries over.
export const colorScheme = createColorScheme({ global: true, storage: createLocalStorage("theme") })
