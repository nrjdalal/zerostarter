"use client"

import { parseAllowlistRule } from "@packages/auth/access"
import type { AllowlistRule } from "@packages/auth/access"
import { MAX_EMAIL_LENGTH } from "@packages/config/limits"
import { revalidateLogic } from "@tanstack/react-form"

import { TextField } from "@/components/form/text-field"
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
import { FieldGroup } from "@/components/ui/field"
import { toast } from "@/components/ui/toast"
import { useAppForm } from "@/hooks/use-app-form"
import { apiClient, unwrap } from "@/lib/api/client"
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

const describeRule = (rule: AllowlistRule | null) => {
  if (!rule) return "For example @example.com, or ada@example.com."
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
  const form = useAppForm({
    defaultValues: { value: "" },
    onSubmit: async ({ value }) => {
      const { data, error } = await unwrap(apiClient.v1.admin.allowlist.$post({ json: value }))
      if (error) {
        toast.add({ title: error.message || "Request failed", type: "error" })
        return
      }
      setOpen(false)
      form.reset()
      toast.add({ title: `${data.rule.value} added`, type: "success" })
      onAdded()
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: formSchema },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next && !form.state.isSubmitting) form.reset()
      }}
    >
      <form.AppForm>
        <DialogContent render={<form.Form />}>
          <DialogHeader>
            <DialogTitle>Add a rule</DialogTitle>
            <DialogDescription>
              A domain covers everyone at it, an address covers one person. Both get member, the
              read-only rung; promote further from the Users table.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <form.AppField name="value">
              {(field) => (
                <TextField
                  autoComplete="off"
                  description={describeRule(parseAllowlistRule(field.state.value))}
                  label="Domain or email address"
                  placeholder="@example.com"
                />
              )}
            </form.AppField>
          </FieldGroup>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" type="button" />}>Cancel</DialogClose>
            <form.SubmitButton>Add rule</form.SubmitButton>
          </DialogFooter>
        </DialogContent>
      </form.AppForm>
    </Dialog>
  )
}
