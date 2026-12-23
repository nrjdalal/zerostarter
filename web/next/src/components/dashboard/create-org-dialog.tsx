"use client"

import { useForm } from "@tanstack/react-form"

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
import { z } from "@/lib/zod"

const formSchema = z.object({
  name: z.string().check(z.minLength(2), z.maxLength(32)),
})

export const CreateOrgDialog = ({
  onCreated,
  open,
  orgTransitioning,
  setOpen,
  setOrgTransitioning,
}: {
  onCreated: (organizationId: string) => Promise<unknown>
  open: boolean
  orgTransitioning: boolean
  setOpen: (open: boolean) => void
  setOrgTransitioning: (transitioning: boolean) => void
}) => {
  const form = useForm({
    defaultValues: {
      name: "",
    },
    onSubmit: async ({ value }) => {
      setOrgTransitioning(true)
      try {
        const name = value.name.trim()
        const slug = slugify(name, 4)
        const result = await authClient.organization.create({ name, slug }).catch(() => null)

        if (!result || result.error) {
          toast.add({
            title: result?.error.message || "Failed to create organization",
            type: "error",
          })
          return
        }

        if (result.data) {
          const switched = await authClient.organization
            .setActive({ organizationId: result.data.id })
            .catch(() => null)
          setOpen(false)
          form.reset()
          if (!switched?.data) {
            toast.add({
              title:
                "Organization created, but switching to it failed. Reload the page, then select it in the sidebar.",
              type: "error",
            })
            return
          }
          toast.add({ title: "Organization created!", type: "success" })
          await onCreated(result.data.id)
        }
      } finally {
        setOrgTransitioning(false)
      }
    },
    validators: {
      onChange: formSchema,
      onSubmit: formSchema,
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) form.reset()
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
                      disabled={orgTransitioning}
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
            disabled={orgTransitioning}
            focusableWhenDisabled
          >
            {orgTransitioning ? <Spinner /> : null}
            Create organization
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
