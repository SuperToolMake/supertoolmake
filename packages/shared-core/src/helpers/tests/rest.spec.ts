import { mergeRestConfig } from "../rest"

describe("merging REST request configuration", () => {
  const region = { name: "region", queryId: "regions", value: "{{ data[0].name }}" }
  const workspace = {
    url: "https://example.com/workspace",
    defaultHeaders: { "X-Team": "blue", "X-Region": "west", "X-Client": "web" },
    dynamicVariables: [region, { ...region, name: "zone" }],
  }

  it("keeps local variables and unrelated shared variables without mutating the source", () => {
    const local = { ...region, name: "Region", queryId: "legacy" }
    const datasource = { dynamicVariables: [local] }
    const result = mergeRestConfig({ workspace, datasource, fields: {} })
    expect(result.dynamicVariables).toEqual([{ ...region, name: "zone" }, local])
    expect(result.url).toBeUndefined()
    expect(datasource.dynamicVariables).toEqual([local])
  })

  it("selects headers by name and respects local overrides regardless of casing", () => {
    const result = mergeRestConfig({
      workspace,
      datasource: { defaultHeaders: { "x-team": "green" } },
      fields: {
        headers: { "x-client": "mobile" },
        workspaceHeaders: ["X-Region", "X-Team", "X-Client", "deleted"],
      },
    })
    expect(result.defaultHeaders).toEqual({ "x-team": "green", "X-Region": "west" })
  })

  it("preserves datasource defaults without enabling workspace headers", () => {
    const result = mergeRestConfig({
      workspace,
      datasource: { defaultHeaders: { "X-Local": "yes" } },
      fields: {},
    })
    expect(result.defaultHeaders).toEqual({ "X-Local": "yes" })
  })
})
