import type { Query } from "@supertoolmake/types"
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte"
import { beforeEach, describe, expect, it, vi } from "vitest"
import QueryWorkspace from "./QueryWorkspace.svelte"

const preview = vi.hoisted(() => vi.fn())

vi.mock("@/stores/builder", () => ({ queries: { preview } }))
vi.mock("./AccessLevelSelect.svelte", () => import("../common/tests/MockSelect.svelte"))
vi.mock("./ConnectedQueryScreens.svelte", () => import("../common/tests/MockIcon.svelte"))

const query: Query = {
  datasourceId: "test",
  name: "Sightings",
  fields: { sql: "SELECT species FROM sightings" },
  parameters: [],
  transformer: null,
  queryVerb: "read",
  readable: true,
  schema: { species: "string", old_column: "string" },
}

const renderWorkspace = (rest = false) =>
  render(QueryWorkspace, {
    query: rest ? { ...query, fields: { path: "https://example.com/sightings" } } : query,
    tabs: ["Query", "Bindings"],
    rest,
    save: vi.fn(),
    canSave: false,
    onResult: vi.fn(),
  })

describe("Query workspace", () => {
  beforeEach(() => {
    preview.mockReset()
    localStorage.clear()
  })

  it("only previews returned fields and clears the table on an empty run", async () => {
    preview
      .mockResolvedValueOnce({ rows: [{ species: "Gull" }] })
      .mockResolvedValueOnce({ rows: [] })
    renderWorkspace()
    const run = screen.getByRole("button", { name: /Run query/ })
    await fireEvent.click(run)
    await screen.findByText("Gull")
    expect(screen.queryByText(/old_column/i)).toBeNull()

    await fireEvent.click(run)
    expect(await screen.findByText("No rows returned.")).toBeTruthy()
    expect(screen.queryByText("Gull")).toBeNull()
  })

  it("runs from bindings and flags results after edits", async () => {
    preview.mockResolvedValue({ rows: [{ species: "Gull" }] })
    const { rerender } = renderWorkspace()
    const bindings = screen.getByRole("button", { name: "Bindings" })
    await fireEvent.click(bindings)
    await fireEvent.keyDown(bindings, { key: "Enter", metaKey: true })
    await screen.findByText("Gull")
    await rerender({ query: { ...query, parameters: [{ name: "place", default: "Lough" }] } })
    expect(screen.getByText("Previous run")).toBeTruthy()
    expect(screen.getByText("Gull")).toBeTruthy()
  })

  it("opens the REST response with the status and switches to an inline error on failure", async () => {
    preview
      .mockResolvedValueOnce({ rows: [{ id: 1 }], info: { code: 200 } })
      .mockRejectedValueOnce(new Error("Request error"))
    renderWorkspace(true)
    const send = screen.getByRole("button", { name: /Send/ })
    await fireEvent.keyDown(send, { key: "Enter", ctrlKey: true })
    await screen.findByText("HTTP 200")
    await fireEvent.click(screen.getByRole("button", { name: "Collapse results" }))
    await fireEvent.click(send)
    expect(await screen.findByText("Request error")).toBeTruthy()
    expect(screen.queryByText("HTTP 200")).toBeNull()
  })

  it("remembers the split after resizing with the keyboard", async () => {
    const { unmount } = renderWorkspace()
    const separator = screen.getByRole("separator")
    await fireEvent.keyDown(separator, { key: "ArrowDown" })
    unmount()
    renderWorkspace()
    await waitFor(() =>
      expect(screen.getByRole("separator").getAttribute("aria-valuenow")).toBe("59")
    )
  })
})
