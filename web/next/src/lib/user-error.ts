// WHY: apart from error-text.ts, since every page that calls the API loads this, and only a page that shows an error of its own loads the rest.
export class UserError extends Error {}

export const NO_CONNECTION = "Can't reach the server. Check your connection."
export const OUR_FAULT = "Something went wrong. Try again."
