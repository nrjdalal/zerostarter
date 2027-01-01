"use client"

import { useEffect } from "react"

let tabs: BroadcastChannel | undefined

export const tellOpenTabs = (id: string | null) => tabs?.postMessage(id)

// WHY: tells the other tabs who is signed in.
export const SignedInPerson = ({ id }: { id: string }) => {
  useEffect(() => {
    if (!tabs) {
      tabs = new BroadcastChannel("signed-in-person")
      tabs.onmessage = ({ data }) => {
        if (data === id) return
        document.documentElement.classList.add("bg-background")
        document.body.hidden = true
        window.location.reload()
      }
    }
    tellOpenTabs(id)
  }, [id])
  return null
}
