// WHY: RFC 5321 caps an email address at 254 characters, and a waitlist email, an allowlist rule and a console search can each hold one, so the API and the web read this one cap.
export const MAX_EMAIL_LENGTH = 254

// WHY: the name form counts it, and a provider's longer name does not fill an empty one.
export const MAX_ACCOUNT_NAME = 64

// WHY: where GitHub and Google keep a profile picture, so the web's image policy and the check on a picture address read one list; a new provider's picture host goes here.
export const AVATAR_ORIGINS = [
  "https://avatars.githubusercontent.com",
  "https://lh3.googleusercontent.com",
]

// WHY: more accounts than a normal day closes, and few enough for one run of the hourly job.
export const DELETE_ACCOUNT_RUN_LIMIT = 200

// WHY: the API refuses to take a deletion request on an older sign-in, and Settings asks for a new one before any typing, so both read this one age.
export const DELETE_ACCOUNT_SIGN_IN_AGE = 24 * 60 * 60 * 1000

// WHY: time for a change of mind, and to stop a mistake or fraud. The dialog counts its time from this, and the docs write it out as 24 hours.
export const DELETE_ACCOUNT_WAIT = 24 * 60 * 60 * 1000
