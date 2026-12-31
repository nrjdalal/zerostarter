"use client"

import { RiArrowLeftLine } from "@remixicon/react"
import { useMutation } from "@tanstack/react-query"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useRef, useState } from "react"

import { PageHeader } from "@/components/shell/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item"
import { toast } from "@/components/ui/toast"
import { authClient } from "@/lib/auth/client"
import { errorText } from "@/lib/error-text"

type Device = { id: string; name: string; lastUsed: string }

// WHY: the page holds no session's token, so the browser reads it at the press.
const endSession = async (id: string) => {
  const { data, error } = await authClient.listSessions()
  const session = data?.find((one) => one.id === id)
  return session ? authClient.revokeSession({ token: session.token }) : { data: null, error }
}

export const Devices = ({ current, others }: { current: string; others: Device[] }) => {
  const [ended, setEnded] = useState<string[]>([])
  const list = useRef<HTMLDivElement>(null)
  const router = useRouter()

  const logOut = useMutation({
    mutationFn: async ({ id }: { button: HTMLButtonElement; id?: string }) => {
      const { data, error } = id ? await endSession(id) : await authClient.revokeOtherSessions()
      if (error) throw error
      return data
    },
    // WHY: with no connection the default mode holds the write and says nothing, so it runs and fails at once instead.
    networkMode: "always",
    onError: (error) =>
      toast.add({
        title: errorText(error, "Log out failed. Try again."),
        type: "error",
      }),
    onSuccess: (done, { button, id }) => {
      // WHY: the pressed button is about to go, and the focus with it.
      if (document.activeElement === button) {
        const buttons = [...(list.current?.querySelectorAll("button") ?? [])]
        const at = buttons.indexOf(button)
        const next = id ? (buttons[at + 1] ?? buttons[at - 1]) : undefined
        const target = next ?? list.current
        target?.focus()
      }
      if (done) setEnded([...ended, ...(id ? [id] : others.map((device) => device.id))])
      // WHY: Next keeps this page for the browser's Back, and the copy it holds still lists the ended session.
      router.refresh()
    },
  })

  const signedIn = others.filter((device) => !ended.includes(device.id))

  return (
    <>
      <PageHeader
        title="Devices"
        description={
          <Link
            href="/dashboard/user/settings"
            className="inline-flex items-center gap-1 hover:text-foreground"
          >
            <RiArrowLeftLine className="size-4" />
            Settings
          </Link>
        }
        actions={
          signedIn.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              disabled={logOut.isPending}
              focusableWhenDisabled
              onClick={(event) => logOut.mutate({ button: event.currentTarget })}
            >
              Log out others
            </Button>
          )
        }
      />
      <ItemGroup
        ref={list}
        aria-label="Devices"
        className="max-w-2xl gap-2 outline-none"
        tabIndex={-1}
      >
        <Item role="listitem" variant="outline">
          <ItemContent>
            <ItemTitle>{current}</ItemTitle>
          </ItemContent>
          <ItemActions>
            <Badge variant="secondary">This device</Badge>
          </ItemActions>
        </Item>
        {signedIn.map(({ id, name, lastUsed }) => (
          <Item key={id} role="listitem" variant="outline">
            <ItemContent>
              <ItemTitle>{name}</ItemTitle>
              <ItemDescription id={id}>{lastUsed}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <Button
                variant="outline"
                size="sm"
                aria-describedby={id}
                aria-label={`Log out ${name}`}
                disabled={logOut.isPending}
                focusableWhenDisabled
                onClick={(event) => logOut.mutate({ id, button: event.currentTarget })}
              >
                Log out
              </Button>
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>
    </>
  )
}
