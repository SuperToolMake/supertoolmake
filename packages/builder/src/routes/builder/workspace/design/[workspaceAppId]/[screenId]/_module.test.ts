import { fireEvent, render, screen } from "@testing-library/svelte"
import { tick } from "svelte"
import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { componentStore, screenStore } from "@/stores/builder"
import { createAppPackageResponse, getScreenFixture } from "@/stores/builder/tests/fixtures"
import { auth } from "@/stores/portal/auth"
import ComponentSettingsPanel from "./_components/Component/ComponentSettingsPanel.svelte"
import NavigationPanel from "./_components/Navigation/index.svelte"
import ScreenSettingsPanel from "./_components/Screen/index.svelte"
import ScreenLayout from "./_module.svelte"

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }))
const route = writable({ screenId: "screen_a" })

vi.mock("@roxi/routify", async () => {
  const { readable } = await import("svelte/store")
  return {
    goto: readable(navigate),
    get params() {
      return route
    },
  }
})

vi.mock("@/components/common/ConfirmDialog.svelte", () => ({ default: vi.fn() }))
vi.mock("@/components/common/TopBar.svelte", () => ({ default: vi.fn() }))
vi.mock("./_components/LeftPanel.svelte", () => import("./_components/ComponentKeyHandler.svelte"))
vi.mock("./_components/AppPanel.svelte", () => import("./index.svelte"))
vi.mock("./_components/Screen/index.svelte", () => ({ default: vi.fn() }))
vi.mock("./_components/Navigation/index.svelte", () => ({ default: vi.fn() }))
vi.mock("./_components/Component/ComponentSettingsPanel.svelte", () => ({ default: vi.fn() }))

const first = { ...getScreenFixture().json(), _id: "screen_a" }
const second = { ...getScreenFixture().json(), _id: "screen_b" }
const child = getScreenFixture().json().props
first.props._children = [child]

describe("Screen editor selection", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    route.set({ screenId: first._id })
    screenStore.reset()
    componentStore.reset()
    screenStore.syncAppScreens(createAppPackageResponse([first, second]))
  })

  it("selects a component without navigating", async () => {
    render(ScreenLayout)
    componentStore.select(child._id!)
    await tick()

    expect(ComponentSettingsPanel).toHaveBeenCalled()
    expect(get(componentStore).selectedComponentId).toBe(child._id)
    expect(navigate).not.toHaveBeenCalled()
  })

  it("shows navigation settings without navigating", async () => {
    render(ScreenLayout)
    componentStore.select("screen_a-navigation")
    await tick()

    expect(NavigationPanel).toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
  })

  it("preserves a template's preselected component on opening its screen", () => {
    screenStore.select(first._id)
    componentStore.select(child._id!)
    render(ScreenLayout)

    expect(get(componentStore).selectedComponentId).toBe(child._id)
  })

  it("resets the selection when opening another screen", async () => {
    render(ScreenLayout)
    componentStore.select(child._id!)
    route.set({ screenId: second._id })
    await tick()

    expect(get(componentStore).selectedComponentId).toBe("screen_b-screen")
  })

  it("restores each screen's last selection without navigating", async () => {
    render(ScreenLayout)
    componentStore.select(child._id!)
    await tick()
    route.set({ screenId: second._id })
    await tick()
    componentStore.select("screen_b-navigation")
    await tick()
    route.set({ screenId: first._id })
    await tick()

    expect(get(componentStore).selectedComponentId).toBe(child._id)
    expect(navigate).not.toHaveBeenCalled()
  })

  it("restores the selection after a reload without reopening the add panel", async () => {
    const editor = render(ScreenLayout)
    componentStore.select(child._id!)
    await tick()
    await fireEvent.keyDown(document, { key: "Enter", ctrlKey: true })
    editor.unmount()
    screenStore.reset()
    componentStore.reset()
    screenStore.syncAppScreens(createAppPackageResponse([first]))
    render(ScreenLayout)

    expect(get(componentStore).selectedComponentId).toBe(child._id)
    expect(screen.queryByText("Add component")).toBeNull()
    expect(navigate).not.toHaveBeenCalled()
  })

  it("ignores a saved selection that no longer exists", async () => {
    render(ScreenLayout)
    componentStore.select(child._id!)
    await tick()
    route.set({ screenId: second._id })
    await tick()
    const updated = { ...first, props: { ...first.props, _children: [] } }
    screenStore.syncAppScreens(createAppPackageResponse([updated, second]))
    route.set({ screenId: first._id })
    await tick()

    expect(get(componentStore).selectedComponentId).toBe("screen_a-screen")
  })

  it("forgets the selection when the session ends", async () => {
    const editor = render(ScreenLayout)
    componentStore.select(child._id!)
    await tick()
    editor.unmount()
    auth.clearSession()
    screenStore.reset()
    componentStore.reset()
    screenStore.syncAppScreens(createAppPackageResponse([first]))
    render(ScreenLayout)

    expect(get(componentStore).selectedComponentId).toBe("screen_a-screen")
  })

  it("returns to screen settings when the selected component disappears", async () => {
    render(ScreenLayout)
    componentStore.select(child._id!)
    await tick()
    vi.mocked(ScreenSettingsPanel).mockClear()
    const updated = { ...first, props: { ...first.props, _children: [] } }
    screenStore.syncAppScreens(createAppPackageResponse([updated]))
    await tick()

    expect(ScreenSettingsPanel).toHaveBeenCalled()
    expect(get(componentStore).selectedComponentId).toBe("screen_a-screen")
  })

  it("moves through navigation to the first component without changing the URL", async () => {
    render(ScreenLayout)
    await fireEvent.keyDown(document, { key: "ArrowDown" })
    await fireEvent.keyDown(document, { key: "ArrowDown" })

    expect(get(componentStore).selectedComponentId).toBe(child._id)
    expect(navigate).not.toHaveBeenCalled()
  })

  it("opens the add panel with Ctrl+Enter without navigating", async () => {
    render(ScreenLayout)
    await fireEvent.keyDown(document, { key: "Enter", ctrlKey: true })

    expect(screen.getByText("Add component")).toBeTruthy()
    expect(navigate).not.toHaveBeenCalled()
  })

  it("keeps the insertion parent selected when pressing Escape", async () => {
    render(ScreenLayout)
    componentStore.select(child._id!)
    await tick()
    await fireEvent.keyDown(document, { key: "Enter", ctrlKey: true })
    await fireEvent.keyDown(document, { key: "Escape" })

    expect(screen.queryByText("Add component")).toBeNull()
    expect(get(componentStore).selectedComponentId).toBe(child._id)
  })

  it("closes the add panel when a new component is selected", async () => {
    render(ScreenLayout)
    await fireEvent.keyDown(document, { key: "Enter", ctrlKey: true })
    componentStore.select(child._id!)
    await tick()

    expect(screen.queryByText("Add component")).toBeNull()
    expect(get(componentStore).selectedComponentId).toBe(child._id)
  })
})
