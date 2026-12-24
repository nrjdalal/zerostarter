// WHY: RFC 5321 caps an email address at 254 characters, and a waitlist email, an allowlist rule and a console search can each hold one, so the API and the web read this one cap.
export const MAX_EMAIL_LENGTH = 254

// WHY: where GitHub and Google keep a profile picture, so the web's image policy and the check on a profile update read one list; a new provider's picture host goes here.
export const AVATAR_ORIGINS = [
  "https://avatars.githubusercontent.com",
  "https://lh3.googleusercontent.com",
]
