import { toast } from "@/components/ui/toast"

const text = (value: unknown) => (typeof value === "string" && value ? value : undefined)

export const toastError = (error: unknown, fallback: string) => {
  const message = text(error) ?? text((error as { message?: unknown } | null | undefined)?.message)
  return toast.add({ title: message ?? fallback, type: "error" })
}
