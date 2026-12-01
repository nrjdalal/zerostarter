import { hcWithType } from "@packages/api-client"

import { config } from "@/lib/config"

export { unwrap, type ApiError, type ApiResult } from "@packages/api-client"

const url = config.api.internalUrl ? config.api.internalUrl : config.api.url

const honoClient = hcWithType(url, {
  init: {
    credentials: "include",
  },
})

export const apiClient = honoClient.api
