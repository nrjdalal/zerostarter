import { describe, expect, test } from "bun:test"
import { createRequire } from "node:module"
import { join } from "node:path"

import type {
  LinkValues,
  Stored,
} from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/params"
import {
  parsers,
  readStored,
  resolveValues,
  serialize,
  valueKeys,
} from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/params"

const items = new Map<string, string>()
class Storage {
  getItem = (key: string) => items.get(key) ?? null
  removeItem = (key: string) => void items.delete(key)
  setItem = (key: string, value: string) => void items.set(key, value)
}
const localStorage = new Storage()
type StorageEventLike = { key: string; newValue: string | null; storageArea: Storage }
const listeners = new Set<(event: StorageEventLike) => void>()
Object.assign(globalThis, {
  window: {
    addEventListener: (_type: string, listener: (event: StorageEventLike) => void) =>
      void listeners.add(listener),
    localStorage,
    removeEventListener: (_type: string, listener: (event: StorageEventLike) => void) =>
      void listeners.delete(listener),
    Storage,
  },
})

const { storedAtom } =
  await import("../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/store")

type Store = {
  get: (atom: typeof storedAtom) => Stored
  set: (atom: typeof storedAtom, value: unknown) => void
  sub: (atom: typeof storedAtom, listener: () => void) => () => void
}
const web = createRequire(join(import.meta.dir, "../../../../../../../../web/next/package.json"))
const { createStore } = web("jotai") as { createStore: () => Store }
const { RESET } = web("jotai/utils") as { RESET: symbol }

const linkFrom = (query: string) => {
  const search = new URLSearchParams(query)
  return Object.fromEntries(
    valueKeys.map((key) => {
      const raw = search.get(key)
      return [key, raw === null ? null : parsers[key].parse(raw)]
    }),
  ) as LinkValues
}

const visit = () => {
  const store = createStore()
  store.sub(storedAtom, () => {})
  return store
}

const price = (stored: Stored, query: string) =>
  resolveValues(linkFrom(query), readStored(stored)).amount

describe("the stored values", () => {
  test("a first visit stores nothing and prices at ₹1,000", () => {
    items.clear()
    const store = visit()
    expect(store.get(storedAtom)).toEqual({})
    expect(price(store.get(storedAtom), "type=stay")).toBe(1000)
  })

  test("the last price entered survives a type switch and a reload", () => {
    items.clear()
    visit().set(storedAtom, (current: Stored) => ({ ...current, ...serialize({ amount: 2500 }) }))
    const reloaded = visit()
    expect(price(reloaded.get(storedAtom), "type=stay")).toBe(2500)
    expect(price(reloaded.get(storedAtom), "type=cinema")).toBe(2500)
  })

  test("opening a link shows its value and leaves the stored one as it was", () => {
    items.clear()
    visit().set(storedAtom, serialize({ amount: 2500 }))
    const store = visit()
    expect(price(store.get(storedAtom), "type=stay&amount=7000")).toBe(7000)
    expect(visit().get(storedAtom)).toEqual({ amount: "2500" })
  })

  test("a price entered in another tab reaches this one", () => {
    items.clear()
    const store = visit()
    const newValue = JSON.stringify(serialize({ amount: 4200 }))
    items.set("payment-calculator", newValue)
    for (const listener of listeners)
      listener({ key: "payment-calculator", newValue, storageArea: localStorage })
    expect(price(store.get(storedAtom), "type=stay")).toBe(4200)
  })

  test("reset clears the stored values, so the defaults come back", () => {
    items.clear()
    const store = visit()
    store.set(storedAtom, serialize({ amount: 2500, cut: 15 }))
    store.set(storedAtom, RESET)
    expect(items.size).toBe(0)
    expect(price(visit().get(storedAtom), "type=stay")).toBe(1000)
  })
})
