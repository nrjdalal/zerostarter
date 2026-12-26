// WHY: RFC 5321 caps an email address at 254 characters, and a waitlist email, an allowlist rule and a console search can each hold one, so the API and the web read this one cap.
export const MAX_EMAIL_LENGTH = 254

// WHY: the API refuses to delete an account on an older sign-in, and Settings asks for a new one before any typing, so both read this one age.
export const DELETE_ACCOUNT_SIGN_IN_AGE = 24 * 60 * 60 * 1000
