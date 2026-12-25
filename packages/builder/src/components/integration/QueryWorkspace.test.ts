import type { Query } from "@supertoolmake/types"
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte"
import { beforeEach, describe, expect, it, vi } from "vitest"
import QueryEditor from "./QueryEditor.svelte"
import QueryWorkspace from "./QueryWorkspace.svelte"

const preview = vi.hoisted(() => vi.fn())
const download = vi.hoisted(() => vi.fn())

vi.mock("downloadjs", () => ({ default: download }))
vi.mock("@/stores/builder", () => ({ queries: { preview } }))
vi.mock("@/stores/portal", async () => {
  const { readable } = await import("svelte/store")
  return { themeStore: readable({ theme: "light" }) }
})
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

interface WorkspaceOptions {
  rest?: boolean
  queryId?: string
  transfer?: object
}

const renderWorkspace = ({ rest = false, queryId, transfer = {} }: WorkspaceOptions = {}) =>
  render(QueryWorkspace, {
    context: new Map([["query-preview", transfer]]),
    props: {
      query: {
        ...query,
        _id: queryId,
        fields: rest ? { path: "https://example.com/sightings" } : query.fields,
      },
      tabs: ["Query", "Bindings"],
      rest,
      save: vi.fn(),
      canSave: false,
      onRename: vi.fn(),
      onResult: vi.fn(),
    },
  })

describe("Query workspace", () => {
  beforeEach(() => {
    preview.mockReset()
    localStorage.clear()
  })

  it("only inspects visible rows for preview columns and discovers more on demand", async () => {
    const keys = vi.fn(() => ["habitat"])
    const last = new Proxy({ habitat: "Lagoon" }, { ownKeys: keys })
    preview.mockResolvedValue({ rows: [...Array(50).fill({ species: "Gull" }), last] })
    renderWorkspace()
    await fireEvent.click(screen.getByRole("button", { name: /Run query/ }))
    const load = await screen.findByRole("button", { name: "Load more" })
    expect(keys).not.toHaveBeenCalled()
    await fireEvent.click(load)
    expect(await screen.findByText("Lagoon")).toBeTruthy()
  })

  it("focuses the name of a new REST request and forwards Tab to the URL field", async () => {
    const focusQuery = vi.fn()
    const { rerender } = renderWorkspace({ rest: true })
    await rerender({ focusQuery })
    const name = screen.getByRole("textbox", { name: "Query name" })
    expect(document.activeElement).toBe(name)

    await fireEvent.keyDown(name, { key: "Tab" })

    expect(focusQuery).toHaveBeenCalledTimes(1)
  })

  it.each([
    { _id: undefined, shiftKey: false, calls: 1 },
    { _id: undefined, shiftKey: true, calls: 0 },
    { _id: "query_saved", shiftKey: false, calls: 0 },
  ])("handles Tab from the query name with %o", async ({ _id, shiftKey, calls }) => {
    const focusQuery = vi.fn()
    const { rerender } = renderWorkspace()
    await rerender({ focusQuery, query: { ...query, _id } })
    const name = screen.getByRole("textbox", { name: "Query name" })

    await fireEvent.keyDown(name, { key: "Tab", shiftKey })

    expect(focusQuery).toHaveBeenCalledTimes(calls)
  })

  it("passes the trimmed name to the rename callback on blur", async () => {
    const onRename = vi.fn()
    const { rerender } = renderWorkspace()
    await rerender({ onRename })
    const name = screen.getByRole("textbox", { name: "Query name" })
    await fireEvent.input(name, { target: { value: "  Count gulls " } })
    await fireEvent.blur(name)
    expect(onRename.mock.calls).toEqual([["  Count gulls "], ["Count gulls"]])
  })

  it("keeps the first save's results and view for the saved query only once", async () => {
    const transfer = {}
    preview.mockResolvedValue({ rows: [{ species: "Gull" }] })
    const draft = renderWorkspace({ transfer })
    await fireEvent.click(screen.getByRole("button", { name: /Run query/ }))
    await screen.findByText("Gull")
    await fireEvent.click(screen.getByRole("button", { name: "JSON" }))
    draft.component.preservePreview("query_saved")
    draft.unmount()

    const saved = renderWorkspace({ transfer, queryId: "query_saved" })
    expect(screen.getByText(/"species": "Gull"/)).toBeTruthy()
    expect(screen.queryByText("Previous run")).toBeNull()
    expect(preview).toHaveBeenCalledTimes(1)
    saved.unmount()

    renderWorkspace({ transfer, queryId: "query_saved" })
    expect(screen.getByText("Run your query to see results.")).toBeTruthy()
  })

  it("never shows a draft's results for a different query", async () => {
    const transfer = {}
    preview.mockResolvedValue({ rows: [{ species: "Gull" }] })
    const draft = renderWorkspace({ transfer })
    await fireEvent.click(screen.getByRole("button", { name: /Run query/ }))
    await screen.findByText("Gull")
    draft.component.preservePreview("query_saved")
    draft.unmount()

    renderWorkspace({ transfer, queryId: "query_other" })
    expect(screen.getByText("Run your query to see results.")).toBeTruthy()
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

  it("runs from the SQL editor without inserting a blank line", async () => {
    preview.mockResolvedValue({ rows: [{ species: "Gull" }] })
    const { container } = renderWorkspace()
    const onChange = vi.fn()
    const { component } = render(QueryEditor, {
      target: container.querySelector<HTMLElement>(".editor")!,
      props: { mode: "sql", value: query.fields.sql, onChange },
    })
    component.focus()
    await fireEvent.keyDown(document.activeElement!, { key: "Enter", ctrlKey: true })

    expect(await screen.findByText("Gull")).toBeTruthy()
    expect(onChange).not.toHaveBeenCalled()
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

  it("downloads the full JSON when the first row exceeds the preview limit", async () => {
    const row = { text: "x".repeat(1_000_001) }
    preview.mockResolvedValue({ rows: [row] })
    renderWorkspace({ rest: true })
    await fireEvent.click(screen.getByRole("button", { name: /Send/ }))
    await fireEvent.click(await screen.findByRole("button", { name: /Download JSON/ }))

    expect(download).toHaveBeenCalledWith(
      expect.objectContaining({ type: "application/json", size: JSON.stringify(row).length }),
      "query-results.json"
    )
  })

  it("opens the REST response with the status and switches to an inline error on failure", async () => {
    preview
      .mockResolvedValueOnce({ rows: [{ id: 1 }], info: { code: 200 } })
      .mockRejectedValueOnce(new Error("Request error"))
    renderWorkspace({ rest: true })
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
