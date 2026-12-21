import { get } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { BuilderStore, INITIAL_BUILDER_STATE } from "@/stores/builder/builder"

describe("Builder store", () => {
  let builderStore: BuilderStore

  const getStore = () => get(builderStore)

  beforeEach(() => {
    vi.clearAllMocks()
    builderStore = new BuilderStore()
  })

  it("Create base builder store with defaults", () => {
    expect(getStore()).toStrictEqual(INITIAL_BUILDER_STATE)
  })

  it("Reset the app metadata to default values", () => {
    builderStore.update((state) => ({
      ...state,
      propertyFocus: "testing",
    }))

    builderStore.reset()
    expect(getStore()).toStrictEqual(INITIAL_BUILDER_STATE)
  })

  it("Sync a highlighted setting key to state. Default to info type", () => {
    expect(getStore().highlightedSetting).toBeNull()

    builderStore.highlightSetting("testing")

    expect(getStore()).toStrictEqual({
      ...INITIAL_BUILDER_STATE,
      highlightedSetting: {
        key: "testing",
        type: "info",
      },
    })
  })

  it("Sync a highlighted setting key to state. Use provided type", () => {
    expect(getStore().highlightedSetting).toBeNull()

    builderStore.highlightSetting("testing", "error")

    expect(getStore()).toStrictEqual({
      ...INITIAL_BUILDER_STATE,
      highlightedSetting: {
        key: "testing",
        type: "error",
      },
    })
  })

  it("Sync a highlighted setting key to state. Unset when no value is passed", () => {
    expect(getStore().highlightedSetting).toBeNull()

    builderStore.highlightSetting("testing", "error")
    builderStore.highlightSetting()

    expect(getStore()).toStrictEqual({
      ...INITIAL_BUILDER_STATE,
    })
  })

  it("Sync a property focus setting key to state", () => {
    expect(getStore().propertyFocus).toBeNull()

    builderStore.propertyFocus("testing")

    expect(getStore()).toStrictEqual({
      ...INITIAL_BUILDER_STATE,
      propertyFocus: "testing",
    })
  })

  it("Update the previousTopNavPath value when empty", () => {
    expect(getStore().previousTopNavPath).toBeDefined()
    const dataRoute = "/builder/workspace/data"
    const dataURL = "/builder/workspace/data/table/ta_users"

    builderStore.setPreviousTopNavPath(dataRoute, dataURL)

    expect(getStore().previousTopNavPath).toStrictEqual({
      [dataRoute]: dataURL,
    })
  })

  it("Add in new route/path mappings and maintain existing", () => {
    const dataRoute = "/builder/workspace/data"
    const dataURL = "/builder/workspace/data/table/ta_users"

    const designRoute = "/builder/workspace/design"
    const designURL = "/builder/workspace/design/screen_456/screen_456-screen"

    builderStore.setPreviousTopNavPath(dataRoute, dataURL)

    expect(getStore().previousTopNavPath).toStrictEqual({
      [dataRoute]: dataURL,
    })

    builderStore.setPreviousTopNavPath(designRoute, designURL)

    expect(getStore().previousTopNavPath).toStrictEqual({
      [dataRoute]: dataURL,
      [designRoute]: designURL,
    })
  })

  it("Overrite an existing route/path mapping with a new URL", () => {
    expect(getStore().previousTopNavPath).toStrictEqual({})

    const dataRoute = "/builder/workspace/data"
    const dataURL = "/builder/workspace/data/table/ta_users"
    const updatedURL = "/builder/workspace/data/table/ta_employees"

    builderStore.setPreviousTopNavPath(dataRoute, dataURL)

    expect(getStore().previousTopNavPath).toStrictEqual({
      [dataRoute]: dataURL,
    })

    builderStore.setPreviousTopNavPath(dataRoute, updatedURL)

    expect(getStore().previousTopNavPath).toStrictEqual({
      [dataRoute]: updatedURL,
    })
  })
})
