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
import { z } from "@/lib/zod"

const RULE_MAX = MAX_EMAIL_LENGTH

const formSchema = z.object({
  value: z.string().check(
    z.maxLength(RULE_MAX),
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
    onError: (error) => toast.add({ title: error.message, type: "error" }),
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
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) form.reset()
      }}
      open={open}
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
                    aria-invalid={isInvalid}
                    autoComplete="off"
                    disabled={create.isPending}
                    id={field.name}
                    maxLength={RULE_MAX}
                    name={field.name}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    placeholder="@example.com"
                    value={field.state.value}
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
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button disabled={create.isPending} focusableWhenDisabled type="submit">
            Add rule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
