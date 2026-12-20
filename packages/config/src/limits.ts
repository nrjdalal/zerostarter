// WHY: RFC 5321 caps an email address at 254 characters, and a waitlist email, an allowlist rule and a console search can each hold one, so the API and the web read this one cap.
export const MAX_EMAIL_LENGTH = 254

// WHY: fits under Vercel's 4.5 MB request body cap with the multipart framing, and the web checks the same number
export const MAX_AVATAR_BYTES = 4 * 1024 * 1024
