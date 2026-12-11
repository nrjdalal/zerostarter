// WHY: RFC 5321 caps an email address at 254 characters, and a waitlist email, an allowlist rule and a console search can each hold one, so the API and the web read this one cap.
export const MAX_EMAIL_LENGTH = 254

export const MAX_ORG_NAME_LENGTH = 32
export const MIN_ORG_NAME_LENGTH = 2
