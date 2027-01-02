"use client"

import { site } from "@packages/config/site"
import dynamic from "next/dynamic"

// WHY: the layout of every dashboard page brings this file along, so the form loads only for a person who is asked.
const NameForm = dynamic(() =>
  import("@/app/(protected)/dashboard/user/settings/components/name-form").then((m) => m.NameForm),
)

export const AskName = () => (
  <main className="mx-auto flex min-h-svh w-full max-w-sm flex-col justify-center gap-6 p-4">
    <h1 className="text-xl font-semibold">Welcome to {site.name}</h1>
    <NameForm name="" label="Your name" submit="Continue" />
  </main>
)
