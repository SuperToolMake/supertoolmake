import type { Query } from "@supertoolmake/types"
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte"
import { describe, expect, it, vi } from "vitest"
import QueryViewer from "./QueryViewer.svelte"

const save = vi.hoisted(() => vi.fn())
vi.mock("@/stores/builder", async () => {
  const { readable } = await import("svelte/store")
  return {
    queries: { save },
    queryDatasources: readable({ byId: new Map([["source", { source: "POSTGRES" }]]) }),
    integrations: readable({ POSTGRES: { query: { read: { type: "sql" } } } }),
  }
})
vi.mock("@roxi/routify", async () => {
  const { readable } = await import("svelte/store")
  return { goto: readable(vi.fn()) }
})
vi.mock("@/helpers", () => ({ capitalise: (text: string) => text }))
vi.mock("./AccessLevelSelect.svelte", () => import("../common/tests/MockSelect.svelte"))
vi.mock("./ConnectedQueryScreens.svelte", () => import("../common/tests/MockIcon.svelte"))
vi.mock("./index.svelte", () => import("../common/tests/MockIcon.svelte"))
vi.mock("./QueryViewerBindingBuilder.svelte", () => import("../common/tests/MockIcon.svelte"))
vi.mock("./ExtraQueryConfig.svelte", () => import("../common/tests/MockIcon.svelte"))
vi.mock("./QueryEditor.svelte", () => import("../common/tests/MockIcon.svelte"))
vi.mock(
  "./QueryViewerSidePanel/SchemaPanel.svelte",
  () => import("../common/tests/MockIcon.svelte")
)

describe("SQL query saves", () => {
  it("keeps subsequent edits dirty when the store publishes the saved revision", async () => {
    const query: Query = {
      _id: "query",
      _rev: "1",
      datasourceId: "source",
      name: "Customers",
      queryVerb: "read",
      fields: { sql: "SELECT name FROM customers" },
      schema: {},
      parameters: [],
      transformer: null,
      readable: true,
    }
    const first = { ...query, _rev: "2", name: "First" }
    const pending = Promise.withResolvers<Query>()
    save.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ ...first, _rev: "3" })
    const { rerender } = render(QueryViewer, { props: { query } })
    const field = screen.getByRole("textbox", { name: "Query name" })
    const button = screen.getByRole("button", { name: "Save" })
    await fireEvent.input(field, { target: { value: first.name } })
    await waitFor(() => expect(button.hasAttribute("disabled")).toBe(false))
    await fireEvent.click(button)
    await fireEvent.input(field, { target: { value: "Second" } })
    await rerender({ query: first })
    pending.resolve(first)
    await waitFor(() => expect(button.getAttribute("aria-busy")).toBe("false"))
    await fireEvent.click(button)
    expect(save.mock.calls.map(([, saved]) => [saved.name, saved._rev])).toEqual([
      ["First", "1"],
      ["Second", "2"],
    ])
  })
})
