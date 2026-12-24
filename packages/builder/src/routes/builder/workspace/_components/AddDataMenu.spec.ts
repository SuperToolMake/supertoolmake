import { SourceName } from "@supertoolmake/types"
import { fireEvent, render, screen } from "@testing-library/svelte"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { datasources } from "@/stores/builder/datasources"
import { integrations } from "@/stores/builder/integrations"
import AddDataMenu from "./AddDataMenu.svelte"

const navigate = vi.hoisted(() => vi.fn())

vi.mock("@roxi/routify", async () => {
  const { readable } = await import("svelte/store")
  return { goto: readable(navigate) }
})
vi.mock("@/api", () => ({ API: {} }))
vi.mock("@/stores/builder", async () => ({
  ...(await import("@/stores/builder/datasources")),
  ...(await import("@/stores/builder/sortedIntegrations")),
}))
vi.mock(
  "../data/_components/CreateExternalDatasourceModal/index.svelte",
  () => import("@/test/mocks/MockModal.svelte")
)
vi.mock(
  "../data/datasource/[datasourceId]/_components/panels/Queries/RestImportQueriesModal.svelte",
  () => import("@/test/mocks/MockModal.svelte")
)

const postgres = { _id: "db", name: "Birds", type: "datasource", source: SourceName.POSTGRES }
const mysql = { _id: "db2", name: "Places", type: "datasource", source: SourceName.MYSQL }
const integration = (friendlyName: string) => ({
  friendlyName,
  query: {},
  docs: "",
  description: "",
})
const choose = async (name: string) =>
  fireEvent.click(await screen.findByRole("menuitem", { name }))

describe("Add data menu", () => {
  beforeEach(() => {
    document.body.classList.add("spectrum", "modal-container")
    navigate.mockReset()
    integrations.set({
      REST: integration("REST"),
      POSTGRES: integration("PostgreSQL"),
      REDIS: integration("Redis"),
      MINIO: integration("MinIO"),
    })
    datasources.set({ rawList: [postgres], selectedDatasourceId: null })
  })

  it("shows only API creation options and dismisses without leaving the editor", async () => {
    render(AddDataMenu, { section: "apis" })
    const button = screen.getByRole("button", { name: "Add API" })
    await fireEvent.click(button)
    const items = await screen.findAllByRole("menuitem")
    expect(items.map((item) => item.textContent?.trim())).toEqual([
      "New REST request",
      "Import requests",
      "MinIO",
      "Redis",
    ])
    await fireEvent.keyDown(items[0], { key: "Escape" })
    expect(document.activeElement).toBe(button)
    expect(navigate).not.toHaveBeenCalled()
  })

  it("opens a new REST request directly", async () => {
    render(AddDataMenu, { section: "apis" })
    await fireEvent.click(screen.getByRole("button", { name: "Add API" }))
    await choose("New REST request")
    expect(navigate).toHaveBeenCalledWith("./query/new")
  })

  it("uses the only SQL database without asking", async () => {
    render(AddDataMenu, { section: "data" })
    await fireEvent.click(screen.getByRole("button", { name: /Add SQL/ }))
    await choose("New query")
    expect(navigate).toHaveBeenCalledWith("./query/new/[datasourceId]", {
      datasourceId: postgres._id,
    })
  })

  it("asks which database to query when multiple are connected", async () => {
    datasources.set({ rawList: [postgres, mysql], selectedDatasourceId: postgres._id })
    render(AddDataMenu, { section: "data" })
    await fireEvent.click(screen.getByRole("button", { name: /Add SQL/ }))
    await choose("New query")
    await choose(mysql.name)
    expect(navigate).toHaveBeenCalledWith("./query/new/[datasourceId]", { datasourceId: mysql._id })
  })
})
