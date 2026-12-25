import { RestAuthType, WORKSPACE_API_CONFIG_ID } from "@supertoolmake/types"
import { installHttpMocking, resetHttpMocking } from "../../../../tests/jestEnv"
import { basicQuery } from "../../../../tests/utilities/structures"
import * as setup from "../utilities"

describe("workspace API requests", () => {
  const config = setup.getConfig()
  const request = {
    ...basicQuery(WORKSPACE_API_CONFIG_ID),
    fields: { path: "https://example.com/regions" },
  }

  beforeAll(async () => {
    await config.init()
  })

  it("rejects stale settings and keeps changes made by another editor", async () => {
    const api = config.api.query
    const current = await api.getWorkspaceAPI()
    const original = await api.saveWorkspaceAPI({
      body: { _rev: current._rev, config: { staticVariables: { region: "west" } } },
    })
    const changes = { staticVariables: { region: "east", version: "v2" } }
    await api.saveWorkspaceAPI({ body: { _rev: original._rev, config: changes } })
    await api.saveWorkspaceAPI({ body: original, expectations: { status: 409 } })
    expect((await api.getWorkspaceAPI()).config).toEqual(changes)
  })

  it("updates only the owning request's variables and rejects conflicting edits", async () => {
    const api = config.api.query
    const first = await api.save(request)
    const second = await api.save({ ...request, name: "Second" })
    const variables = { regionId: "{{ data[0].id }}" }
    await api.updateQueryVariables({
      body: { queryId: first._id!, variables, originalVariables: {} },
    })
    const settings = await api.getWorkspaceAPI()
    await api.saveWorkspaceAPI({
      body: {
        ...settings,
        config: { ...settings.config, staticVariables: { api: "{{ env.API }}" } },
      },
    })
    const body = {
      queryId: second._id!,
      variables: { zone: "{{ data[0].zone }}" },
      originalVariables: {},
    }
    await api.updateQueryVariables({ body })
    await api.updateQueryVariables({
      body: { ...body, variables: {} },
      expectations: { status: 409 },
    })
    await api.updateQueryVariables({
      body: { queryId: first._id!, variables: {}, originalVariables: variables },
    })
    expect((await api.getWorkspaceAPI()).config).toEqual({
      staticVariables: { api: "{{ env.API }}" },
      dynamicVariables: [{ queryId: second._id, name: "zone", value: "{{ data[0].zone }}" }],
    })
  })

  it("keeps credentials masked and removes only the deleted request's variables", async () => {
    const api = config.api.query
    const producer = await api.save({ ...request, name: "Source" })
    const settings = await api.getWorkspaceAPI()
    const token = "test-token"
    const original = await api.saveWorkspaceAPI({
      body: {
        _rev: settings._rev,
        config: {
          authConfigs: [
            { _id: "stores", name: "Stores", type: RestAuthType.BEARER, config: { token } },
          ],
          staticVariables: { region: "{{ env.REGION }}" },
        },
      },
    })
    const response = await api.updateQueryVariables({
      body: {
        queryId: producer._id!,
        variables: { store: "{{ data[0].id }}" },
        originalVariables: {},
      },
    })
    await api.delete(producer)
    expect(JSON.stringify(response)).not.toContain(token)
    expect((await api.getWorkspaceAPI()).config).toEqual({
      ...original.config,
      dynamicVariables: [],
    })
  })

  it("resolves an uncached dynamic variable from another workspace request", async () => {
    const api = config.api.query
    const producer = await api.save({ ...request, name: "Regions" })
    const settings = await api.getWorkspaceAPI()
    await api.saveWorkspaceAPI({
      body: {
        _rev: settings._rev,
        config: {
          dynamicVariables: [
            { queryId: producer._id!, name: "region", value: "{{ data[0].name }}" },
          ],
        },
      },
    })
    const agent = installHttpMocking()
    agent.enableNetConnect(/localhost|127\.0\.0\.1/)
    const example = agent.get("https://example.com")
    const headers = { "content-type": "application/json" }
    example.intercept({ path: "/regions" }).reply(200, [{ name: "west" }], { headers })
    example.intercept({ path: "/stores?region=west" }).reply(200, [{ store: "Oak" }], { headers })
    try {
      const result = await api.preview({
        ...request,
        fields: { path: "https://example.com/stores", queryString: "region={{ region }}" },
      })
      expect(result.rows).toEqual([{ store: "Oak" }])
    } finally {
      await resetHttpMocking()
    }
  })
})
