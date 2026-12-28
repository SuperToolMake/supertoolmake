import { fireEvent, render, waitFor } from "@testing-library/svelte"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { screenStore, workspaceAppStore } from "@/stores/builder"
import { createAppPackageResponse, getScreenFixture } from "@/stores/builder/tests/fixtures"
import AppPanel from "./AppPanel.svelte"

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }))

vi.mock("@roxi/routify", async () => {
  const { readable } = await import("svelte/store")
  return {
    goto: readable(navigate),
    params: readable({ workspaceAppId: "test-app", screenId: "screen_a" }),
  }
})

vi.mock("@/api", () => ({
  API: {
    workspaceApp: {
      fetch: async () => ({ workspaceApps: [{ _id: "test-app", name: "Test", url: "/test" }] }),
    },
  },
}))
vi.mock("./AppPreview.svelte", () => ({ default: vi.fn() }))
vi.mock("./ScreenErrorsButton.svelte", () => ({ default: vi.fn() }))
vi.mock("./Theme/ThemeSettings.svelte", () => ({ default: vi.fn() }))

describe("Screen history navigation", () => {
  beforeEach(async () => {
    navigate.mockClear()
    await workspaceAppStore.fetch()
    workspaceAppStore.select("test-app")
    const screens = ["screen_a", "screen_b"].map((_id) => ({ ...getScreenFixture().json(), _id }))
    screenStore.syncAppScreens(createAppPackageResponse(screens))
    screenStore.select("screen_a")
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each(["undo", "redo"] as const)("opens the screen selected by %s", async (action) => {
    vi.spyOn(screenStore.history, action).mockImplementation(async () => {
      screenStore.select("screen_b")
    })
    render(AppPanel)

    await fireEvent.keyDown(document, { key: "z", ctrlKey: true, shiftKey: action === "redo" })

    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith(
        "/builder/workspace/design/[workspaceAppId]/[screenId]",
        {
          workspaceAppId: "test-app",
          screenId: "screen_b",
        }
      )
    })
  })
})
