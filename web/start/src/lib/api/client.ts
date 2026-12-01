import { hcWithType } from "@packages/api-client"

import { config } from "@/lib/config"

export { unwrap, type ApiError, type ApiResult } from "@packages/api-client"

export const apiClient = () =>
  hcWithType(config.api.internalUrl() ?? config.api.url, {
    init: {
      credentials: "include",
    },
  }).api
