"use client"

import { useFetchSearch } from "fumadocs-core/search/client"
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
import { useI18n } from "fumadocs-ui/contexts/i18n"
import { useEffect, useRef, useState } from "react"

// WHY: a fumadocs search hook drops an answer once another key is typed, so it is asked one query at a time: the next goes 100 ms after the last at the soonest, and after 2 s without an answer
export const useOneAtATime = (search: UseSearchReturn): UseSearchReturn => {
  const [text, setText] = useState("")
  const sentAt = useRef(0)
  const { isLoading, onSearchChange, search: asked } = search
  useEffect(() => {
    if (text === asked) return
    const wait = text ? sentAt.current + (isLoading ? 2000 : 100) - Date.now() : 0
    const timer = setTimeout(
      () => {
        sentAt.current = Date.now()
        onSearchChange(text)
      },
      Math.max(0, wait),
    )
    return () => clearTimeout(timer)
  }, [asked, isLoading, onSearchChange, text])
  return {
    ...search,
    data: text ? search.data : undefined,
    isLoading: isLoading || text !== asked,
    onSearchChange: setText,
    search: text,
  }
}

const Dialog = ({ api, ...props }: DefaultSearchDialogProps) => {
  const { locale } = useI18n()
  const search = useOneAtATime(useFetchSearch({ api, delayMs: 0, locale }))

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
