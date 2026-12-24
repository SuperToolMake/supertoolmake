import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  consumePendingScrollRestore,
  handleHistoryBack,
  handleHistoryPush,
  handleRouteHashChange,
  isBackNavigation,
  recordScreenScroll,
  restoreScreenScroll,
} from "./navigationRestore"

type Listener = (...args: unknown[]) => void

let listeners: Record<string, Listener[]>
let rafQueue: FrameRequestCallback[]

const fireEvent = (event: string) => {
  listeners[event]?.forEach((listener) => listener())
}

const flushRaf = () => {
  const queue = rafQueue
  rafQueue = []
  queue.forEach((callback) => callback(0))
}

const createClampedElement = () => {
  const state = { position: 0, maxHeight: 0 }
  return {
    element: {
      set scrollTop(value: number) {
        state.position = Math.min(value, state.maxHeight)
      },
      get scrollTop() {
        return state.position
      },
    },
    state,
  }
}

beforeEach(() => {
  listeners = {}
  rafQueue = []
  handleHistoryPush()
  vi.stubGlobal("window", {
    location: { hash: "#/" },
    addEventListener: (event: string, listener: Listener) => {
      listeners[event] = [...(listeners[event] || []), listener]
    },
    removeEventListener: (event: string, listener: Listener) => {
      listeners[event] = (listeners[event] || []).filter((item) => item !== listener)
    },
  })
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    rafQueue.push(callback)
    return rafQueue.length
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("back navigation", () => {
  it("tracks whether navigation came from browser history", () => {
    expect(isBackNavigation()).toBe(false)
    handleHistoryBack()
    expect(isBackNavigation()).toBe(true)
    handleHistoryPush()
    expect(isBackNavigation()).toBe(false)
  })

  it("clears pending restores on push navigation", () => {
    window.location.hash = "#/screen-a"
    handleHistoryBack()
    handleHistoryPush()
    expect(isBackNavigation()).toBe(false)
    expect(consumePendingScrollRestore()).toBeNull()
  })

  it("keeps back navigation for the hash change that follows a popstate", () => {
    handleHistoryBack()
    handleRouteHashChange()
    expect(isBackNavigation()).toBe(true)
  })

  it("treats hash changes without a preceding popstate as new navigation", () => {
    window.location.hash = "#/screen-a"
    recordScreenScroll(100)
    handleHistoryBack()
    // The hash change belonging to the popstate
    handleRouteHashChange()
    expect(isBackNavigation()).toBe(true)
    // A subsequent push navigation
    handleRouteHashChange()
    expect(isBackNavigation()).toBe(false)
    expect(consumePendingScrollRestore()).toBeNull()
  })
})

describe("scroll positions", () => {
  it("restores the recorded position when navigating back", () => {
    window.location.hash = "#/screen-b"
    recordScreenScroll(500)
    handleHistoryBack()
    expect(consumePendingScrollRestore()).toBe(500)
    // The position is only ever applied once
    expect(consumePendingScrollRestore()).toBeNull()
  })

  it("restores to the top when no position was recorded", () => {
    window.location.hash = "#/screen-c"
    handleHistoryBack()
    expect(consumePendingScrollRestore()).toBe(0)
  })

  it("does not overwrite the position while a restore is pending", () => {
    window.location.hash = "#/screen-d"
    recordScreenScroll(300)
    handleHistoryBack()
    recordScreenScroll(0)
    expect(consumePendingScrollRestore()).toBe(300)
  })

  it("ignores a pending restore for a different screen", () => {
    window.location.hash = "#/screen-e"
    recordScreenScroll(300)
    handleHistoryBack()
    window.location.hash = "#/screen-f"
    expect(consumePendingScrollRestore()).toBeNull()
  })
})

describe("restoreScreenScroll", () => {
  it("scrolls the element to the target position", () => {
    const element = { scrollTop: 0 }
    restoreScreenScroll(element, 250)
    flushRaf()
    expect(element.scrollTop).toBe(250)
  })

  it("keeps retrying until the content reaches the target position", () => {
    const { element, state } = createClampedElement()
    restoreScreenScroll(element, 250)
    flushRaf()
    expect(state.position).toBe(0)
    state.maxHeight = 300
    flushRaf()
    expect(state.position).toBe(250)
  })

  it("stops restoring when the user interacts with the page", () => {
    const { element, state } = createClampedElement()
    restoreScreenScroll(element, 250)
    flushRaf()
    state.maxHeight = 300
    fireEvent("wheel")
    flushRaf()
    expect(state.position).toBe(0)
  })
})
