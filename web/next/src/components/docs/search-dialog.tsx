"use client"

import type { SortedResult } from "fumadocs-core/search"
import { experimental_useSearch as useSearch } from "fumadocs-core/search/client"
import type { UseSearchReturn } from "fumadocs-core/search/client"
import {
  SearchDialog,
  SearchDialogClose,
  SearchDialogContent,
  SearchDialogHeader,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogList,
  SearchDialogOverlay,
} from "fumadocs-ui/components/dialog/search"
import type { DefaultSearchDialogProps } from "fumadocs-ui/components/dialog/search-default"
import { useCallback, useRef, useState } from "react"

const cache = new Map<string, SortedResult[]>()

const ask = async (url: string) => {
  const known = cache.get(url)
  if (known) return known
  const response = await fetch(url)
  if (!response.ok) throw new Error(await response.text())
  const results: SortedResult[] = await response.json()
  cache.set(url, results)
  return results
}

// WHY: a fumadocs search hook drops an answer once another key is typed, so it gets a text only when the answer to it is here; the requests leave 100 ms apart, the time that hook waits after a key
export const useSearchAsYouType = (api: string): UseSearchReturn => {
  const [text, setText] = useState("")
  const [answer, setAnswer] = useState(() => new Promise<SortedResult[]>(() => {}))
  const turns = useRef({ asked: 0, shown: 0, timer: 0, askedAt: 0 })
  const run = useCallback(() => answer, [answer])
  const answered = useSearch(run, { delayMs: 0 })
  const onSearchChange = (next: string) => {
    const state = turns.current
    window.clearTimeout(state.timer)
    setText(next)
    state.asked += 1
    const turn = state.asked
    if (!next) {
      state.shown = turn
      answered.onSearchChange("")
      return
    }
    state.timer = window.setTimeout(
      () => {
        const asked = ask(`${api}?query=${encodeURIComponent(next)}`)
        // WHY: the hook loads its parser on its first run, so it waits beside the first request, not after it
        if (!state.askedAt) answered.onSearchChange(next)
        state.askedAt = performance.now()
        const show = () => {
          if (turn <= state.shown) return
          state.shown = turn
          setAnswer(asked)
          answered.onSearchChange(next)
        }
        asked.then(show, () => turn === state.asked && show())
      },
      Math.max(0, state.askedAt + 100 - performance.now()),
    )
  }
  return {
    ...answered,
    isLoading: answered.isLoading || answered.search !== text,
    onSearchChange,
    search: text,
  }
}

const Dialog = ({ api = "/api/search", ...props }: DefaultSearchDialogProps) => {
  const search = useSearchAsYouType(api)

  return (
    <SearchDialog {...search} {...props}>
      <SearchDialogOverlay />
      <SearchDialogContent>
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput />
          <SearchDialogClose />
        </SearchDialogHeader>
        <SearchDialogList />
      </SearchDialogContent>
    </SearchDialog>
  )
}

export default Dialog
