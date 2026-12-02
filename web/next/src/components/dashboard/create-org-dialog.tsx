"use client"

import { useForm } from "@tanstack/react-form"
import { z } from "zod"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { authClient } from "@/lib/auth/client"
import { slugify } from "@/lib/utils"

const formSchema = z.object({
  name: z.string().min(2).max(32),
})

export default function CreateOrgDialog({
  createDialogOpen,
  onCreated,
  setCreateDialogOpen,
  setIsOrgTransitioning,
}: {
  createDialogOpen: boolean
  onCreated: (organizationId: string) => void
  setCreateDialogOpen: (open: boolean) => void
  setIsOrgTransitioning: (transitioning: boolean) => void
}) {
  const form = useForm({
    defaultValues: {
      name: "",
    },
    validators: {
      onSubmit: formSchema,
      onChange: formSchema,
    },
    onSubmit: async ({ value }) => {
      setIsOrgTransitioning(true)
      try {
        const name = value.name.trim()
        const slug = slugify(name, 4)
        const result = await authClient.organization.create({
          name,
          slug,
        })

        if (result.error) {
          toast.add({
            title: result.error.message || "Failed to create organization",
            type: "error",
          })
          return
        }

        if (result.data) {
          await authClient.organization.setActive({ organizationId: result.data.id })
          onCreated(result.data.id)
          setCreateDialogOpen(false)
          form.reset()
          toast.add({ title: "Organization created!", type: "success" })
        }
      } finally {
        setIsOrgTransitioning(false)
      }
    },
  })

  return (
    <Dialog
      open={createDialogOpen}
      onOpenChange={(open) => {
        setCreateDialogOpen(open)
        if (!open) form.reset()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create organization</DialogTitle>
          <DialogDescription>
            Create a new organization to collaborate with others.
          </DialogDescription>
        </DialogHeader>
        <form
          id="create-org"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            form.handleSubmit()
          }}
        >
          <FieldGroup>
            <form.Field name="name">
              {(field) => {
                const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor={field.name}>Name</FieldLabel>
                    <Input
                      id={field.name}
                      name={field.name}
                      className="focus:placeholder:opacity-0"
                      placeholder="Acme Inc."
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      aria-invalid={isInvalid}
                      disabled={form.state.isSubmitting}
                    />
                    {isInvalid && <FieldError errors={field.state.meta.errors} />}
                  </Field>
                )
              }}
            </form.Field>
          </FieldGroup>
          <Button
            type="submit"
            variant="secondary"
            className="w-full"
            disabled={form.state.isSubmitting}
          >
            {form.state.isSubmitting ? <Spinner /> : null}
            Create organization
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
