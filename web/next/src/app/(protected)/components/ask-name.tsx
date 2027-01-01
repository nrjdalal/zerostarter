"use client"

import { site } from "@packages/config/site"

import { NameForm } from "@/app/(protected)/dashboard/user/settings/components/name-form"
import { Button } from "@/components/ui/button"
import { useLogOut } from "@/hooks/use-log-out"

export const AskName = () => {
  const { isLoggingOut, logOut } = useLogOut()

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-sm flex-col justify-center gap-6 p-4">
      <h1 className="text-xl font-semibold">Welcome to {site.name}</h1>
      <NameForm name="" label="Your name" submit="Continue" />
      <Button
        variant="outline"
        className="self-start"
        disabled={isLoggingOut}
        focusableWhenDisabled
        onClick={logOut}
      >
        Log out
      </Button>
    </main>
  )
}
