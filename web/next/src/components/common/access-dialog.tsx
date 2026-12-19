"use client"

import { site } from "@packages/config/site"
import { env, isDevelopment } from "@packages/env/web-next-client"
import { RiGithubFill, RiGoogleFill, RiLayoutGridFill } from "@remixicon/react"
import { useForm } from "@tanstack/react-form"
import { queryOptions, useQuery } from "@tanstack/react-query"
import type { QueryClient } from "@tanstack/react-query"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import type { RefObject } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { apiClient, unwrap } from "@/lib/api/client"
import { authClient } from "@/lib/auth/client"
import { config } from "@/lib/config"
import { emailField, formValidators, submitError } from "@/lib/forms"
import { z } from "@/lib/zod"

const formSchema = z.object({
  email: emailField,
})

export const providersQuery = queryOptions({
  queryFn: async () => {
    const { data, error } = await unwrap(apiClient.auth.providers.$get())
    if (error) throw new Error(error.message)
    return data
  },
  queryKey: ["auth-providers"],
  staleTime: Infinity,
})

export const warmAccess = (queryClient: QueryClient) => queryClient.prefetchQuery(providersQuery)

export const AccessDialog = ({
  onOpenChange,
  open,
  triggerRef,
}: {
  onOpenChange: (open: boolean) => void
  open: boolean
  triggerRef: RefObject<HTMLElement | null>
}) => {
  const pathname = usePathname()
  const [loader, setLoader] = useState<"email" | "github" | "google" | null>(null)
  const [error, setError] = useState<string | null>(null)
  // WHY: a request that ends after the panel closed belongs to that opening, so its error stays out of the next one.
  const opening = useRef(0)
  const isDev = isDevelopment(env.NEXT_PUBLIC_NODE_ENV)

  const { data, isError, isPending } = useQuery(providersQuery)
  const agentEnabled = isDev && (data?.providers.includes("agent") ?? false)
  const githubEnabled = data?.providers.includes("github") ?? false
  const googleEnabled = data?.providers.includes("google") ?? false
  const magicLinkEnabled = data?.providers.includes("magic-link") ?? false
  const hasAlternatives = agentEnabled || githubEnabled || googleEnabled
  const hasNoProviders = !magicLinkEnabled && !hasAlternatives

  useEffect(() => {
    setLoader(null)
  }, [pathname])

  const form = useForm({
    defaultValues: {
      email: "",
    },
    onSubmit: async ({ value }) => {
      setLoader("email")
      try {
        const res = await authClient.signIn.magicLink({
          callbackURL: `${config.app.url}/dashboard`,
          email: value.email,
        })
        if (res.error) throw new Error(res.error.message || "Provider Not Found")
        toast.add({ title: "Check your email for the magic link!", type: "success" })
        form.reset()
      } finally {
        setLoader(null)
      }
    },
    validators: formValidators(formSchema),
  })

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(next) => {
        if (next) return
        opening.current += 1
        form.reset()
        setError(null)
      }}
    >
      <DialogContent className="max-w-md" initialFocus={false} finalFocus={triggerRef}>
        <div className="flex flex-col gap-6">
          <div className="flex flex-col items-center gap-2">
            <div className="flex flex-col items-center gap-2 font-medium">
              <div className="flex size-8 items-center justify-center rounded-md">
                <RiLayoutGridFill className="size-6" />
              </div>
              <span className="sr-only">{site.name}</span>
            </div>
            <DialogTitle className="text-xl font-semibold">Welcome to {site.name}</DialogTitle>
          </div>
          {magicLinkEnabled && (
            <form
              id="email"
              className="flex flex-col gap-4"
              noValidate
              onSubmit={async (e) => {
                e.preventDefault()
                const at = opening.current
                setError(null)
                const failed = await submitError(form)
                if (at === opening.current) setError(failed)
              }}
            >
              <FieldGroup>
                <form.Field name="email">
                  {(field) => {
                    const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
                    return (
                      <Field data-invalid={isInvalid}>
                        <FieldLabel htmlFor={field.name}>Email</FieldLabel>
                        <Input
                          id={field.name}
                          type="email"
                          name={field.name}
                          autoComplete="email"
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(e) => field.handleChange(e.target.value)}
                          aria-invalid={isInvalid}
                          placeholder="you@example.com"
                          disabled={loader === "email"}
                        />
                        {isInvalid && <FieldError errors={field.state.meta.errors} />}
                      </Field>
                    )
                  }}
                </form.Field>
              </FieldGroup>
              {error && <FieldError>{error}</FieldError>}
              <Button
                form="email"
                type="submit"
                variant="secondary"
                className="w-full"
                disabled={loader === "email"}
                focusableWhenDisabled
              >
                {loader === "email" ? <Spinner /> : null}
                Sign in/up
              </Button>
            </form>
          )}
          {magicLinkEnabled && hasAlternatives && (
            <div className="relative text-center text-sm after:absolute after:inset-0 after:top-1/2 after:z-0 after:flex after:items-center after:border-t after:border-border">
              <span className="relative z-10 bg-popover px-2 text-xs text-muted-foreground">
                OR
              </span>
            </div>
          )}
          {hasAlternatives && (
            <div className="grid gap-4">
              {agentEnabled && (
                <form action={apiClient.agents["sign-in-as"].$url().href} method="POST">
                  <Button type="submit" variant="outline" className="w-full">
                    Login (agents)
                  </Button>
                </form>
              )}
              {githubEnabled && (
                <Button
                  variant="outline"
                  type="button"
                  className="w-full"
                  onClick={async () => {
                    setLoader("github")
                    const res = await authClient.signIn.social({
                      callbackURL: `${config.app.url}/dashboard`,
                      errorCallbackURL: `${config.app.url}${pathname}`,
                      provider: "github",
                    })
                    if (res.error) {
                      toast.add({
                        title: res.error.message || "Could not sign in with GitHub",
                        type: "error",
                      })
                      setLoader(null)
                    }
                  }}
                  disabled={loader === "github"}
                  focusableWhenDisabled
                >
                  {loader === "github" ? <Spinner /> : <RiGithubFill />}
                  Continue with GitHub
                </Button>
              )}
              {googleEnabled && (
                <Button
                  variant="outline"
                  type="button"
                  className="w-full"
                  onClick={async () => {
                    setLoader("google")
                    const res = await authClient.signIn.social({
                      callbackURL: `${config.app.url}/dashboard`,
                      errorCallbackURL: `${config.app.url}${pathname}`,
                      provider: "google",
                    })
                    if (res.error) {
                      toast.add({
                        title: res.error.message || "Could not sign in with Google",
                        type: "error",
                      })
                      setLoader(null)
                    }
                  }}
                  disabled={loader === "google"}
                  focusableWhenDisabled
                >
                  {loader === "google" ? <Spinner /> : <RiGoogleFill />}
                  Continue with Google
                </Button>
              )}
              <div className="text-center text-xs text-balance text-muted-foreground">
                By clicking continue, you agree to our Terms of Service and Privacy Policy.
              </div>
            </div>
          )}
          {hasNoProviders &&
            (isPending ? (
              <div className="flex justify-center text-muted-foreground">
                <Spinner />
              </div>
            ) : isError ? (
              <p className="text-center text-sm text-muted-foreground">
                Could not load sign-in options. Refresh to try again.
              </p>
            ) : (
              <p className="text-center text-sm text-muted-foreground">
                No sign-in options are configured yet.
                {isDev && " Set AGENT_SIGNIN_ENABLED=true in .env to enable local agent login."}
              </p>
            ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
