"use client"

import { FILE_PRESETS } from "@packages/config/files"
import { UNREADABLE_PICTURE } from "@packages/shared/errors"
import { RiAddLine } from "@remixicon/react"
import { useMutation } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { useRef } from "react"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldTitle } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { apiClient, unwrap } from "@/lib/api/client"
import { authClient } from "@/lib/auth/client"
import { errorText, UserError } from "@/lib/error-text"
import { shrinkPicture } from "@/lib/files"

const UPLOADED = "/api/v1/files/"

const upload = async (picked: File) => {
  const file = await shrinkPicture(picked, FILE_PRESETS["user-avatar"]).catch(() => {
    throw new UserError(UNREADABLE_PICTURE)
  })
  const { data, error } = await unwrap(
    apiClient.v1.files.$post({ form: { file, preset: "user-avatar" } }),
  )
  // WHY: the API's own sentence says one minute, and this limit lasts ten.
  if (error?.code === "TOO_MANY_REQUESTS") throw new UserError("Too many tries. Try again later.")
  if (error) throw error
  return UPLOADED + data.id
}

const remove = async (image: string) => {
  const { error } = image.startsWith(UPLOADED)
    ? await unwrap(
        apiClient.v1.files[":id"].$delete({ param: { id: image.slice(UPLOADED.length) } }),
      )
    : await authClient.updateUser({ image: null }).catch((error) => ({ error }))
  if (error) throw new UserError(errorText(error, "Picture not removed. Try again."))
  return null
}

export const Picture = ({ image }: { image: string | null | undefined }) => {
  const router = useRouter()
  const change = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const save = useMutation({
    mutationFn: ({ file }: { file?: File; preview: string }): Promise<string | null> =>
      file ? upload(file) : remove(saved!),
    // WHY: with no connection the default mode holds the write and says nothing, so it runs and fails at once instead.
    networkMode: "always",
    onSuccess: (_, { file }) => {
      toast.add({ title: file ? "Picture updated" : "Picture removed", type: "success" })
      // WHY: the sidebar's picture comes from the layout's server read, which a refresh runs again.
      router.refresh()
    },
  })
  // WHY: the page reads the new address a moment after the save, so a Remove pressed before that uses the one the save gave.
  const saved = save.isSuccess ? save.data : image
  // WHY: the picked file shows at once, and the saved picture comes back if it could not be saved.
  const shown = save.variables && !save.isError ? save.variables.preview : image

  return (
    <Field>
      <FieldTitle>Picture</FieldTitle>
      <div className="flex items-center gap-4">
        <Avatar className="size-16">
          <AvatarImage src={shown || undefined} alt="Your picture" />
          <AvatarFallback>{!shown && <RiAddLine />}</AvatarFallback>
        </Avatar>
        <input
          ref={input}
          hidden
          type="file"
          accept={FILE_PRESETS["user-avatar"].accept.join()}
          onChange={({ target }) => {
            const file = target.files?.[0]
            if (file) save.mutate({ file, preview: URL.createObjectURL(file) })
            // WHY: emptied, so choosing the same file again still counts as a change.
            target.value = ""
          }}
        />
        <Button
          ref={change}
          variant="outline"
          size="sm"
          disabled={save.isPending}
          focusableWhenDisabled
          onClick={() => input.current?.click()}
        >
          {save.isPending && <Spinner />}
          {shown ? "Change picture" : "Add picture"}
        </Button>
        {shown && (
          <Button
            variant="ghost"
            size="sm"
            aria-label="Remove picture"
            disabled={save.isPending}
            focusableWhenDisabled
            onClick={() => {
              // WHY: this button goes away, and the keyboard focus with it.
              change.current?.focus()
              save.mutate({ preview: "" })
            }}
          >
            Remove
          </Button>
        )}
      </div>
      <FieldError>{save.error && errorText(save.error)}</FieldError>
    </Field>
  )
}
