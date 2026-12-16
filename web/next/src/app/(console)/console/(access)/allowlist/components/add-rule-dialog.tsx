"use client"

import { parseAllowlistRule } from "@packages/auth/access"
import type { AllowlistRule } from "@packages/auth/access"
import { MAX_EMAIL_LENGTH } from "@packages/config/limits"
import { useForm } from "@tanstack/react-form"

import { FormDialog } from "@/components/common/form-dialog"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { toast } from "@/components/ui/toast"
import { apiClient, unwrap } from "@/lib/api/client"
import { formValidators } from "@/lib/forms"
import { z } from "@/lib/zod"

const formSchema = z.object({
  value: z.string().check(
    // WHY: an over-long paste names its length alone; abort stops the rule check after it, which would add a second error.
    z.maxLength(MAX_EMAIL_LENGTH, { abort: true }),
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
  const form = useForm({
    defaultValues: { value: "" },
    onSubmit: async ({ value }) => {
      const rule = parseAllowlistRule(value.value)
      if (!rule) return
      const { data, error } = await unwrap(
        apiClient.v1.admin.allowlist.$post({ json: { value: rule.value } }),
      )
      if (error) throw new Error(error.message)
      setOpen(false)
      toast.add({ title: `${data.rule.value} added`, type: "success" })
      onAdded()
    },
    validators: formValidators(formSchema),
  })

  return (
    <FormDialog
      form={form}
      open={open}
      onOpenChange={setOpen}
      title="Add a rule"
      description="A domain covers everyone at it, an address covers one person. Both get member, the read-only rung; promote further from the Users table."
      submit="Add rule"
    >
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
              />
              {isInvalid ? (
                <FieldError errors={field.state.meta.errors} />
              ) : (
                <FieldDescription className="wrap-anywhere">
                  {parsed ? describeRule(parsed) : "For example @example.com, or ada@example.com."}
                </FieldDescription>
              )}
            </Field>
          )
        }}
      </form.Field>
    </FormDialog>
  )
}
