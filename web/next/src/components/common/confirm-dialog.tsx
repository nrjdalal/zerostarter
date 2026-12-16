"use client"

import { useRef } from "react"
import type { ReactNode } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

// One confirm for every "are you sure" in the app, because the scaffold is the part that drifts: the pending state opens it, preventDefault keeps it open while the work runs, and every control disables so a second click cannot fire the same mutation twice.
export const ConfirmDialog = ({
  action,
  description,
  onConfirm,
  onOpenChange,
  open,
  pending = false,
  title,
  variant,
}: {
  action: string
  description: ReactNode
  onConfirm: () => void
  onOpenChange: (open: boolean) => void
  open: boolean
  pending?: boolean
  title: ReactNode
  variant?: "default" | "destructive"
}) => {
  // WHY: a caller's labels go blank or flip as its pending state clears on close, so the dialog keeps the ones it last showed open until it has animated out.
  const shown = useRef({ title, action, description, variant })
  if (open) shown.current = { title, action, description, variant }
  const labels = shown.current

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{labels.title}</AlertDialogTitle>
          <AlertDialogDescription>{labels.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant={labels.variant}
            disabled={pending}
            focusableWhenDisabled
            onClick={(event) => {
              // The dialog would close on click and take the pending state with it, so the mutation would lose what it was acting on.
              event.preventDefault()
              onConfirm()
            }}
          >
            {labels.action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
