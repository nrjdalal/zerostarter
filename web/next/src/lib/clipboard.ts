import { toast } from "@/components/ui/toast"
import { toastError } from "@/lib/toast-error"

// Copying is one operation with one failure mode, so it says so in one place. writeText rejects on a denied permission or a non-secure origin, which is worth telling someone about rather than looking like nothing happened. With no message, success shows no toast and the caller shows its own "copied" state from the result.
export const copyToClipboard = async (value: string, message?: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(value)
    if (message) toast.add({ title: message, type: "success" })
    return true
  } catch {
    toastError(undefined, "Copy failed")
    return false
  }
}
