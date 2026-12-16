import { atomWithStorage } from "jotai/utils"

import type { Stored } from "./params"

// WHY: getOnInit stays off, so the server and the first render read nothing stored and hydrate alike; the stored values arrive on mount, and another tab's write arrives by the storage event.
export const storedAtom = atomWithStorage<Stored>("payment-calculator", {})
