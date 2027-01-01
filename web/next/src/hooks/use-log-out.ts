import { useState } from "react"

import { toast } from "@/components/ui/toast"
import { authClient } from "@/lib/auth/client"
import { leaveSignedOut } from "@/lib/auth/org-name"
import { errorText, STILL_SIGNED_IN } from "@/lib/error-text"

export const useLogOut = () => {
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  const logOut = async () => {
    setIsLoggingOut(true)
    const { data, error } = await authClient.signOut().catch((error) => ({ data: null, error }))
    if (data) return leaveSignedOut()
    toast.add({ title: errorText(error, STILL_SIGNED_IN), type: "error" })
    setIsLoggingOut(false)
  }

  return { isLoggingOut, logOut }
}
