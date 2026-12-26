import { context, HTTPError } from "@supertoolmake/backend-core"
import { helpers } from "@supertoolmake/shared-core"
import { processObjectSync } from "@supertoolmake/string-templates"
import {
  type Datasource,
  type Query,
  type RestConfig,
  SourceName,
  type UpdateWorkspaceAPIRequest,
  WORKSPACE_API_CONFIG_ID,
  type WorkspaceAPI,
} from "@supertoolmake/types"
import cloneDeep from "lodash/fp/cloneDeep.js"
import isEqual from "lodash/fp/isEqual.js"
import { invalidateCachedVariable } from "../../threads/utils"
import { getEnvironmentVariables } from "../utils"
import datasources from "./datasources"

const workspaceAPI: Datasource = {
  _id: WORKSPACE_API_CONFIG_ID,
  type: "datasource",
  source: SourceName.REST,
  name: "APIs",
  config: {},
}

const asDatasource = (config: RestConfig): Datasource => ({
  ...workspaceAPI,
  config,
})

const getRaw = async () => {
  const db = context.getWorkspaceDB()
  return await db.tryGet<WorkspaceAPI>(WORKSPACE_API_CONFIG_ID)
}

export async function getWithEnvVars() {
  const existing = await getRaw()
  const config = cloneDeep(existing?.config || {})
  const env = await getEnvironmentVariables()
  const processed = processObjectSync(config, { env }, { onlyFound: true }) as RestConfig
  return {
    datasource: asDatasource(processed),
    envVars: env as Record<string, string>,
  }
}

export const getQueryDatasource = async ({
  datasourceId,
  fields,
}: Pick<Query, "datasourceId" | "fields">) => {
  const local =
    datasourceId === WORKSPACE_API_CONFIG_ID
      ? undefined
      : await datasources.getWithEnvVars(datasourceId)
  if (local && local.datasource.source !== SourceName.REST) {
    return local
  }

  const shared = await getWithEnvVars()
  const result = local ?? shared
  result.datasource.config = helpers.mergeRestConfig({
    workspace: shared.datasource.config || {},
    datasource: local && (local.datasource.config || {}),
    fields,
  })
  return result
}

export async function getRawDatasource(): Promise<Datasource> {
  const existing = await getRaw()
  return { ...asDatasource(cloneDeep(existing?.config || {})), _rev: existing?._rev }
}

export async function getResponse() {
  const datasource = await datasources.removeSecretSingle(await getRawDatasource())
  return { _rev: datasource._rev, config: datasource.config || {} }
}

const conflict = () =>
  new HTTPError("The workspace API settings changed. Reload before saving.", 409)

const put = async ({ config, _rev }: UpdateWorkspaceAPIRequest) => {
  const document: WorkspaceAPI = {
    _id: WORKSPACE_API_CONFIG_ID,
    _rev,
    type: "workspace_api",
    config,
  }
  try {
    await context.getWorkspaceDB().put(document)
  } catch (error) {
    if (error && typeof error === "object" && "status" in error && error.status === 409) {
      throw conflict()
    }
    throw error
  }
}

export async function save({ config, _rev }: UpdateWorkspaceAPIRequest) {
  const existing = await getRaw()
  if (_rev !== existing?._rev) {
    throw conflict()
  }
  const update = asDatasource(config)
  const merged = existing
    ? await datasources.mergeConfigs(update, asDatasource(existing.config))
    : update
  await put({ config: merged.config || {}, _rev })
}

interface QueryVariableUpdate {
  queryId: string
  variables: Record<string, string>
  originalVariables?: Record<string, string>
}

export async function updateQueryVariables({
  queryId,
  variables,
  originalVariables,
}: QueryVariableUpdate) {
  const existing = await getRaw()
  const config = existing?.config || {}
  const all = config.dynamicVariables || []
  const previous = all.filter((variable) => variable.queryId === queryId)
  const current = Object.fromEntries(previous.map(({ name, value }) => [name, value]))
  if (originalVariables && !isEqual(originalVariables, current)) {
    throw conflict()
  }
  if (isEqual(variables, current)) {
    return
  }
  const other = all.filter((variable) => variable.queryId !== queryId)
  const names = new Set(other.map(({ name }) => name.toLowerCase()))
  const updated = Object.entries(variables).map(([name, value]) => {
    if (names.has(name.toLowerCase())) {
      throw new HTTPError("Variable name is already in use.", 409)
    }
    names.add(name.toLowerCase())
    return { queryId, name, value }
  })
  await put({
    _rev: existing?._rev,
    config: { ...config, dynamicVariables: [...other, ...updated] },
  })
  await invalidateCachedVariable(previous)
}

export default {
  getWithEnvVars,
  getQueryDatasource,
  getRawDatasource,
  getResponse,
  save,
  updateQueryVariables,
}
