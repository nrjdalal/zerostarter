"use client"

import { useEffect } from "react"

let person: string | null
let tabs: BroadcastChannel | undefined

export const tellOpenTabs = (id: string | null) => tabs?.postMessage(id)

// WHY: a load that is stopped leaves the page hidden, so the page loads again when it is shown or moved
export const hidePage = () => {
  // WHY: the theme's background is the body's, so the empty page takes it over
  document.documentElement.classList.add("bg-background")
  document.body.hidden = true
  for (const shown of ["pageshow", "popstate"])
    window.addEventListener(shown, () => window.location.reload())
}

const follow = (id: string | null) => {
  if (id === person) return
  person = id
  hidePage()
  window.location.reload()
}

export const SignedInPerson = ({ id }: { id: string }) => {
  useEffect(() => {
    if (!tabs) {
      person = id
      tabs = new BroadcastChannel("signed-in-person")
      tabs.onmessage = ({ data }) => follow(data)
    }
    tellOpenTabs(id)
    follow(id)
  }, [id])
  return null
}
