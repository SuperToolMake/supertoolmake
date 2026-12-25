import { Context, notifications } from "@supertoolmake/bbui"
import {
  type Datasource,
  type PreviewQueryResponse,
  type Query,
  RestAuthType,
  WORKSPACE_API_CONFIG_ID,
  type WorkspaceAPIResponse,
} from "@supertoolmake/types"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/svelte"
import { get } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { datasources } from "@/stores/builder/datasources"
import { queries } from "@/stores/builder/queries"
import { workspaceApis } from "@/stores/builder/workspaceApis"
import RestQueryViewer from "./RestQueryViewer.svelte"

const {
  saveQuery,
  getWorkspaceAPI,
  saveWorkspaceAPI,
  updateQueryVariables,
  updateDatasource,
  settings,
  goto,
} = vi.hoisted(() => ({
  getWorkspaceAPI: vi.fn(
    async (): Promise<WorkspaceAPIResponse> => ({
      config: {
        authConfigs: [
          {
            _id: "accounts",
            name: "Accounts",
            type: RestAuthType.BASIC,
            config: { username: "demo", password: "test" },
          },
        ],
      },
    })
  ),
  saveWorkspaceAPI: vi.fn(async (request: { config: object }) => request),
  updateQueryVariables: vi.fn(async () => ({ config: {} })),
  updateDatasource: vi.fn(async (datasource: Datasource) => ({ datasource })),
  saveQuery: vi.fn(async (query: Query) => ({ ...query, _id: "request", _rev: "2" })),
  settings: vi.fn(),
  goto: vi.fn(),
}))
vi.mock("@/api", () => ({
  API: {
    saveQuery,
    getDatasources: async () => [
      {
        _id: "legacy",
        source: "REST",
        config: { authConfigs: [{ _id: "local", name: "Local", type: "basic" }] },
      },
    ],
    updateDatasource,
    getWorkspaceAPI,
    saveWorkspaceAPI,
    updateQueryVariables,
  },
}))
vi.mock("@/stores/bb", () => ({ bb: { settings } }))
vi.mock("svelte/transition", () => ({
  fly: () => ({ duration: 0 }),
  fade: () => ({ duration: 0 }),
}))
vi.mock("@roxi/routify", async () => {
  const { readable } = await import("svelte/store")
  return { goto: readable(goto), params: readable({}) }
})
vi.mock("@/stores/builder/integrations", async () => {
  const { readable } = await import("svelte/store")
  return { integrations: readable({ REST: { query: { read: {} } } }) }
})
vi.mock("@/stores/builder", async () => {
  const { readable } = await import("svelte/store")
  const { queries } = await import("@/stores/builder/queries")
  const { datasources } = await import("@/stores/builder/datasources")
  const { integrations } = await import("@/stores/builder/integrations")
  const { workspaceApis } = await import("@/stores/builder/workspaceApis")
  return {
    queries,
    datasources,
    integrations,
    oauth2: {
      ...readable({ configs: [{ name: "Reports", _id: "reports" }] }),
      fetch: vi.fn(),
    },
    workspaceApis,
  }
})
vi.mock("@/dataBinding", () => ({
  getRestBindings: () => [],
  toBindingsArray: () => [],
  readableToRuntimeBinding: vi.fn(),
  readableToRuntimeMap: () => ({}),
  runtimeToReadableMap: () => ({}),
}))
vi.mock(
  "@/components/common/CodeEditor/CodeEditor.svelte",
  () => import("../common/tests/MockIcon.svelte")
)
vi.mock(
  "@/components/common/bindings/DrawerBindableInput.svelte",
  () => import("../common/tests/MockDrawerBindableInput.svelte")
)
vi.mock("./AccessLevelSelect.svelte", () => import("../common/tests/MockSelect.svelte"))
vi.mock("./ConnectedQueryScreens.svelte", () => import("../common/tests/MockIcon.svelte"))

const saved: Query = {
  _id: "request",
  _rev: "1",
  name: "Sightings",
  datasourceId: WORKSPACE_API_CONFIG_ID,
  fields: { path: "https://example.com/sightings", headers: {} },
  parameters: [],
  transformer: null,
  queryVerb: "read",
  readable: true,
  schema: {},
}

const renderRequest = (query?: Query) => {
  queries.set({ list: query ? [query] : [], selectedQueryId: query?._id ?? null })
  const target = document.createElement("div")
  target.className = "modal-container"
  render(RestQueryViewer, {
    target: document.body.appendChild(target),
    context: new Map([[Context.PopoverRoot, "body"]]),
    props: { queryId: query?._id },
  })
}

const mockPreview = (response: Partial<PreviewQueryResponse> = {}) =>
  vi.spyOn(queries, "preview").mockResolvedValue({
    rows: [],
    schema: {},
    nestedSchemaFields: {},
    info: {},
    extra: {},
    ...response,
  })

const chooseAuth = async (name: RegExp) => {
  await fireEvent.click(await screen.findByRole("button", { name: /^Auth/ }))
  await fireEvent.click(screen.getByRole("menuitem", { name }))
}

const openClearedAuth = async () => {
  const button = await screen.findByRole("button", { name: "Auth None" })
  await waitFor(() => expect(button.hasAttribute("disabled")).toBe(false))
  await fireEvent.click(button)
}

describe("REST query authentication", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("opens API settings without saving when adding authentication", async () => {
    renderRequest(saved)
    await chooseAuth(/Add authentication/)
    expect(settings).toHaveBeenCalledWith("/apis/config")
    expect(saveQuery).not.toHaveBeenCalled()
  })

  it("uses the selected authentication for Send without changing the saved request", async () => {
    const preview = mockPreview()
    renderRequest(saved)
    await chooseAuth(/Reports/)
    await fireEvent.click(screen.getByRole("button", { name: /Send/ }))
    await screen.findByRole("button", { name: /Send/ })
    expect(preview.mock.calls[0][0].fields).toMatchObject({
      authConfigId: "reports",
      authConfigType: RestAuthType.OAUTH2,
    })
    expect(saveQuery).not.toHaveBeenCalled()
    expect(get(queries).selected?.fields.authConfigId).toBeUndefined()
    const button = screen.getByRole("button", { name: "Auth Reports (OAuth2)" })
    expect(button.querySelector(".ph-lock.ph-fill")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Save" }).hasAttribute("disabled")).toBe(false)
    preview.mockRestore()
  })

  it("keeps the new selection if the user switches requests during a save", async () => {
    renderRequest(saved)
    saveQuery.mockImplementationOnce(async (query) => {
      queries.select("another-request")
      return { ...query, _id: "request", _rev: "2" }
    })
    await chooseAuth(/Reports/)
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(get(queries).selectedQueryId).toBe("another-request")
  })

  it("saves authentication and other edits together on Save", async () => {
    renderRequest(saved)
    const name = await screen.findByRole("textbox", { name: "Query name" })
    await fireEvent.input(name, { target: { value: "Draft name" } })
    await chooseAuth(/Accounts/)
    const save = screen.getByRole("button", { name: "Save" })
    await fireEvent.click(save)
    expect(saveQuery).toHaveBeenCalledOnce()
    expect(saveQuery.mock.calls[0][0]).toMatchObject({
      name: "Draft name",
      fields: { authConfigId: "accounts" },
    })
    expect(save.hasAttribute("disabled")).toBe(true)
  })

  it("removes both OAuth2 fields only on Save when choosing No auth", async () => {
    renderRequest({
      ...saved,
      fields: { ...saved.fields, authConfigId: "reports", authConfigType: RestAuthType.OAUTH2 },
    })
    await chooseAuth(/No auth/)
    expect(saveQuery).not.toHaveBeenCalled()
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    const { fields } = saveQuery.mock.calls[0][0]
    expect(fields).not.toHaveProperty("authConfigId")
    expect(fields).not.toHaveProperty("authConfigType")
    const button = screen.getByRole("button", { name: "Auth None" })
    expect(button.querySelector(".ph-lock-open")).toBeTruthy()
  })

  it("discards a pending authentication change when returning to No auth", async () => {
    renderRequest(saved)
    await chooseAuth(/Reports/)
    await chooseAuth(/No auth/)
    expect(screen.getByRole("button", { name: "Save" }).hasAttribute("disabled")).toBe(true)
    expect(saveQuery).not.toHaveBeenCalled()
  })

  it("allows restoring the saved datasource credential before saving", async () => {
    renderRequest({
      ...saved,
      datasourceId: "legacy",
      fields: { ...saved.fields, authConfigId: "local", authConfigType: RestAuthType.BASIC },
    })
    await chooseAuth(/Reports/)
    await chooseAuth(/Local/)
    expect(screen.getByRole("button", { name: "Save" }).hasAttribute("disabled")).toBe(true)
    expect(saveQuery).not.toHaveBeenCalled()
  })

  it("clears a deleted configuration in the editor without saving the request", async () => {
    renderRequest({ ...saved, fields: { ...saved.fields, authConfigId: "accounts" } })
    await screen.findByRole("button", { name: "Auth Accounts" })
    await workspaceApis.save({ config: { authConfigs: [] } })
    await openClearedAuth()
    expect(screen.getByRole("menuitem", { name: /No auth/ })).toBeTruthy()
    expect(screen.queryByRole("menuitem", { name: /Accounts/ })).toBeNull()
    expect(saveQuery).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Save" }).hasAttribute("disabled")).toBe(false)
  })

  it("excludes stale datasource credentials when API settings are already empty on load", async () => {
    getWorkspaceAPI.mockResolvedValueOnce({ config: { authConfigs: [] } })
    renderRequest({ ...saved, datasourceId: "legacy" })
    await openClearedAuth()
    expect(screen.getByRole("menuitem", { name: /Reports/ })).toBeTruthy()
    expect(screen.queryByRole("menuitem", { name: /Local/ })).toBeNull()
    expect(saveQuery).not.toHaveBeenCalled()
  })

  it("shows and preserves an existing datasource credential on preview and rename", async () => {
    const preview = mockPreview()
    getWorkspaceAPI.mockResolvedValueOnce({ config: { authConfigs: [] } })
    renderRequest({
      ...saved,
      datasourceId: "legacy",
      fields: { ...saved.fields, authConfigId: "local", authConfigType: RestAuthType.BASIC },
    })
    await screen.findByRole("button", { name: "Auth Local" })
    await fireEvent.click(screen.getByRole("button", { name: /Send/ }))
    const [request] = preview.mock.calls[0]
    const name = screen.getByRole("textbox", { name: "Query name" })
    await fireEvent.input(name, { target: { value: "Renamed" } })
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    const auth = { authConfigId: "local", authConfigType: RestAuthType.BASIC }
    expect(request.fields).toMatchObject(auth)
    expect(saveQuery.mock.calls[0][0].fields).toMatchObject(auth)
    preview.mockRestore()
  })

  it("does not copy workspace credentials into the datasource when saving a request", async () => {
    renderRequest({
      ...saved,
      datasourceId: "legacy",
      fields: { ...saved.fields, authConfigId: "accounts" },
    })
    const name = await screen.findByRole("textbox", { name: "Query name" })
    await fireEvent.input(name, { target: { value: "Renamed" } })
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await workspaceApis.save({ config: { authConfigs: [] } })
    await openClearedAuth()
    expect(screen.queryByRole("menuitem", { name: /Accounts/ })).toBeNull()
    expect(screen.queryByRole("menuitem", { name: /Local/ })).toBeNull()
    expect(get(datasources).list[0].config?.authConfigs).toEqual([
      { _id: "local", name: "Local", type: "basic" },
    ])
    expect(updateDatasource).not.toHaveBeenCalled()
  })

  it("clears deleted auth from the menu and saved request without changing the datasource", async () => {
    renderRequest({
      ...saved,
      datasourceId: "legacy",
      fields: { ...saved.fields, authConfigId: "accounts" },
    })
    await screen.findByRole("button", { name: "Auth Accounts" })
    const legacy = get(datasources).list[0]
    const local = { _id: "local", name: "Accounts", type: "basic" }
    const copy = { _id: "accounts", name: "Accounts", type: "basic" }
    datasources.replaceDatasource("legacy", {
      ...legacy,
      config: { authConfigs: [local, copy] },
    })
    await workspaceApis.save({ config: { authConfigs: [] } })
    await openClearedAuth()
    expect(screen.queryByRole("menuitem", { name: /Accounts/ })).toBeNull()
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(saveQuery).toHaveBeenCalledOnce()
    expect(saveQuery.mock.calls[0][0].datasourceId).toBe("legacy")
    expect(saveQuery.mock.calls[0][0].fields.authConfigId).toBeUndefined()
    expect(get(datasources).list[0].config?.authConfigs).toEqual([local, copy])
    expect(updateDatasource).not.toHaveBeenCalled()
  })

  it("leaves the request alone if removing authentication fails", async () => {
    renderRequest({ ...saved, fields: { ...saved.fields, authConfigId: "accounts" } })
    await screen.findByRole("button", { name: "Auth Accounts" })
    saveWorkspaceAPI.mockRejectedValueOnce(new Error("Save failed"))
    await expect(workspaceApis.save({ config: { authConfigs: [] } })).rejects.toThrow("Save failed")
    expect(screen.getByRole("button", { name: "Auth Accounts" })).toBeTruthy()
    expect(saveQuery).not.toHaveBeenCalled()
  })

  it("allows retrying the request save when its selected configuration is gone", async () => {
    const error = vi.spyOn(notifications, "error")
    renderRequest({ ...saved, fields: { ...saved.fields, authConfigId: "accounts" } })
    await screen.findByRole("button", { name: "Auth Accounts" })
    saveQuery.mockRejectedValueOnce(new Error("Save failed"))
    await workspaceApis.save({ config: { authConfigs: [] } })
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(error).toHaveBeenCalledWith("Error saving query: Save failed"))
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(saveQuery).toHaveBeenCalledTimes(2)
    expect(get(queries).selected?.fields.authConfigId).toBeUndefined()
    error.mockRestore()
  })

  it("keeps unrelated authentication selected when removing a configuration", async () => {
    renderRequest({
      ...saved,
      fields: { ...saved.fields, authConfigId: "reports", authConfigType: RestAuthType.OAUTH2 },
    })
    await screen.findByRole("button", { name: "Auth Reports (OAuth2)" })
    await workspaceApis.save({ config: { authConfigs: [] } })
    expect(screen.getByRole("button", { name: "Auth Reports (OAuth2)" })).toBeTruthy()
    expect(saveQuery).not.toHaveBeenCalled()
  })

  it("sends new requests without workspace credentials unless explicitly selected", async () => {
    const preview = mockPreview()
    renderRequest()
    const url = await screen.findByPlaceholderText("https://example.com/endpoint")
    await fireEvent.input(url, { target: { value: "https://example.com/sightings" } })
    await fireEvent.blur(url)
    await fireEvent.click(screen.getByRole("button", { name: /Send/ }))
    expect(preview.mock.calls[0][0].fields.authConfigId).toBeUndefined()
    expect(screen.getByRole("button", { name: "Auth None" })).toBeTruthy()
    preview.mockRestore()
  })

  it("does not rewrite workspace settings when renaming a request", async () => {
    renderRequest(saved)
    const name = await screen.findByRole("textbox", { name: "Query name" })
    await fireEvent.input(name, { target: { value: "Renamed" } })
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(saveQuery).toHaveBeenCalledOnce()
    expect(saveWorkspaceAPI).not.toHaveBeenCalled()
    expect(updateQueryVariables).not.toHaveBeenCalled()
  })

  it("keeps authentication pending when adding a dynamic variable from a response", async () => {
    const preview = mockPreview({ info: { code: 200 }, extra: { headers: { Region: "west" } } })
    renderRequest(saved)
    await chooseAuth(/Accounts/)
    await fireEvent.click(screen.getByRole("button", { name: /Send/ }))
    const results = within(screen.getByRole("region", { name: "Query results" }))
    await fireEvent.click(await results.findByRole("button", { name: "Headers" }))
    const openVariableDialog = async () => {
      await fireEvent.click(results.getByLabelText("dots-three"))
      await fireEvent.click(screen.getByRole("menuitem", { name: "Create dynamic variable" }))
      return within(await screen.findByRole("dialog"))
    }
    const modal = await openVariableDialog()
    await fireEvent.input(modal.getByRole("textbox"), { target: { value: "location" } })
    await fireEvent.click(modal.getByRole("button", { name: "Done" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    const duplicate = await openVariableDialog()
    await fireEvent.input(duplicate.getByRole("textbox"), { target: { value: "LOCATION" } })
    expect(duplicate.getByRole("button", { name: "Done" }).classList.contains("is-disabled")).toBe(
      true
    )
    await fireEvent.keyDown(document, { key: "Escape" })
    expect(saveQuery).not.toHaveBeenCalled()
    expect(updateQueryVariables).not.toHaveBeenCalled()
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(saveQuery.mock.calls[0][0].fields.authConfigId).toBe("accounts")
    expect(updateQueryVariables).toHaveBeenCalledWith({
      queryId: "request",
      variables: { location: "{{ info.headers.[Region] }}" },
      originalVariables: {},
    })
    preview.mockRestore()
  })

  it("submits only the edited request variables, including the original values", async () => {
    const original = "{{ data[0].region }}"
    const updated = "{{ data[0].location }}"
    getWorkspaceAPI.mockResolvedValueOnce({
      config: {
        authConfigs: [],
        dynamicVariables: [
          { queryId: "request", name: "region", value: original },
          { queryId: "other", name: "version", value: "{{ data[0].version }}" },
        ],
      },
    })
    const preview = mockPreview({ info: { code: 200 } })
    renderRequest(saved)
    await fireEvent.click(await screen.findByRole("button", { name: /Send/ }))
    await fireEvent.click(screen.getByRole("button", { name: "Dynamic Variables" }))
    const field = screen.getByDisplayValue(original)
    await fireEvent.input(field, { target: { value: updated } })
    await fireEvent.blur(field)
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(updateQueryVariables).toHaveBeenCalledWith({
      queryId: "request",
      variables: { region: updated },
      originalVariables: { region: original },
    })
    expect(saveWorkspaceAPI).not.toHaveBeenCalled()
    expect(saveQuery).not.toHaveBeenCalled()
    preview.mockRestore()
  })

  it("clears a removed selection without creating a named draft or selecting another option", async () => {
    renderRequest()
    await chooseAuth(/Accounts/)
    await fireEvent.input(screen.getByRole("textbox", { name: "Query name" }), {
      target: { value: "New request" },
    })
    await workspaceApis.save({
      config: {
        authConfigs: [
          { _id: "other", name: "Other", type: RestAuthType.BEARER, config: { token: "test" } },
        ],
      },
    })
    await openClearedAuth()
    expect(screen.getByRole("menuitem", { name: /Other/ })).toBeTruthy()
    expect(saveQuery).not.toHaveBeenCalled()
  })

  it("keeps the chosen authentication pending if the request fails to save", async () => {
    const error = vi.spyOn(notifications, "error")
    saveQuery.mockRejectedValueOnce(new Error("Save failed"))
    renderRequest(saved)
    await chooseAuth(/Reports/)
    const save = screen.getByRole("button", { name: "Save" })
    await fireEvent.click(save)
    expect(screen.getByRole("button", { name: "Auth Reports (OAuth2)" })).toBeTruthy()
    expect(get(queries).selected?.fields.authConfigId).toBeUndefined()
    expect(save.hasAttribute("disabled")).toBe(false)
    expect(error).toHaveBeenCalledWith("Error saving query: Save failed")
    error.mockRestore()
  })

  it("keeps the selection local on an unnamed draft", async () => {
    renderRequest()
    await chooseAuth(/Reports/)
    expect(saveQuery).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Auth Reports (OAuth2)" })).toBeTruthy()
  })

  it("waits for Save before creating a named draft with authentication", async () => {
    renderRequest()
    const name = await screen.findByRole("textbox", { name: "Query name" })
    await fireEvent.input(name, { target: { value: "New request" } })
    await chooseAuth(/Reports/)
    expect(saveQuery).not.toHaveBeenCalled()
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(saveQuery).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "New request",
        fields: expect.objectContaining({
          authConfigId: "reports",
          authConfigType: RestAuthType.OAUTH2,
        }),
      })
    )
    await waitFor(() =>
      expect(goto).toHaveBeenCalledWith("/builder/workspace/apis/query/[queryId]", {
        queryId: "request",
      })
    )
  })

  it("saves a changed destination and its credential together", async () => {
    renderRequest(saved)
    const url = await screen.findByPlaceholderText("https://example.com/endpoint")
    const path = "https://example.com/new"
    await fireEvent.input(url, { target: { value: path } })
    await fireEvent.blur(url)
    await chooseAuth(/Accounts/)
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(saveQuery.mock.calls.map(([query]) => query.fields)).toEqual([
      expect.objectContaining({ path, authConfigId: "accounts" }),
    ])
  })

  it("keeps edits made while saving and submits them with the returned revision", async () => {
    const pending = Promise.withResolvers<void>()
    saveQuery.mockImplementationOnce(async (query) => {
      await pending.promise
      return { ...query, _id: "request", _rev: "2" }
    })
    renderRequest(saved)
    const field = await screen.findByRole("textbox", { name: "Query name" })
    const save = screen.getByRole("button", { name: "Save" })
    await fireEvent.input(field, { target: { value: "First name" } })
    await fireEvent.click(save)
    await fireEvent.input(field, { target: { value: "Later edit" } })
    pending.resolve()
    await waitFor(() => expect(save.getAttribute("aria-busy")).toBe("false"))
    await fireEvent.click(save)
    expect(saveQuery.mock.calls.map(([query]) => [query.name, query._rev])).toEqual([
      ["First name", "1"],
      ["Later edit", "2"],
    ])
  })

  it("saves the selected workspace header names without copying their values", async () => {
    getWorkspaceAPI.mockResolvedValueOnce({
      config: { defaultHeaders: { "X-Region": "west", "X-Team": "Blue" } },
    })
    renderRequest(saved)
    await fireEvent.click(await screen.findByRole("button", { name: "Headers" }))
    await fireEvent.click(screen.getByRole("button", { name: /Workspace headers/ }))
    await fireEvent.click(await screen.findByRole("menuitemcheckbox", { name: "X-Region" }))
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(saveQuery.mock.calls[0][0].fields).toMatchObject({
      headers: {},
      workspaceHeaders: ["X-Region"],
    })
    expect(JSON.stringify(saveQuery.mock.calls)).not.toContain("west")
  })

  it("opens API settings from an empty workspace header menu without saving the request", async () => {
    renderRequest(saved)
    await fireEvent.click(await screen.findByRole("button", { name: "Headers" }))
    await fireEvent.click(screen.getByRole("button", { name: "Workspace headers 0" }))
    await fireEvent.click(screen.getByRole("menuitem", { name: /Manage workspace headers/ }))
    expect(settings).toHaveBeenCalledWith("/apis/config")
    expect(saveQuery).not.toHaveBeenCalled()
  })

  it("opens the workspace header menu by pointer without highlighting the first option", async () => {
    getWorkspaceAPI.mockResolvedValueOnce({ config: { defaultHeaders: { "X-Region": "west" } } })
    renderRequest(saved)
    await fireEvent.click(await screen.findByRole("button", { name: "Headers" }))
    await fireEvent.click(screen.getByRole("button", { name: "Workspace headers 0" }), {
      detail: 1,
    })
    const option = screen.getByRole("menuitemcheckbox", { name: "X-Region", checked: false })
    expect(document.activeElement).not.toBe(option)
    await fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" })
    expect(document.activeElement).toBe(option)
  })

  it("offers newly configured headers without losing pending selections", async () => {
    getWorkspaceAPI.mockResolvedValueOnce({ config: { defaultHeaders: { "X-Team": "Blue" } } })
    renderRequest(saved)
    await fireEvent.click(await screen.findByRole("button", { name: "Headers" }))
    const trigger = screen.getByRole("button", { name: /Workspace headers/ })
    await fireEvent.click(trigger)
    await fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "X-Team" }))
    await fireEvent.click(screen.getByRole("menuitem", { name: /Manage workspace headers/ }))
    await workspaceApis.save({
      config: { defaultHeaders: { "X-Team": "Blue", "X-Region": "west" } },
    })
    await fireEvent.click(trigger)
    await fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" })
    await fireEvent.keyDown(document.activeElement!, { key: " " })
    await fireEvent.keyDown(document.activeElement!, { key: "Escape" })
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(saveQuery.mock.calls.map(([query]) => query.fields.workspaceHeaders)).toEqual([
      ["X-Team", "X-Region"],
    ])
  })

  it("selects multiple workspace headers in one menu and excludes local overrides", async () => {
    const defaults = Object.fromEntries(
      Array.from({ length: 120 }, (_, i) => [`X-Shared-${i}`, "value"])
    )
    getWorkspaceAPI.mockResolvedValueOnce({ config: { defaultHeaders: defaults } })
    renderRequest({
      ...saved,
      fields: {
        ...saved.fields,
        headers: { "x-shared-2": "local" },
        workspaceHeaders: ["X-Shared-1"],
      },
    })
    await fireEvent.click(await screen.findByRole("button", { name: "Headers" }))
    const trigger = screen.getByRole("button", { name: "Workspace headers 1" })
    await fireEvent.click(trigger)
    const menu = within(screen.getByRole("menu"))
    expect(menu.queryByRole("searchbox")).toBeNull()
    expect(menu.queryByText(/^(All|Selected)\b/)).toBeNull()
    const overridden = menu.getByRole("menuitemcheckbox", { name: "X-Shared-2 Overridden locally" })
    expect(overridden.getAttribute("aria-disabled")).toBe("true")
    await fireEvent.click(overridden)
    await fireEvent.click(menu.getByRole("menuitemcheckbox", { name: "X-Shared-119" }))
    await fireEvent.click(menu.getByRole("menuitemcheckbox", { name: "X-Shared-3" }))
    await fireEvent.click(menu.getByRole("menuitemcheckbox", { name: "X-Shared-1" }))
    const checked = menu.getAllByRole("menuitemcheckbox", { checked: true })
    expect(checked.map((item) => item.textContent?.trim())).toEqual(["X-Shared-3", "X-Shared-119"])
    expect(trigger.textContent?.trim()).toMatch(/^Workspace headers\s+2$/)
    await fireEvent.keyDown(checked[0], { key: "Escape" })
    expect(document.activeElement).toBe(trigger)
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(saveQuery.mock.calls[0][0].fields.workspaceHeaders).toEqual([
      "X-Shared-119",
      "X-Shared-3",
    ])
  })

  it("keeps request headers and their toggles directly editable", async () => {
    renderRequest({
      ...saved,
      fields: {
        ...saved.fields,
        headers: { "X-Keep": "original", "X-Region": "west", "X-Last": "last" },
        disabledHeaders: { "X-Keep": true },
      },
    })
    await fireEvent.click(await screen.findByRole("button", { name: "Headers" }))
    expect(screen.queryByRole("searchbox")).toBeNull()
    const name = screen.getByDisplayValue("X-Region")
    await fireEvent.input(name, { target: { value: "X-Area" } })
    await fireEvent.blur(name)
    const value = screen.getByDisplayValue("west")
    await fireEvent.input(value, { target: { value: "east" } })
    await fireEvent.blur(value)
    await fireEvent.click(screen.getAllByRole("checkbox")[1])
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(saveQuery.mock.calls[0][0].fields).toMatchObject({
      headers: { "X-Keep": "original", "X-Area": "east", "X-Last": "last" },
      disabledHeaders: { "X-Keep": true, "X-Area": true, "X-Last": false },
    })
  })

  it("focuses the new request header when adding a row", async () => {
    renderRequest({ ...saved, fields: { ...saved.fields, headers: { "X-Team": "Blue" } } })
    await fireEvent.click(await screen.findByRole("button", { name: "Headers" }))
    const headers = within(screen.getByRole("region", { name: "Request headers" }))
    await fireEvent.click(headers.getByRole("button", { name: /Add request header/ }))
    const name = document.activeElement!
    await fireEvent.input(name, { target: { value: "X-Region" } })
    await fireEvent.blur(name)
    await fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(saveQuery.mock.calls[0][0].fields.headers).toEqual({ "X-Team": "Blue", "X-Region": "" })
  })
})
