// WHY: the api serves stored files here, the auth hook allows only these URLs, and an upload deletes only its own
export const FILES_PATH = "/api/files/"

export const AVATAR_KEY = /^avatars\/[\w-]+\/[0-9a-f-]+\.webp$/

// WHY: the two avatar hosts the web's CSP already trusts, where a social sign-in's image lives
const PROVIDER_ORIGINS = [
  "https://avatars.githubusercontent.com",
  "https://lh3.googleusercontent.com",
]

export const avatarKeyOf = (image: string, apiUrl: string): string | null => {
  if (!URL.canParse(image)) return null
  const { origin, pathname, search } = new URL(image)
  if (origin !== new URL(apiUrl).origin || search || !pathname.startsWith(FILES_PATH)) return null
  const key = pathname.slice(FILES_PATH.length)
  return AVATAR_KEY.test(key) ? key : null
}

export const isAllowedImage = (image: string | null, apiUrl: string, userId?: string): boolean =>
  image === null ||
  (userId !== undefined &&
    (avatarKeyOf(image, apiUrl)?.startsWith(`avatars/${userId}/`) ?? false)) ||
  (URL.canParse(image) && PROVIDER_ORIGINS.includes(new URL(image).origin))
