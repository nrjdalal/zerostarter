import { RiCloseCircleLine, RiCloseLine } from "@remixicon/react"
import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { OUR_FAULT } from "@/lib/user-error"

// WHY: the code in the address only picks a sentence from here, so a person never reads a code.
const signInWords = new Map([
  ["access_denied", "You stopped the sign-in. Try again."],
  ["BANNED_USER", "This account is blocked."],
  // KEEP ORDER: a code, then its words
  ["email_not_found", "Add an email to your GitHub or Google account."],
  ["internal_server_error", OUR_FAULT],
  ["signed_out", "You are signed out. Sign in again."],
  ["state_mismatch", "That sign-in has ended. Try again."],
])

export const AccessError = ({
  code,
  onDismiss,
}: {
  code: string
  onDismiss: () => void
}): ReactNode => (
  <div
    role="alert"
    className="fixed inset-x-4 bottom-4 z-60 mx-auto flex max-w-sm items-center gap-3 rounded-2xl border bg-popover p-4 text-popover-foreground shadow-lg sm:right-4 sm:left-auto sm:mx-0 sm:w-full"
  >
    <RiCloseCircleLine className="size-4 shrink-0 text-destructive" aria-hidden="true" />
    <p className="min-w-0 flex-1 text-sm font-medium">
      {signInWords.get(code) ?? "Sign-in failed. Try again or use another way."}
    </p>
    <Button
      size="icon-sm"
      variant="ghost"
      aria-label="Dismiss"
      className="shrink-0 text-muted-foreground hover:text-foreground"
      onClick={onDismiss}
    >
      <RiCloseLine aria-hidden="true" />
    </Button>
  </div>
)
