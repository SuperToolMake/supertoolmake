import { describe, expect, it } from "vitest"
import { getProviderRestoreState, setProviderRestoreState } from "./dataProviderCache"

const restoreState = {
  features: { supportsSearch: false, supportsSort: false, supportsPagination: false },
  definition: null,
  schema: null,
  rows: [],
  info: null,
  pageNumber: 0,
  cursor: null,
  cursors: [],
}

describe("dataProviderCache", () => {
  it("returns nothing for a component with no cached state", () => {
    expect(getProviderRestoreState({ componentId: "missing", fingerprint: "fp" })).toBeUndefined()
  })

  it("returns cached state when the fingerprint matches", () => {
    setProviderRestoreState({
      componentId: "provider-1",
      fingerprint: "fp1",
      restoreState,
    })
    expect(getProviderRestoreState({ componentId: "provider-1", fingerprint: "fp1" })).toBe(
      restoreState
    )
  })

  it("does not return cached state when the fingerprint has changed", () => {
    setProviderRestoreState({
      componentId: "provider-2",
      fingerprint: "fp1",
      restoreState,
    })
    expect(
      getProviderRestoreState({ componentId: "provider-2", fingerprint: "fp2" })
    ).toBeUndefined()
  })
})
