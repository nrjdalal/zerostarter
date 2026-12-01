export { BUILD_VERSION } from "@/lib/constants"

const viteEnv = (import.meta as ImportMeta & { env: Record<string, string | undefined> }).env

export const env = {
  VITE_API_URL: viteEnv.VITE_API_URL as string,
  VITE_APP_URL: viteEnv.VITE_APP_URL as string,
}
