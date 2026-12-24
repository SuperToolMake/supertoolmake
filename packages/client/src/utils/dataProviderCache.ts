import type { DataFetchRestoredState } from "@supertoolmake/frontend-core"

interface CachedProviderState {
  fingerprint: string
  restoreState: DataFetchRestoredState
}

// In-memory cache of data provider state, keyed by component ID. This lets us
// restore loaded pages when a screen is remounted after navigating back in
// the browser.
const cache = new Map<string, CachedProviderState>()

interface CacheKey {
  componentId: string
  fingerprint: string
}

export const getProviderRestoreState = ({ componentId, fingerprint }: CacheKey) => {
  const cached = cache.get(componentId)
  if (!cached || cached.fingerprint !== fingerprint) {
    return undefined
  }
  return cached.restoreState
}

export const setProviderRestoreState = ({
  componentId,
  fingerprint,
  restoreState,
}: CacheKey & { restoreState: DataFetchRestoredState }) => {
  cache.set(componentId, { fingerprint, restoreState })
}
