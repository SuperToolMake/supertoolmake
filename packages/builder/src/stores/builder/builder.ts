import { get } from "svelte/store"
import { BudiStore } from "../BudiStore.js"

interface BuilderState {
  created?: boolean
  previousTopNavPath: Record<string, string>
  highlightedSetting: {
    key: string
    type: "info" | string
  } | null
  propertyFocus: string | null
  hoveredComponentId: string | null
  isResizingPanel: boolean
}

export const INITIAL_BUILDER_STATE: BuilderState = {
  previousTopNavPath: {},
  highlightedSetting: null,
  propertyFocus: null,
  hoveredComponentId: null,
  isResizingPanel: false,
}

export class BuilderStore extends BudiStore<BuilderState> {
  constructor() {
    super({ ...INITIAL_BUILDER_STATE })

    this.refresh = this.refresh.bind(this)
    this.reset = this.reset.bind(this)
    this.highlightSetting = this.highlightSetting.bind(this)
    this.propertyFocus = this.propertyFocus.bind(this)
    this.setPreviousTopNavPath = this.setPreviousTopNavPath.bind(this)
    this.setResizingPanel = this.setResizingPanel.bind(this)
  }

  refresh() {
    const currentState = get(this.store)
    this.store.set(currentState)
  }

  reset() {
    this.store.set({ ...INITIAL_BUILDER_STATE })
  }

  highlightSetting(key?: string, type?: string) {
    this.update((state) => ({
      ...state,
      highlightedSetting: key ? { key, type: type || "info" } : null,
    }))
  }

  propertyFocus(key: string | null) {
    this.update((state) => ({
      ...state,
      propertyFocus: key,
    }))
  }

  setPreviousTopNavPath(route: string, url: string) {
    this.update((state) => ({
      ...state,
      previousTopNavPath: {
        ...(state.previousTopNavPath || {}),
        [route]: url,
      },
    }))
  }

  setResizingPanel(isResizing: boolean) {
    this.update((state) => ({
      ...state,
      isResizingPanel: isResizing,
    }))
  }

  appCreated(created: boolean) {
    this.update((state) => ({
      ...state,
      created,
    }))
  }
}

export const builderStore = new BuilderStore()
