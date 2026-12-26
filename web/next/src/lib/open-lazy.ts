import { toast } from "@/components/ui/toast"

export const CANNOT_OPEN = "Can't open this. Reload the page."

// WHY: a dialog whose code cannot load closes again and says so, or its button would seem to do nothing.
export const openLazy = <T>(
  load: () => Promise<T>,
  setDialog: (dialog: T) => void,
  setOpen: (open: boolean) => void,
) => {
  setOpen(true)
  load().then(setDialog, () => {
    setOpen(false)
    toast.add({ title: CANNOT_OPEN, type: "error" })
  })
}
