"use client"

import { MAX_EMAIL_LENGTH } from "@packages/config/limits"
import { features, site } from "@packages/config/site"
import { revalidateLogic } from "@tanstack/react-form"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { notFound } from "next/navigation"
import { useState } from "react"

import { TextField } from "@/components/form/text-field"
import { Avatar, AvatarFallback, AvatarGroup } from "@/components/ui/avatar"
import { toast } from "@/components/ui/toast"
import { useAppForm } from "@/hooks/use-app-form"
import { apiClient, unwrap } from "@/lib/api/client"
import { z } from "@/lib/zod"

const formSchema = z.object({
  email: z
    .email({ error: "Please enter a valid email address." })
    .check(
      z.maxLength(
        MAX_EMAIL_LENGTH,
        `Please enter an email address of at most ${MAX_EMAIL_LENGTH} characters.`,
      ),
    ),
  // honeypot: unconstrained so it never blocks submission; the server silently drops bots
  subject: z.string(),
})

const WaitlistCount = () => {
  // the API returns a display-ready count (floored and rounded server-side)
  const { data } = useQuery({
    queryFn: async () => {
      const { data, error } = await unwrap(apiClient.waitlist.$get())
      // swallowing the error is deliberate: the count is non-critical chrome, so a failure just hides it
      if (error) return null
      return data
    },
    queryKey: ["waitlist-count"],
  })

  // fixed-height slot so the count appearing never shifts the layout
  return (
    <div className="mt-10 flex h-7 items-center justify-center">
      {data && data.count > 0 && (
        <div className="flex animate-in items-center gap-3 duration-500 fade-in">
          <AvatarGroup>
            <Avatar className="size-7">
              <AvatarFallback className="bg-chart-2 text-xs text-white">A</AvatarFallback>
            </Avatar>
            <Avatar className="size-7">
              <AvatarFallback className="bg-chart-3 text-xs text-white">B</AvatarFallback>
            </Avatar>
            <Avatar className="size-7">
              <AvatarFallback className="bg-chart-4 text-xs text-white">C</AvatarFallback>
            </Avatar>
          </AvatarGroup>
          <span className="text-sm text-muted-foreground">
            {data.count}+ people on the waitlist
          </span>
        </div>
      )}
    </div>
  )
}

const WaitlistPage = () => {
  if (!features.waitlist) notFound()

  const [joined, setJoined] = useState(false)
  const queryClient = useQueryClient()

  const form = useAppForm({
    // `subject` is a honeypot: humans never see it, bots fill it (dodges browser autofill)
    defaultValues: { email: "", subject: "" },
    onSubmit: async ({ value }) => {
      const { error } = await unwrap(apiClient.waitlist.$post({ json: value }))
      if (error) {
        toast.add({ title: error.message || "Request failed", type: "error" })
        return
      }
      setJoined(true)
      queryClient.invalidateQueries({ queryKey: ["waitlist-count"] })
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: formSchema },
  })

  return (
    <main className="flex min-h-svh flex-col items-center justify-center p-8 text-center">
      <div className="mx-auto flex w-full max-w-xl flex-col items-center">
        <h1 className="mb-4 text-5xl font-bold tracking-tight sm:text-6xl">{site.name}</h1>
        <p className="mb-8 max-w-md text-lg text-muted-foreground">{site.tagline}</p>

        {joined ? (
          // matches the single-row form height so submitting never shifts the layout (sm+); on mobile the form stacks
          <div className="flex min-h-12 w-full items-center justify-center text-lg text-success">
            {"You're on the list. We'll be in touch soon."}
          </div>
        ) : (
          // WHY: from sm up the error is out of the flow; on a phone it stays in it, so it never covers the button below.
          <form.AppForm>
            <form.Form className="flex w-full flex-col gap-2 **:data-[slot=field]:relative **:data-[slot=field-error]:mt-1 **:data-[slot=field-error]:text-center sm:flex-row sm:items-center sm:**:data-[slot=field-error]:absolute sm:**:data-[slot=field-error]:top-full sm:**:data-[slot=field-error]:left-0 sm:**:data-[slot=field-error]:text-left">
              <form.Field name="subject">
                {(field) => (
                  <input
                    type="text"
                    name={field.name}
                    value={field.state.value}
                    onChange={(e) => field.handleChange(e.target.value)}
                    className="absolute -left-[9999px] h-px w-px opacity-0"
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                  />
                )}
              </form.Field>
              <form.AppField name="email">
                {() => (
                  <TextField
                    type="email"
                    className="h-12 px-4 text-center text-base sm:text-left"
                    hideLabel
                    label="Email"
                    placeholder="you@example.com"
                  />
                )}
              </form.AppField>
              <form.SubmitButton size="lg" className="h-12 w-full px-6 text-base sm:w-auto">
                Join the waitlist
              </form.SubmitButton>
            </form.Form>
          </form.AppForm>
        )}

        <WaitlistCount />
      </div>
    </main>
  )
}

export default WaitlistPage
