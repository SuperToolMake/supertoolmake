import {
  DefaultBuilderTheme,
  ensureValidTheme,
  getThemeClassNames,
  ThemeClassPrefix,
  ThemeOptions,
} from "@supertoolmake/shared-core"
import { Theme } from "@supertoolmake/types"
import { derived, type Writable } from "svelte/store"
import { DerivedBudiStore, PersistenceType } from "../BudiStore"

// Keep the saved light preference and leave the separate app theme picker unchanged.
export const builderThemeOptions = ThemeOptions.map((option) =>
  option.id === Theme.LIGHT ? { ...option, name: "Larus" } : option
)

interface ThemeState {
  theme: Theme
}

class ThemeStore extends DerivedBudiStore<ThemeState, ThemeState> {
  constructor() {
    const makeDerivedStore = (store: Writable<ThemeState>) => {
      return derived(store, ($store) => ({
        ...$store,
        theme: ensureValidTheme($store.theme, DefaultBuilderTheme),
      }))
    }
    super({ theme: DefaultBuilderTheme }, makeDerivedStore, {
      persistence: {
        key: "bb-theme",
        type: PersistenceType.LOCAL,
      },
    })

    // Update theme class when store changes
    this.subscribe(({ theme }) => {
      const classNames = getThemeClassNames(theme).split(" ")
      ThemeOptions.forEach((option) => {
        const className = `${ThemeClassPrefix}${option.id}`
        document.documentElement.classList.toggle(className, classNames.includes(className))
      })
    })
  }
}

export const themeStore = new ThemeStore()
