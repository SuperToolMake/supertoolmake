// Tracks browser back/forward navigation so that screens can restore their
// previous data and scroll position when the user navigates back.

const MAX_RESTORE_ATTEMPTS = 60

// Scroll positions of the current history entries, keyed by URL hash
const scrollPositions = new Map<string, number>()

let backNavigation = false
let popstatePending = false
let pendingScrollRestore: { key: string; top: number } | null = null
let restoreToken = 0
let cancelActiveRestore: (() => void) | null = null

const getScrollKey = () => window.location.hash

// Called when the browser navigates back or forward through history
export const handleHistoryBack = () => {
  popstatePending = true
  backNavigation = true
  const key = getScrollKey()
  pendingScrollRestore = {
    key,
    top: scrollPositions.get(key) ?? 0,
  }
}

// Called when the app navigates to a new screen
export const handleHistoryPush = () => {
  popstatePending = false
  backNavigation = false
  pendingScrollRestore = null
}

// Called whenever the URL hash changes. The hash change that follows a
// popstate belongs to the same back/forward navigation, anything else is a
// new navigation
export const handleRouteHashChange = () => {
  if (popstatePending) {
    popstatePending = false
    return
  }
  backNavigation = false
  pendingScrollRestore = null
}

// Whether the current screen was reached via the browser's back/forward
// controls
export const isBackNavigation = () => backNavigation

// Records the scroll position of the current screen
export const recordScreenScroll = (top: number) => {
  if (pendingScrollRestore) {
    // Don't overwrite the position we're about to restore
    return
  }
  scrollPositions.set(getScrollKey(), top)
}

// Returns the scroll position to restore for the current screen, clearing it
// so that it is only ever applied once
export const consumePendingScrollRestore = () => {
  if (!pendingScrollRestore || pendingScrollRestore.key !== getScrollKey()) {
    return null
  }
  const { top } = pendingScrollRestore
  pendingScrollRestore = null
  return top
}

// Scrolls the element to the given position, retrying for a short while in
// case the content takes time to reach its full height
export const restoreScreenScroll = (element: Pick<HTMLElement, "scrollTop">, target: number) => {
  cancelActiveRestore?.()

  const token = ++restoreToken
  let attempts = 0

  const stop = () => {
    window.removeEventListener("wheel", cancel)
    window.removeEventListener("touchstart", cancel)
    window.removeEventListener("keydown", cancel)
    window.removeEventListener("mousedown", cancel)
    if (cancelActiveRestore === stop) {
      cancelActiveRestore = null
    }
  }

  // Give up if the user starts interacting with the page
  const cancel = () => {
    restoreToken++
    stop()
  }

  const attempt = () => {
    if (token !== restoreToken) {
      stop()
      return
    }
    element.scrollTop = target
    attempts++
    if (element.scrollTop >= target || attempts >= MAX_RESTORE_ATTEMPTS) {
      stop()
      return
    }
    requestAnimationFrame(attempt)
  }

  cancelActiveRestore = stop
  window.addEventListener("wheel", cancel, { passive: true })
  window.addEventListener("touchstart", cancel, { passive: true })
  window.addEventListener("keydown", cancel)
  window.addEventListener("mousedown", cancel)
  requestAnimationFrame(attempt)
}
