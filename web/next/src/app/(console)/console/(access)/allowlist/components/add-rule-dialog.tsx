"use client"

import { type AllowlistRule, parseAllowlistRule } from "@packages/auth/access"
import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"
import { z } from "zod"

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

// The endpoint's own cap on a rule value. The same number as Q_MAX today and deliberately its own constant: one bounds a search term, the other an email address.
const RULE_MAX = 254

const formSchema = z.object({
  value: z
    .string()
    .max(RULE_MAX)
    .refine((input) => parseAllowlistRule(input) !== null, {
      message: "Enter a domain like @example.com or a full email address.",
    }),
})

function describeRule(rule: AllowlistRule) {
  return rule.kind === "domain"
    ? `Anyone at ${rule.value.slice(1)} gets console access`
    : `${rule.value} gets console access`
}

// One field, because a rule is one string. The preview says who it will admit before it is added.
export default function AddRuleDialog({
  onAdded,
  open,
  setOpen,
}: {
  onAdded: () => void
  open: boolean
  setOpen: (open: boolean) => void
}) {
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

  // The schema is parseAllowlistRule itself, so the field accepts exactly what the API will: one rule, written once, checked on both sides of the request.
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
      {/* The form IS the popup: DialogContent lays its children out and DialogFooter bleeds to the popup edges, so wrapping them in a form instead would collapse every gap and misalign that bleed. */}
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
                    maxLength={RULE_MAX}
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
          <Button type="submit" disabled={create.isPending}>
            Add rule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
