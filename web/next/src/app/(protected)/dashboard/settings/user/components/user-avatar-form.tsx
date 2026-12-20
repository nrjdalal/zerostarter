"use client"

import { FILE_PRESETS, fileInputProps } from "@packages/config/files"
import { env } from "@packages/env/web-next-client"
import { useForm, useStore } from "@tanstack/react-form"
import type { User } from "better-auth/types"
import { useRouter } from "next/navigation"
import { useState } from "react"

import { getInitials } from "@/components/shell/sidebar-user-menu"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSet,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { apiClient, unwrap } from "@/lib/api/client"
import { authClient } from "@/lib/auth/client"
import { fileHint, fileSchema, resizeImage, waitForFile } from "@/lib/files"
import { z } from "@/lib/zod"

const PRESET = "user-avatar"
const formSchema = z.object({ avatar: fileSchema(PRESET) })

export const UserAvatarForm = ({ user }: { user: User }) => {
  const router = useRouter()
  const [preview, setPreview] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const form = useForm({
    defaultValues: { avatar: null as File | null },
    onSubmit: async ({ value }) => {
      const previous = preview
      let next = ""
      try {
        const resized = await resizeImage(value.avatar!, FILE_PRESETS[PRESET].transform)
        next = URL.createObjectURL(resized)
        setPreview(next)
        const { data, error } = await unwrap(
          apiClient.v1.files.$post({ form: { file: resized, preset: PRESET } }),
        )
        if (error) throw new Error(error.message)
        // WHY: update-user takes the api's own origin alone, whichever origin the browser calls
        const url = new URL(`/api/v1/files/${data.id}`, env.NEXT_PUBLIC_API_URL).href
        if (!(await waitForFile(url))) throw new Error("The picture could not be processed")
        const update = await authClient.updateUser({ image: url })
        if (update.error) throw new Error(update.error.message)
        if (previous) URL.revokeObjectURL(previous)
        toast.add({ title: "Profile picture updated", type: "success" })
        router.refresh()
      } catch (failure) {
        // WHY: processing may already have replaced and deleted the old picture, so show the server's
        setPreview(null)
        if (previous) URL.revokeObjectURL(previous)
        if (next) URL.revokeObjectURL(next)
        // WHY: a TypeError is the browser's own network failure, whose text names no next step
        const plain = failure instanceof Error && !(failure instanceof TypeError) && failure.message
        setError(plain || "The picture could not be saved. Try again.")
        router.refresh()
      }
    },
    validators: { onSubmit: formSchema },
  })
  const pending = useStore(form.store, (state) => state.isSubmitting)

  return (
    <form
      noValidate
      className="relative flex w-full flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        form.handleSubmit()
      }}
    >
      <FieldSet disabled={pending}>
        <FieldGroup>
          <Item variant="outline">
            <ItemMedia>
              <Avatar size="lg">
                <AvatarImage src={preview ?? user.image ?? ""} alt={user.name} />
                <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
              </Avatar>
            </ItemMedia>
            <ItemContent>
              <ItemTitle>{user.name}</ItemTitle>
              <ItemDescription>{user.email}</ItemDescription>
            </ItemContent>
            {pending ? <Spinner /> : null}
          </Item>
          <form.Field name="avatar">
            {(field) => {
              const invalid = field.state.meta.errors.length > 0 || error !== null
              const describedBy = invalid
                ? `${field.name}-hint ${field.name}-error`
                : `${field.name}-hint`
              return (
                <Field data-invalid={invalid}>
                  <FieldLabel htmlFor={field.name}>Profile picture</FieldLabel>
                  <Input
                    {...fileInputProps(PRESET)}
                    id={field.name}
                    name={field.name}
                    aria-describedby={describedBy}
                    aria-invalid={invalid}
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      // WHY: emptied, so picking the same file again still fires a change
                      event.target.value = ""
                      if (!file) return
                      setError(null)
                      field.handleChange(file)
                      form.handleSubmit()
                    }}
                  />
                  <FieldDescription id={`${field.name}-hint`}>{fileHint(PRESET)}</FieldDescription>
                  <FieldError id={`${field.name}-error`} errors={field.state.meta.errors}>
                    {error}
                  </FieldError>
                </Field>
              )
            }}
          </form.Field>
        </FieldGroup>
      </FieldSet>
    </form>
  )
}
