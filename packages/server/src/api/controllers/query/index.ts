import { constants, context, utils } from "@supertoolmake/backend-core"
import { utils as JsonUtils, ValidQueryNameRegex } from "@supertoolmake/shared-core"
import { findHBSBlocks } from "@supertoolmake/string-templates"
import {
  type ContextUser,
  type CreateDatasourceRequest,
  type Datasource,
  type DeleteQueryResponse,
  DocumentType,
  type ExecuteQueryRequest,
  type ExecuteV1QueryResponse,
  type ExecuteV2QueryResponse,
  type FetchQueriesResponse,
  FieldType,
  type FindQueryResponse,
  type ImportRestQueryInfoRequest,
  type ImportRestQueryInfoResponse,
  type ImportRestQueryRequest,
  type ImportRestQueryResponse,
  JsonFieldSubType,
  type PreviewQueryRequest,
  type PreviewQueryResponse,
  type Query,
  type QueryResponse,
  type QuerySchema,
  type RestConfig,
  type SaveQueryRequest,
  type SaveQueryResponse,
  type SessionCookie,
  SourceName,
  SSOProviderType,
  type UserCtx,
  WORKSPACE_API_CONFIG_ID,
} from "@supertoolmake/types"
import { cloneDeep, merge } from "lodash"
import fetch from "node-fetch"
import { generateQueryID } from "../../../db/utils"
import env from "../../../environment"
import sdk from "../../../sdk"
import { Thread, ThreadType } from "../../../threads"
import type { QueryEvent, QueryEventParameters } from "../../../threads/definitions"
import { invalidateCachedVariable } from "../../../threads/utils"
import { assertDocumentIdType } from "../../../utilities/documentId"
import { save as saveDatasource } from "../datasource"
import { RestImporter } from "./import"
import { mergePreviewSchema } from "./schema"

const Runner = new Thread(ThreadType.QUERY, {
  timeoutMs: env.QUERY_THREAD_TIMEOUT,
})

function sanitiseUserStructure(user: ContextUser) {
  const copiedUser = cloneDeep(user)
  delete copiedUser.roles
  return copiedUser
}

const getDatasource = async (datasourceId: string) => {
  if (datasourceId === WORKSPACE_API_CONFIG_ID) {
    return await sdk.workspaceApis.getWithEnvVars()
  }
  const result = await sdk.datasources.getWithEnvVars(datasourceId)
  if (result.datasource.source !== SourceName.REST) {
    return result
  }

  const shared = await sdk.workspaceApis.getWithEnvVars()
  const datasourceConfig = result.datasource.config || {}
  const { url: _sharedUrl, ...sharedConfig } = shared.datasource.config || {}
  const sharedAuth = sharedConfig.authConfigs || []
  const datasourceAuth = datasourceConfig.authConfigs || []
  const datasourceAuthIds = new Set(datasourceAuth.map((auth: any) => auth._id))

  result.datasource.config = {
    ...sharedConfig,
    ...datasourceConfig,
    defaultHeaders: {
      ...(sharedConfig.defaultHeaders || {}),
      ...(datasourceConfig.defaultHeaders || {}),
    },
    staticVariables: {
      ...(sharedConfig.staticVariables || {}),
      ...(datasourceConfig.staticVariables || {}),
    },
    authConfigs: [
      ...sharedAuth.filter((auth: any) => !datasourceAuthIds.has(auth._id)),
      ...datasourceAuth,
    ],
  }
  return result
}

function containsHandlebarsBinding(value: unknown): boolean {
  if (typeof value === "string") {
    return findHBSBlocks(value).length !== 0
  }
  if (Array.isArray(value)) {
    return value.some(containsHandlebarsBinding)
  }
  if (value !== null && typeof value === "object") {
    return Object.entries(value).some(
      ([key, nestedValue]) =>
        containsHandlebarsBinding(key) || containsHandlebarsBinding(nestedValue)
    )
  }
  return false
}

function validateQueryInputs(parameters: QueryEventParameters) {
  for (const [key, value] of Object.entries(parameters)) {
    if (containsHandlebarsBinding(key) || containsHandlebarsBinding(value)) {
      throw new Error(
        `Parameter '${key}' input contains a handlebars binding - this is not allowed.`
      )
    }
  }
}

export async function fetchQueries(ctx: UserCtx<void, FetchQueriesResponse>) {
  ctx.body = await sdk.queries.fetch()
}

const resolveImportData = async (ctx: UserCtx, payload: { data?: string; url?: string }) => {
  const data = payload.data?.trim()
  if (data) {
    return payload.data as string
  }

  const url = payload.url?.trim()
  if (url) {
    try {
      const response = await fetch(url)
      if (!response.ok) {
        ctx.throw(response.status, `Failed to fetch import data (status ${response.status})`)
      }
      return await response.text()
    } catch (error: any) {
      const message = error?.message || "Unknown error"
      ctx.throw(502, `Failed to fetch import data - ${message}`)
    }
  }

  ctx.throw(400, "Import data is required")
}

const _import = async (ctx: UserCtx<ImportRestQueryRequest, ImportRestQueryResponse>) => {
  const body = ctx.request.body
  const data = await resolveImportData(ctx, body)

  const importer = new RestImporter(data)
  await importer.init()
  const importInfo = await importer.getInfo()

  let datasourceId
  if (!body.datasourceId) {
    const {
      _id: _discardId,
      _rev: _discardRev,
      config: suppliedConfig,
      ...rest
    } = body.datasource ? cloneDeep(body.datasource) : ({} as Datasource)
    const config = suppliedConfig || {}
    const datasource: Datasource = {
      ...rest,
      type: "datasource",
      source: rest.source || SourceName.REST,
      name: rest.name || importInfo?.name,
      config: {
        ...config,
        defaultHeaders: config.defaultHeaders ?? {},
        rejectUnauthorized: config.rejectUnauthorized ?? true,
        downloadImages: config.downloadImages ?? true,
        url: config.url ?? importInfo?.url,
      },
    }
    importer.prepareDatasourceConfig(datasource)
    // save the datasource
    const datasourceCtx: UserCtx<CreateDatasourceRequest> = merge(ctx, {
      request: {
        body: {
          datasource,
          tablesFilter: [],
        },
      },
    })
    await saveDatasource(datasourceCtx)
    datasourceId = datasourceCtx.body.datasource._id
  } else {
    // use existing datasource
    datasourceId = body.datasourceId
    if (datasourceId === WORKSPACE_API_CONFIG_ID) {
      const { datasource } = await sdk.workspaceApis.getWithEnvVars()
      importer.prepareDatasourceConfig(datasource)
      await sdk.workspaceApis.save((datasource.config || {}) as RestConfig)
    }
  }

  let importResult
  try {
    importResult = await importer.importQueries(datasourceId, body.selectedEndpointId)
  } catch (error: any) {
    if (body.selectedEndpointId && error?.message) {
      ctx.throw(400, error.message)
    }
    throw error
  }

  ctx.body = {
    ...importResult,
    datasourceId,
  }
}

export { _import as import }

export async function importInfo(
  ctx: UserCtx<ImportRestQueryInfoRequest, ImportRestQueryInfoResponse>
) {
  const data = await resolveImportData(ctx, ctx.request.body)
  const importer = new RestImporter(data)
  await importer.init()
  const info = await importer.getInfo()
  const staticVariables = importer.getStaticServerVariables()
  ctx.body = {
    name: info.name,
    url: info.url,
    docsUrl: info.docsUrl,
    endpoints: info.endpoints || [],
    securityHeaders: info.securityHeaders || [],
    staticVariables,
  }
}

export async function save(ctx: UserCtx<SaveQueryRequest, SaveQueryResponse>) {
  const db = context.getWorkspaceDB()
  const query: Query = ctx.request.body

  if (query._id) {
    assertDocumentIdType(query._id, DocumentType.QUERY)
  }

  // Validate query name
  if (!query?.name.match(ValidQueryNameRegex)) {
    ctx.throw(400, "Invalid query name")
  }

  if (!(query._id || query._rev)) {
    query._id = generateQueryID(query.datasourceId)
    // flag to state whether the default bindings are empty strings (old behaviour) or null
    query.nullDefaultSupport = true
  } else {
    const existingQuery = await db.get<Query>(query._id)
    if (existingQuery.nullDefaultSupport && query.nullDefaultSupport == null) {
      query.nullDefaultSupport = true
    }
    query._rev = existingQuery._rev
  }
  const response = await db.put(query)
  query._rev = response.rev

  ctx.body = query
}

export async function find(ctx: UserCtx<void, FindQueryResponse>) {
  const queryId = ctx.params.queryId
  ctx.body = await sdk.queries.find(queryId)
}

//Required to discern between OIDC OAuth config entries
function getOAuthConfigCookieId(ctx: UserCtx): string | undefined {
  if (ctx.user.providerType === SSOProviderType.OIDC) {
    return utils.getCookie<string>(ctx, constants.Cookie.OIDC_CONFIG)
  }
}

function getAuthConfig(ctx: UserCtx) {
  const authCookie = utils.getCookie<SessionCookie>(ctx, constants.Cookie.Auth)
  return {
    configId: getOAuthConfigCookieId(ctx),
    sessionId: authCookie ? authCookie.sessionId : undefined,
  }
}

function enrichParameters(
  query: Query,
  requestParameters: QueryEventParameters = {}
): QueryEventParameters {
  const paramNotSet = (val: unknown) => val === "" || val == undefined
  // first check parameters are all valid
  validateQueryInputs(requestParameters)
  // make sure parameters are fully enriched with defaults
  for (const parameter of query.parameters) {
    let value = requestParameters[parameter.name]
    if (value == null || value === "") {
      value = parameter.default
    }
    if (query.nullDefaultSupport && paramNotSet(value)) {
      value = null
    }
    requestParameters[parameter.name] = value
  }
  return requestParameters
}

export async function preview(ctx: UserCtx<PreviewQueryRequest, PreviewQueryResponse>) {
  const { datasource, envVars } = await getDatasource(ctx.request.body.datasourceId)
  // preview may not have a queryId as it hasn't been saved, but if it does
  // this stops dynamic variables from calling the same query
  const queryId = ctx.request.body.queryId
  // the body contains the makings of a query, which has not been saved yet
  const query: Query = ctx.request.body
  if (queryId) {
    assertDocumentIdType(queryId, DocumentType.QUERY)
  }
  // hasn't been saved, new query
  if (!(queryId || query._id)) {
    query.nullDefaultSupport = true
  }

  let existingSchema = query.schema
  if (queryId && !existingSchema) {
    try {
      const db = context.getWorkspaceDB()
      const existing = (await db.get(queryId)) as Query
      existingSchema = existing.schema
    } catch (err: any) {
      if (err.status !== 404) {
        ctx.throw(500, "Unable to retrieve existing query")
      }
    }
  }

  const authConfigCtx = getAuthConfig(ctx)

  function getFieldMetadata(field: any, key: string): QuerySchema {
    const makeQuerySchema = (type: FieldType, name: string, subtype?: string): QuerySchema => ({
      type,
      name,
      subtype,
    })
    // Because custom queries have no fixed schema, we dynamically determine the schema,
    // however types cannot be determined from null. We have no 'unknown' type, so we default to string.
    let type = typeof field,
      fieldMetadata = makeQuerySchema(FieldType.STRING, key)
    if (field != null)
      switch (type) {
        case "boolean":
          fieldMetadata = makeQuerySchema(FieldType.BOOLEAN, key)
          break
        case "object":
          if (field instanceof Date) {
            fieldMetadata = makeQuerySchema(FieldType.DATETIME, key)
          } else if (Array.isArray(field)) {
            if (field.some((item) => JsonUtils.hasSchema(item))) {
              fieldMetadata = makeQuerySchema(FieldType.JSON, key, JsonFieldSubType.ARRAY)
            } else {
              fieldMetadata = makeQuerySchema(FieldType.ARRAY, key)
            }
          } else {
            fieldMetadata = makeQuerySchema(FieldType.JSON, key)
          }
          break
        case "number":
          fieldMetadata = makeQuerySchema(FieldType.NUMBER, key)
          break
      }
    return fieldMetadata
  }

  function buildNestedSchema(
    nestedSchemaFields: {
      [key: string]: Record<string, string | QuerySchema>
    },
    key: string,
    fieldArray: any[]
  ) {
    const schema: { [key: string]: any } = {}
    // build the schema by aggregating all row objects in the array
    for (const item of fieldArray) {
      if (JsonUtils.hasSchema(item)) {
        for (const [key, value] of Object.entries(item)) {
          schema[key] = getFieldMetadata(value, key)
        }
      }
    }
    nestedSchemaFields[key] = schema
  }

  function getSchemaFields(
    rows: any[],
    keys: string[]
  ): {
    previewSchema: Record<string, string | QuerySchema>
    nestedSchemaFields: {
      [key: string]: Record<string, string | QuerySchema>
    }
  } {
    const previewSchema: Record<string, string | QuerySchema> = {}
    const nestedSchemaFields: {
      [key: string]: Record<string, string | QuerySchema>
    } = {}
    if (rows?.length > 0) {
      for (const key of new Set(keys)) {
        const fieldMetadata = getFieldMetadata(rows[0][key], key)
        previewSchema[key] = fieldMetadata
        if (
          fieldMetadata.type === FieldType.JSON &&
          fieldMetadata.subtype === JsonFieldSubType.ARRAY
        ) {
          buildNestedSchema(nestedSchemaFields, key, rows[0][key])
        }
      }
    }
    return { previewSchema, nestedSchemaFields }
  }

  const inputs: QueryEvent = {
    appId: ctx.appId,
    queryVerb: query.queryVerb,
    fields: query.fields,
    parameters: enrichParameters(query),
    transformer: query.transformer,
    schema: query.schema,
    nullDefaultSupport: query.nullDefaultSupport,
    queryId,
    datasource,
    // have to pass down to the thread runner - can't put into context now
    environmentVariables: envVars,
    ctx: {
      // sanitise the user object to remove circular references
      user: sanitiseUserStructure(ctx.user),
      auth: { ...authConfigCtx },
    },
  }

  let queryResponse: QueryResponse
  try {
    queryResponse = await Runner.run<QueryResponse>(inputs)
  } catch (err: any) {
    ctx.throw(400, err)
  }

  const { rows, keys, info, extra } = queryResponse
  const { previewSchema, nestedSchemaFields } = getSchemaFields(rows, keys)

  const schema = mergePreviewSchema({
    previewSchema,
    existingSchema,
    firstRow: rows?.[0],
  })
  // remove configuration before sending event
  delete datasource.config
  ctx.body = {
    rows,
    nestedSchemaFields,
    schema,
    info,
    extra,
  }
}

async function execute(
  ctx: UserCtx<ExecuteQueryRequest, ExecuteV2QueryResponse | ExecuteV1QueryResponse>,
  opts = { rowsOnly: false, isAutomation: false }
) {
  assertDocumentIdType(ctx.params.queryId, DocumentType.QUERY)
  const db = context.getWorkspaceDB()

  const query = await db.get<Query>(ctx.params.queryId)
  const { datasource, envVars } = await getDatasource(query.datasourceId)

  let authConfigCtx = {}
  if (!opts.isAutomation) {
    authConfigCtx = getAuthConfig(ctx)
  }

  // call the relevant CRUD method on the integration class
  try {
    const inputs: QueryEvent = {
      appId: ctx.appId,
      datasource,
      queryVerb: query.queryVerb,
      fields: query.fields,
      pagination: ctx.request.body.pagination,
      parameters: enrichParameters(query, ctx.request.body.parameters),
      transformer: query.transformer,
      queryId: ctx.params.queryId,
      // have to pass down to the thread runner - can't put into context now
      environmentVariables: envVars,
      nullDefaultSupport: query.nullDefaultSupport,
      ctx: {
        // sanitise the user object to remove circular references
        user: sanitiseUserStructure(ctx.user),
        auth: { ...authConfigCtx },
      },
      schema: query.schema,
    }

    const runQuery = async () => {
      const response = await Runner.run<QueryResponse>(inputs)
      return response
    }
    const { rows, pagination, extra, info } =
      query.queryVerb === "read" || opts.isAutomation
        ? await Runner.run<QueryResponse>(inputs)
        : await runQuery()
    // remove the raw from execution incase transformer being used to hide data
    if (extra?.raw) {
      delete extra.raw
    }
    if (opts?.rowsOnly) {
      ctx.body = rows
    } else {
      ctx.body = { data: rows, pagination, ...extra, ...info }
    }
  } catch (err: any) {
    ctx.throw(400, err)
  }
}

export async function executeV1(ctx: UserCtx<ExecuteQueryRequest, ExecuteV1QueryResponse>) {
  return execute(ctx, { rowsOnly: true, isAutomation: false })
}

export async function executeV2(ctx: UserCtx<ExecuteQueryRequest, ExecuteV2QueryResponse>) {
  return execute(ctx, { rowsOnly: false, isAutomation: false })
}

export async function executeV2AsAutomation(
  ctx: UserCtx<ExecuteQueryRequest, ExecuteV2QueryResponse>
) {
  return execute(ctx, { rowsOnly: false, isAutomation: true })
}

const removeDynamicVariables = async (queryId: string) => {
  const db = context.getWorkspaceDB()
  const query = await db.get<Query>(queryId)
  if (query.datasourceId === WORKSPACE_API_CONFIG_ID) {
    const { datasource } = await sdk.workspaceApis.getWithEnvVars()
    const dynamicVariables = datasource.config?.dynamicVariables as any[]
    if (dynamicVariables) {
      datasource.config!.dynamicVariables = dynamicVariables.filter(
        (dv: any) => dv.queryId !== queryId
      )
      await sdk.workspaceApis.save((datasource.config || {}) as RestConfig)
      const variablesToDelete = dynamicVariables.filter((dv: any) => dv.queryId === queryId)
      await invalidateCachedVariable(variablesToDelete)
    }
    return
  }

  const datasource = await sdk.datasources.get(query.datasourceId)
  const dynamicVariables = datasource.config?.dynamicVariables as any[]

  if (dynamicVariables) {
    // delete dynamic variables from the datasource
    datasource.config!.dynamicVariables = dynamicVariables!.filter(
      (dv: any) => dv.queryId !== queryId
    )
    await db.put(datasource)

    // invalidate the deleted variables
    const variablesToDelete = dynamicVariables!.filter((dv: any) => dv.queryId === queryId)
    await invalidateCachedVariable(variablesToDelete)
  }
}

export async function destroy(ctx: UserCtx<void, DeleteQueryResponse>) {
  const db = context.getWorkspaceDB()
  const queryId = ctx.params.queryId as string
  assertDocumentIdType(queryId, DocumentType.QUERY)
  await removeDynamicVariables(queryId)
  await db.remove(ctx.params.queryId, ctx.params.revId)
  ctx.body = { message: `Query deleted.` }
}
