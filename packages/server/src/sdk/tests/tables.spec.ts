import type { Table } from "@supertoolmake/types"
import { type DatabaseName, getDatasource } from "../../integrations/tests/utils"
import { basicTable } from "../../tests/utilities/structures"
import TestConfig from "../../tests/utilities/TestConfiguration"
import sdk from "../"

describe("tables", () => {
  const config = new TestConfig()
  let table: Table

  beforeAll(async () => {
    await config.init()
    const ds = process.env.DATASOURCE === "none" ? "postgres" : process.env.DATASOURCE
    const rawDatasource = await getDatasource((ds as DatabaseName) || "postgres")
    const datasource = await config.api.datasource.create(rawDatasource!)
    table = await config.api.table.save(basicTable(datasource))
  })

  describe("getTables", () => {
    it("should be able to retrieve tables", async () => {
      await config.doInContext(config.devWorkspaceId, async () => {
        const tables = await sdk.tables.getTables([table._id!])
        expect(tables.length).toBe(1)
        expect(tables[0]._id).toBe(table._id)
        expect(tables[0].name).toBe(table.name)
      })
    })

    it("shouldn't fail when retrieving tables that don't exist", async () => {
      await config.doInContext(config.devWorkspaceId, async () => {
        const tables = await sdk.tables.getTables(["ta_unknown"])
        expect(tables.length).toBe(0)
      })
    })

    it("should reject IDs from other document namespaces", async () => {
      await config.doInContext(config.devWorkspaceId, async () => {
        await expect(sdk.tables.getTables(["query_unknown"])).rejects.toThrow("Invalid table ID")
      })
    })

    it("should de-duplicate the IDs", async () => {
      await config.doInContext(config.devWorkspaceId, async () => {
        const tables = await sdk.tables.getTables([table._id!, table._id!])
        expect(tables.length).toBe(1)
      })
    })
  })
})
