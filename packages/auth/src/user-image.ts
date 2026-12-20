import { db, file } from "@packages/db"
import { env } from "@packages/env/auth"
import { APIError } from "better-auth/api"
import { and, eq } from "drizzle-orm"

// WHY: the one home of the public read path, which the api mounts and this hook allows
export const PUBLIC_FILES_ROUTE = "/v1/files"
export const PUBLIC_FILES_PATH = `/api${PUBLIC_FILES_ROUTE}/` as const

// WHY: a version 4 UUID carries no time and cannot be guessed
export const USER_FILE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

// WHY: the two avatar hosts the web's CSP already trusts, where a social sign-in's image lives
const PROVIDER_AVATAR_ORIGINS = [
  "https://avatars.githubusercontent.com",
  "https://lh3.googleusercontent.com",
]

export const userFileIdOf = (image: string, apiUrl: string): string | null => {
  if (!URL.canParse(image)) return null
  const { origin, pathname, search } = new URL(image)
  if (origin !== new URL(apiUrl).origin || search || !pathname.startsWith(PUBLIC_FILES_PATH))
    return null
  const id = pathname.slice(PUBLIC_FILES_PATH.length)
  return USER_FILE_ID.test(id) ? id : null
}

export const isProviderAvatarUrl = (image: string): boolean =>
  URL.canParse(image) && PROVIDER_AVATAR_ORIGINS.includes(new URL(image).origin)

// WHY: update-user takes any string as the image, and every member who sees it would fetch it
export const checkUserImage = async (
  { image }: { image?: string | null },
  context: { context: { session: { user: { id: string } } | null } } | null,
) => {
  if (image === undefined || image === null || isProviderAvatarUrl(image)) return
  const id = userFileIdOf(image, env.HONO_APP_URL)
  const userId = context?.context.session?.user.id
  if (id && userId) {
    // WHY: the URL names no owner, so the file's row does
    const [own] = await db
      .select({ id: file.id })
      .from(file)
      .where(and(eq(file.id, id), eq(file.userId, userId), eq(file.preset, "user-avatar")))
    if (own) return
  }
  throw new APIError("BAD_REQUEST", { message: "This image URL is not allowed" })
}
