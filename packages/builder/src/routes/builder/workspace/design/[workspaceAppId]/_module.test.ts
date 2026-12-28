import { render } from "@testing-library/svelte"
import { tick } from "svelte"
import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { initialise, screenStore, workspaceAppStore } from "@/stores/builder"
import { createAppPackageResponse, getScreenFixture } from "@/stores/builder/tests/fixtures"
import WorkspaceAppLayout from "./_module.svelte"

const { navigate, fetchApps } = vi.hoisted(() => ({
  navigate: vi.fn(),
  fetchApps: vi.fn(),
}))

const originalRoute = { workspaceAppId: "test-app", screenId: "screen_original" }
const route = writable(originalRoute)

vi.mock("@roxi/routify", async () => {
  const { readable } = await import("svelte/store")
  return {
    goto: readable(navigate),
    get params() {
      return route
    },
  }
})

vi.mock("@/api", () => ({
  API: {
    workspaceApp: { fetch: fetchApps },
    fetchAppRoutes: async () => ({ routes: {} }),
    fetchComponentLibDefinitions: async () => ({}),
    workspace: { fetch: async () => ({ favourites: [] }) },
    deployment: { getPublishStatus: async () => ({ workspaceApps: {}, tables: {} }) },
    getDatasources: async () => [],
    getIntegrations: async () => ({}),
    getQueries: async () => [],
    getTables: async () => [],
    getRoles: async () => [],
  },
}))

const app = { _id: "test-app", name: "Original" }
const screen = { ...getScreenFixture().json(), _id: "screen_original" }

describe("Workspace app navigation", () => {
  beforeEach(async () => {
    navigate.mockClear()
    route.set(originalRoute)
    fetchApps.mockResolvedValue({ workspaceApps: [app] })
    await workspaceAppStore.fetch()
    screenStore.syncAppScreens(createAppPackageResponse([screen]))
    render(WorkspaceAppLayout)
  })

  it("selects the new app and its screen list when navigating between apps", async () => {
    const otherApp = { _id: "another-app", name: "Another" }
    const otherScreen = { ...screen, _id: "screen_other", workspaceAppId: otherApp._id }
    fetchApps.mockResolvedValue({ workspaceApps: [app, otherApp] })
    await workspaceAppStore.fetch()
    screenStore.syncAppScreens(createAppPackageResponse([screen, otherScreen]))

    route.set({ workspaceAppId: otherApp._id, screenId: otherScreen._id })
    await tick()

    expect(get(workspaceAppStore).selectedWorkspaceApp?.screens).toEqual([otherScreen])
    expect(navigate).not.toHaveBeenCalled()
  })

  it("returns to Apps when the update replaces the open app", async () => {
    const importedApp = { _id: "imported", name: "Imported" }
    const importedScreen = { ...screen, _id: "screen_imported", workspaceAppId: importedApp._id }
    fetchApps.mockResolvedValue({ workspaceApps: [importedApp] })

    await initialise(createAppPackageResponse([importedScreen]))

    expect(navigate.mock.calls).toEqual([["../../design", {}, { mode: "replace" }]])
  })

  it("stays on a screen that still exists", async () => {
    await initialise(createAppPackageResponse([screen]))

    expect(navigate).not.toHaveBeenCalled()
  })

  it("opens a remaining screen in the same app when the current screen is replaced", async () => {
    const replacement = { ...screen, _id: "screen_replacement" }
    await initialise(createAppPackageResponse([replacement]))

    expect(navigate).toHaveBeenCalledWith("./[screenId]", { screenId: replacement._id })
  })

  it("opens the screen picker when the app still exists but has no screens", async () => {
    await initialise(createAppPackageResponse([]))

    expect(navigate).toHaveBeenCalledWith("../new")
  })
})
