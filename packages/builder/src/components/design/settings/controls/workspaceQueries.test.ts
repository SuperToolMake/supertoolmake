import { Context } from "@supertoolmake/bbui"
import { type Query, WORKSPACE_API_CONFIG_ID } from "@supertoolmake/types"
import { fireEvent, render, screen } from "@testing-library/svelte"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { queries } from "@/stores/builder/queries"
import ExecuteQuery from "./ButtonActionEditor/actions/ExecuteQuery.svelte"
import DataSourceSelect from "./DataSourceSelect/DataSourceSelect.svelte"

vi.mock("@supertoolmake/bbui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@supertoolmake/bbui")>()),
  Drawer: (await import("@/components/common/tests/MockDrawer.svelte")).default,
}))
vi.mock("svelte/transition", () => ({
  fly: () => ({ duration: 0 }),
  fade: () => ({ duration: 0 }),
  slide: () => ({ duration: 0 }),
}))
vi.mock("@/api", () => ({ API: { saveQuery: async (query: Query) => query } }))
vi.mock("@/stores/builder/integrations", async () => {
  const { readable } = await import("svelte/store")
  const definition = { type: "fields", fields: {}, readable: true }
  return { integrations: readable({ REST: { query: { read: definition, create: definition } } }) }
})
vi.mock("@/stores/builder", async () => {
  const { readable } = await import("svelte/store")
  const { datasources, queryDatasources } = await import("@/stores/builder/datasources")
  const { queries } = await import("@/stores/builder/queries")
  const { integrations } = await import("@/stores/builder/integrations")
  return {
    datasources,
    queryDatasources,
    queries,
    integrations,
    componentStore: readable({}),
    selectedScreen: readable({ props: {} }),
    tables: readable({ list: [] }),
  }
})
vi.mock("@/helpers/bindings", () => ({
  extractFields: () => [],
  extractRelationships: () => [],
  extractJSONArrayFields: () => [],
}))
vi.mock("@/helpers/components", () => ({ findAllComponents: () => [] }))
vi.mock("@/helpers/data/format", () => ({ sortAndFormat: { tables: () => [] } }))
vi.mock("@/helpers", () => ({ capitalise: (name: string) => name }))
vi.mock("@/dataBinding", () => ({ runtimeToReadableBinding: () => "" }))
vi.mock(
  "@/components/common/bindings/DrawerBindableInput.svelte",
  () => import("@/components/common/tests/MockDrawerBindableInput.svelte")
)
vi.mock(
  "@/components/common/bindings/ClientBindingPanel.svelte",
  () => import("@/components/common/tests/MockClientBindingPanel.svelte")
)
vi.mock(
  "@/components/integration/QueryEditor.svelte",
  () => import("@/components/common/tests/MockIcon.svelte")
)

const query: Query = {
  _id: "request",
  datasourceId: WORKSPACE_API_CONFIG_ID,
  name: "List stores",
  fields: { path: "https://example.com/stores" },
  parameters: [{ name: "region", default: "west" }],
  transformer: null,
  queryVerb: "read",
  readable: true,
  schema: {},
}
const context = new Map([[Context.PopoverRoot, "body"]])

describe("workspace REST queries in apps", () => {
  beforeEach(() => {
    queries.set({ list: [query], selectedQueryId: null })
  })

  it("selects the workspace and a request in an Execute Query action", async () => {
    render(ExecuteQuery, { context, props: { parameters: {} } })
    await fireEvent.click(screen.getByText("Choose an option"))
    await fireEvent.click(await screen.findByRole("option", { name: /APIs/ }))
    await fireEvent.click(screen.getByText("Choose an option"))
    await fireEvent.click(await screen.findByRole("option", { name: /List stores/ }))
    expect(await screen.findByDisplayValue("region")).toBeTruthy()
  })

  it("renders query bindings without a parent datasource", async () => {
    const target = document.createElement("div")
    target.className = "modal-container"
    render(DataSourceSelect, {
      context,
      target: document.body.appendChild(target),
      props: { value: { ...query, label: query.name, type: "query" } },
    })
    expect(await screen.findByDisplayValue("region")).toBeTruthy()
  })

  it("uses the REST integration's readability when saving a POST", async () => {
    const saved = await queries.save(WORKSPACE_API_CONFIG_ID, {
      ...query,
      queryVerb: "create",
      readable: false,
    })
    expect(saved.readable).toBe(true)
  })
})
