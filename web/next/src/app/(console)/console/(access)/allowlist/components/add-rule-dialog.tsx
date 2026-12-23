"use client"

import { parseAllowlistRule } from "@packages/auth/access"
import type { AllowlistRule } from "@packages/auth/access"
import { MAX_EMAIL_LENGTH } from "@packages/config/limits"
import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { toast } from "@/components/ui/toast"
import { apiClient, unwrap } from "@/lib/api/client"
import { toastError } from "@/lib/toast-error"
import { z } from "@/lib/zod"

const RULE_MAX = MAX_EMAIL_LENGTH

const formSchema = z.object({
  value: z.string().check(
    z.maxLength(RULE_MAX, `Enter a rule of at most ${RULE_MAX} characters.`),
    z.refine((input) => parseAllowlistRule(input) !== null, {
      message: "Enter a domain like @example.com or a full email address.",
    }),
  ),
})

const describeRule = (rule: AllowlistRule) => {
  return rule.kind === "domain"
    ? `Anyone at ${rule.value.slice(1)} gets console access`
    : `${rule.value} gets console access`
}

export const AddRuleDialog = ({
  onAdded,
  open,
  setOpen,
}: {
  onAdded: () => void
  open: boolean
  setOpen: (open: boolean) => void
}) => {
  const create = useMutation({
    mutationFn: async (input: string) => {
      const { data, error } = await unwrap(
        apiClient.v1.admin.allowlist.$post({ json: { value: input } }),
      )
      if (error) throw new Error(error.message)
      return data
    },
    onError: (error) => toastError(error, "Request failed"),
    onSuccess: (data) => {
      setOpen(false)
      form.reset()
      toast.add({ title: `${data.rule.value} added`, type: "success" })
      onAdded()
    },
  })

  const form = useForm({
    defaultValues: { value: "" },
    onSubmit: async ({ value }) => {
      const rule = parseAllowlistRule(value.value)
      if (rule) await create.mutateAsync(rule.value)
    },
    validators: { onChange: formSchema, onSubmit: formSchema },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) form.reset()
      }}
    >
      <DialogContent
        render={
          <form
            onSubmit={(event) => {
              event.preventDefault()
              form.handleSubmit()
            }}
          />
        }
      >
        <DialogHeader>
          <DialogTitle>Add a rule</DialogTitle>
          <DialogDescription>
            A domain covers everyone at it, an address covers one person. Both get member, the
            read-only rung; promote further from the Users table.
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <form.Field name="value">
            {(field) => {
              const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
              const parsed = parseAllowlistRule(field.state.value)
              return (
                <Field data-invalid={isInvalid}>
                  <FieldLabel htmlFor={field.name}>Domain or email address</FieldLabel>
                  <Input
                    id={field.name}
                    name={field.name}
                    autoComplete="off"
                    placeholder="@example.com"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    aria-invalid={isInvalid}
                    disabled={create.isPending}
                  />
                  {isInvalid ? (
                    <FieldError errors={field.state.meta.errors} />
                  ) : (
                    <FieldDescription>
                      {parsed
                        ? describeRule(parsed)
                        : "For example @example.com, or ada@example.com."}
                    </FieldDescription>
                  )}
                </Field>
              )
            }}
          </form.Field>
        </FieldGroup>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" type="button" />}>Cancel</DialogClose>
          <Button type="submit" disabled={create.isPending} focusableWhenDisabled>
            Add rule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
