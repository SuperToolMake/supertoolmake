import { context } from "@supertoolmake/backend-core"
import type { WorkspaceAPI } from "@supertoolmake/types"
import { WORKSPACE_API_CONFIG_ID } from "@supertoolmake/types"
import { getEnvironmentVariables } from "../utils"
import datasources from "./datasources"
import { getResponse, getWithEnvVars } from "./apis"

jest.mock("@supertoolmake/backend-core", () => ({
  context: { getWorkspaceDB: jest.fn() },
}))

jest.mock("../utils", () => ({
  getEnvironmentVariables: jest.fn(),
}))

jest.mock("./datasources", () => ({
  __esModule: true,
  default: { removeSecretSingle: jest.fn(async datasource => datasource) },
}))

describe("workspace API settings", () => {
  const binding = "{{ env.API_TOKEN }}"
  const secret = "private-api-token"
  const document: WorkspaceAPI = {
    _id: WORKSPACE_API_CONFIG_ID,
    type: "workspace_api",
    config: {
      staticVariables: { token: binding },
      defaultHeaders: { Authorization: `Bearer ${binding}` },
    },
  }

  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(context.getWorkspaceDB).mockReturnValue({
      tryGet: jest.fn(async () => document),
    } as unknown as ReturnType<typeof context.getWorkspaceDB>)
    jest
      .mocked(getEnvironmentVariables)
      .mockResolvedValue({ API_TOKEN: secret })
  })

  it("returns unresolved bindings without exposing environment values", async () => {
    const response = await getResponse()

    expect(response.config).toEqual(document.config)
    expect(JSON.stringify(response)).not.toContain(secret)
    expect(getEnvironmentVariables).not.toHaveBeenCalled()
    expect(datasources.removeSecretSingle).toHaveBeenCalled()
  })

  it("still resolves bindings when preparing a query datasource", async () => {
    const result = await getWithEnvVars()

    expect(result.datasource.config).toEqual({
      staticVariables: { token: secret },
      defaultHeaders: { Authorization: `Bearer ${secret}` },
    })
  })
})
