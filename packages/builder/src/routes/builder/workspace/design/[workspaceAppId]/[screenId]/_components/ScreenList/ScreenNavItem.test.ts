import { fireEvent, render, screen } from "@testing-library/svelte"
import type { Readable } from "svelte/store"
import { readable } from "svelte/store"
import { describe, expect, it, vi } from "vitest"
import { getScreenFixture } from "@/stores/builder/tests/fixtures"
import ScreenNavItem from "./ScreenNavItem.svelte"

const navigate = vi.fn()

vi.mock("@roxi/routify", async () => {
  const { getContext } = await import("svelte")
  const goto: Readable<typeof navigate> = {
    subscribe: (run) => getContext<Readable<typeof navigate>>("navigation").subscribe(run),
  }
  return { goto }
})

describe("Screen navigation", () => {
  it("uses the mounted router to open the clicked screen without a component URL", async () => {
    const target = { ...getScreenFixture().route("/orders").json(), _id: "screen_orders" }
    const modalContainer = document.createElement("div")
    modalContainer.className = "modal-container"
    document.body.appendChild(modalContainer)
    try {
      render(ScreenNavItem, {
        props: { screen: target, deletionAllowed: true },
        context: new Map([["navigation", readable(navigate)]]),
      })
      await fireEvent.click(screen.getByText("/orders"))

      expect(navigate).toHaveBeenCalledWith(
        "/builder/workspace/design/[workspaceAppId]/[screenId]",
        {
          workspaceAppId: target.workspaceAppId,
          screenId: target._id,
        }
      )
    } finally {
      modalContainer.remove()
    }
  })
})
