import { SourceName, WORKSPACE_API_CONFIG_ID } from "@supertoolmake/types"
import { render } from "@testing-library/svelte"
import { beforeEach, describe, expect, it, vi } from "vitest"
import ApiIndex from "@/routes/builder/workspace/apis/index.svelte"
import { datasources } from "../datasources"
import { queries } from "../queries"

const navigate = vi.hoisted(() => vi.fn())

vi.mock("@roxi/routify", async () => {
  const { readable } = await import("svelte/store")
  return { goto: readable(navigate) }
})
vi.mock("@/api", () => ({ API: {} }))

const rest = { _id: "rest", type: "datasource", source: SourceName.REST }
const postgres = { _id: "db", type: "datasource", source: SourceName.POSTGRES }
const minio = { _id: "files", type: "datasource", source: SourceName.MINIO, name: "MinIO" }
const redis = { _id: "cache", type: "datasource", source: SourceName.REDIS, name: "Redis" }

describe("API landing page", () => {
  beforeEach(() => {
    navigate.mockReset()
    datasources.set({ rawList: [rest, postgres, redis, minio], selectedDatasourceId: null })
    queries.set({ list: [], selectedQueryId: null })
  })

  it.each([
    WORKSPACE_API_CONFIG_ID,
    rest._id,
  ])("opens the first REST query for %s", (datasourceId) => {
    const query = {
      name: "Sightings",
      fields: {},
      parameters: [],
      transformer: null,
      queryVerb: "read" as const,
      readable: true,
      schema: {},
      datasourceId,
    }
    queries.set({
      list: [
        { ...query, _id: "sql", datasourceId: postgres._id },
        { ...query, _id: "first" },
        { ...query, _id: "second" },
      ],
      selectedQueryId: "second",
    })
    render(ApiIndex)
    expect(navigate).toHaveBeenCalledWith(
      "/builder/workspace/apis/query/[queryId]",
      { queryId: "first" },
      { mode: "replace" }
    )
  })

  it("skips empty REST sources and selects the first connector in sidebar order", () => {
    render(ApiIndex)
    expect(navigate).toHaveBeenCalledWith(
      "/builder/workspace/apis/datasource/[datasourceId]",
      { datasourceId: minio._id },
      { mode: "replace" }
    )
  })

  it("opens Add new API when only SQL and an empty REST source exist", () => {
    datasources.set({ rawList: [rest, postgres], selectedDatasourceId: rest._id })
    render(ApiIndex)
    expect(navigate).toHaveBeenCalledWith("/builder/workspace/apis/new", {}, { mode: "replace" })
  })
})
