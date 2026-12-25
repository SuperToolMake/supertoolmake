import { Context } from "@supertoolmake/bbui"
import { fireEvent, render, screen } from "@testing-library/svelte"
import { describe, expect, it, vi } from "vitest"
import ScreensPopover from "./ScreensPopover.svelte"

vi.mock("svelte/transition", () => ({ fly: () => ({ duration: 0 }) }))

vi.mock("@/stores/builder", async () => {
  const { readable } = await import("svelte/store")
  return {
    workspaceAppStore: readable({
      workspaceApps: [
        { _id: "app_one", name: "Observations" },
        { _id: "app_two", name: "Reports" },
      ],
      selectedWorkspaceAppId: "app_one",
    }),
  }
})

describe("Screens popover", () => {
  it("links each screen to its own app when two apps share a route", async () => {
    render(ScreensPopover, {
      context: new Map([[Context.PopoverRoot, "body"]]),
      props: {
        screens: [
          { workspaceAppId: "app_one", _id: "screen_a", url: "/label-charts" },
          { workspaceAppId: "app_two", _id: "screen_b", url: "/label-charts" },
        ],
      },
    })

    await fireEvent.click(screen.getByRole("button", { name: /Screens/ }))
    const links = await screen.findAllByRole("link", { name: /label-charts/ })
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/builder/workspace/design/app_one/screen_a",
      "/builder/workspace/design/app_two/screen_b",
    ])
  })
})
