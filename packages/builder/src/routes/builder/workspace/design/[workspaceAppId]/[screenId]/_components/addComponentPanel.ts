import { createContext } from "svelte"
import type { Writable } from "svelte/store"

export const [getAddComponentPanel, setAddComponentPanel] = createContext<Writable<boolean>>()
