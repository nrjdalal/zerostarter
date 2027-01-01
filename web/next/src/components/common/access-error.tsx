import { ACCOUNT_BLOCKED, ACCOUNT_DELETED, OUR_FAULT, SIGNED_OUT } from "@packages/shared/errors"
import { RiCloseCircleLine, RiCloseLine } from "@remixicon/react"
import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"

// WHY: the code in the address only picks a sentence from here, so a person never reads a code.
const signInWords = new Map([
  ["access_denied", "Sign-in stopped. Try again."],
  ["ACCOUNT_DELETED", ACCOUNT_DELETED],
  ["BANNED_USER", ACCOUNT_BLOCKED],
  // KEEP ORDER: a code, then its words
  ["email_not_found", "Use an account with an email."],
  ["internal_server_error", OUR_FAULT],
  ["signed_out", SIGNED_OUT],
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
      {signInWords.get(code) ?? "Sign-in failed. Try again."}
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
