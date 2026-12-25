import { fireEvent, render, screen, within } from "@testing-library/svelte"
import { beforeEach, describe, expect, it, vi } from "vitest"
import APIs from "./apis.svelte"

const { hideSettings, save } = vi.hoisted(() => ({
  hideSettings: vi.fn(),
  save: vi.fn(),
}))

vi.mock("@/stores/bb", () => ({ bb: { hideSettings } }))
vi.mock("@/stores/builder", async () => {
  return {
    workspaceApis: {
      fetch: vi.fn(async () => ({
        _rev: "1",
        config: {
          staticVariables: { region: "west" },
          defaultHeaders: { "X-Region": "west-region" },
          authConfigs: [
            { _id: "accounts", name: "Accounts", type: "bearer", config: { token: "test" } },
          ],
        },
      })),
      save,
    },
  }
})
vi.mock(
  "@/components/common/bindings/DrawerBindableInput.svelte",
  () => import("@/components/common/tests/MockDrawerBindableInput.svelte")
)
vi.mock("@/components/common/bindings", async () => ({
  BindableCombobox: (await import("@/components/common/bindings/BindableCombobox.svelte")).default,
}))
vi.mock("@/dataBinding", () => ({
  getAuthBindings: () => [],
  readableToRuntimeBinding: (_bindings: unknown, value: string) => value,
  runtimeToReadableBinding: (_bindings: unknown, value: string) => value,
}))
vi.mock("svelte/transition", () => ({
  fly: () => ({ duration: 0 }),
  fade: () => ({ duration: 0 }),
}))

const saveChanges = async () => {
  const value = await screen.findByDisplayValue("west")
  await fireEvent.input(value, { target: { value: "east" } })
  await fireEvent.blur(value)
  await fireEvent.click(screen.getByRole("button", { name: "Save" }))
}

const enterBearerToken = async () => {
  await fireEvent.click(await screen.findByRole("button", { name: /Add authentication/ }))
  const modal = within(await screen.findByRole("dialog"))
  await fireEvent.input(modal.getByRole("textbox"), { target: { value: "Test" } })
  await fireEvent.click(modal.getByText("Choose an option"))
  await fireEvent.click(await screen.findByRole("option", { name: /Bearer Token/ }))
  const token = modal.getByPlaceholderText("Token")
  token.focus()
  await fireEvent.input(token, { target: { value: "123" } })
  return { token, add: modal.getByRole("button", { name: "Add" }) }
}

describe("API settings", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    const target = document.createElement("div")
    target.className = "modal-container"
    render(APIs, { target: document.body.appendChild(target) })
  })

  it("enables Add as soon as a bearer token is entered without blurring", async () => {
    const { token, add } = await enterBearerToken()
    expect(document.activeElement).toBe(token)
    await fireEvent.click(add)
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(save.mock.calls[0][0].config.authConfigs).toContainEqual(
      expect.objectContaining({ name: "Test", type: "bearer", config: { token: "123" } })
    )
  })

  it("disables Add immediately when the token is cleared", async () => {
    const { token, add } = await enterBearerToken()
    await fireEvent.input(token, { target: { value: "" } })
    expect(document.activeElement).toBe(token)
    expect(add.classList.contains("is-disabled")).toBe(true)
  })

  it("saves an empty list after removing the last authentication option", async () => {
    await fireEvent.click(await screen.findByText("Accounts"))
    await fireEvent.click(await screen.findByRole("button", { name: "Remove" }))
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(save).toHaveBeenCalledWith({
      _rev: "1",
      config: {
        authConfigs: [],
        defaultHeaders: { "X-Region": "west-region" },
        staticVariables: { region: "west" },
      },
    })
  })

  it("closes the settings modal after saving", async () => {
    await saveChanges()
    expect(hideSettings).toHaveBeenCalledOnce()
  })

  it("keeps the modal open when saving fails", async () => {
    save.mockRejectedValueOnce(new Error("Save failed"))
    await saveChanges()
    expect(save).toHaveBeenCalledOnce()
    expect(hideSettings).not.toHaveBeenCalled()
  })

  it("saves workspace header edits without changing static variables", async () => {
    const value = await screen.findByDisplayValue("west-region")
    await fireEvent.input(value, { target: { value: "east-region" } })
    await fireEvent.blur(value)
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(save.mock.calls[0][0].config).toMatchObject({
      defaultHeaders: { "X-Region": "east-region" },
      staticVariables: { region: "west" },
    })
  })
})
