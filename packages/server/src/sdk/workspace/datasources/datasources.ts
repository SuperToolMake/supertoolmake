import { context, db as dbCore, HTTPError } from "@supertoolmake/backend-core"
import { helpers } from "@supertoolmake/shared-core"
import { findHBSBlocks, processObjectSync } from "@supertoolmake/string-templates"
import {
  type BasicRestAuthConfig,
  type BearerRestAuthConfig,
  type Datasource,
  DatasourceFieldType,
  INTERNAL_TABLE_SOURCE_ID,
  type Integration,
  type OAuth2RestAuthConfig,
  PASSWORD_REPLACEMENT,
  REST_AUTH_SECRET_FIELD,
  type RestAuthConfig,
  RestAuthType,
  type RestBasicAuthConfig,
  type RestBearerAuthConfig,
  type RestConfig,
  type Row,
  SourceName,
} from "@supertoolmake/types"
import cloneDeep from "lodash/fp/cloneDeep.js"
import isEqual from "lodash/isEqual.js"
import merge from "lodash/merge.js"
import {
  DocumentType,
  generateDatasourceID,
  getDatasourceParams,
  getTableParams,
} from "../../../db/utils"
import { getDefinition, getDefinitions, getIntegration } from "../../../integrations"
import { assertDocumentIdType } from "../../../utilities/documentId"
import sdk from "../../index"
import { getEnvironmentVariables } from "../../utils"

const ENV_VAR_PREFIX = "env."

export function addDatasourceFlags(datasource: Datasource) {
  datasource.isSQL = helpers.isSQL(datasource)
  datasource.usesEnvironmentVariables = datasourceUsesEnvironmentVariables(datasource)
  return datasource
}

export async function fetch(opts?: { enriched: boolean }): Promise<Datasource[]> {
  // Get internal tables
  const db = context.getWorkspaceDB()
  const internalTables = await db.allDocs(
    getTableParams(null, {
      include_docs: true,
    })
  )

  const internal = internalTables.rows.reduce((acc: any, row: Row) => {
    const sourceId = row.doc.sourceId || INTERNAL_TABLE_SOURCE_ID
    acc[sourceId] = acc[sourceId] || []
    acc[sourceId].push(row.doc)
    return acc
  }, {})

  // Get external datasources
  let datasources = (
    await db.allDocs<Datasource>(
      getDatasourceParams(null, {
        include_docs: true,
      })
    )
  ).rows.map((row) => row.doc!)

  const allDatasources: Datasource[] = await sdk.datasources.removeSecrets([...datasources])

  for (const datasource of allDatasources) {
    if (datasource.type === dbCore.BUDIBASE_DATASOURCE_TYPE) {
      datasource.entities = internal[datasource._id!]
    }
  }

  datasources = datasources.map((datasource) => addDatasourceFlags(datasource))
  if (opts?.enriched) {
    const promises = datasources.map((datasource) => enrichDatasourceWithValues(datasource))
    const enriched = (await Promise.all(promises)).map((result) => result.datasource)
    return [...enriched]
  } else {
    return [...datasources]
  }
}

export function areRESTVariablesValid(datasource: Datasource) {
  const restConfig = datasource.config as RestConfig
  const varNames: string[] = []
  if (restConfig.dynamicVariables) {
    for (const variable of restConfig.dynamicVariables) {
      if (varNames.includes(variable.name)) {
        return false
      }
      varNames.push(variable.name)
    }
  }
  if (restConfig.staticVariables) {
    for (const name of Object.keys(restConfig.staticVariables)) {
      if (varNames.includes(name)) {
        return false
      }
      varNames.push(name)
    }
  }
  return true
}

export function checkDatasourceTypes(schema: Integration, config: any) {
  for (const key of Object.keys(config)) {
    if (!schema.datasource?.[key]) {
      continue
    }
    const type = schema.datasource[key].type
    if (type === DatasourceFieldType.NUMBER && typeof config[key] === "string") {
      config[key] = parseFloat(config[key])
    }
  }
  return config
}

async function enrichDatasourceWithValues(
  datasource: Datasource,
  variables?: Record<string, string>
) {
  const cloned = cloneDeep(datasource)
  const env = variables ? variables : await getEnvironmentVariables()
  //Do not process entities, as we do not want to process formulas
  const { entities, ...clonedWithoutEntities } = cloned
  const processed = processObjectSync(
    clonedWithoutEntities,
    { env },
    { onlyFound: true }
  ) as Datasource
  processed.entities = entities
  const definition = await getDefinition(processed.source)
  if (definition) {
    processed.config = checkDatasourceTypes(definition, processed.config)
  }
  return {
    datasource: processed,
    envVars: env as Record<string, string>,
  }
}

export async function enrich(datasource: Datasource) {
  datasource = addDatasourceFlags(datasource)
  const { datasource: response } = await enrichDatasourceWithValues(datasource)
  return response
}

export async function get(datasourceId: string, opts?: { enriched: boolean }): Promise<Datasource> {
  assertDocumentIdType(datasourceId, DocumentType.DATASOURCE, DocumentType.DATASOURCE_PLUS)
  const appDb = context.getWorkspaceDB()
  let datasource = await appDb.get<Datasource>(datasourceId)
  datasource = addDatasourceFlags(datasource)
  if (opts?.enriched) {
    return (await enrichDatasourceWithValues(datasource)).datasource
  } else {
    return datasource
  }
}

export async function getWithEnvVars(datasourceId: string) {
  assertDocumentIdType(datasourceId, DocumentType.DATASOURCE, DocumentType.DATASOURCE_PLUS)
  const appDb = context.getWorkspaceDB()
  const datasource = await appDb.get<Datasource>(datasourceId)
  return enrichDatasourceWithValues(datasource)
}

function hasAuthConfigs(datasource: Datasource) {
  return datasource.source === SourceName.REST && datasource.config?.authConfigs
}

function useEnvVars(str: any) {
  if (typeof str !== "string") {
    return false
  }
  const blocks = findHBSBlocks(str)
  return blocks.find((block) => block.includes(ENV_VAR_PREFIX)) != null
}

function datasourceUsesEnvironmentVariables(datasource: Datasource): boolean {
  if (!datasource.config) {
    return false
  }

  const checkValue = (value: any): boolean => {
    if (typeof value === "string") {
      return useEnvVars(value)
    }
    if (typeof value === "object" && value !== null) {
      return Object.values(value).some(checkValue)
    }
    return false
  }

  return Object.values(datasource.config).some(checkValue)
}

export async function removeSecrets(datasources: Datasource[]) {
  const definitions = await getDefinitions()
  for (const datasource of datasources) {
    const schema = definitions[datasource.source]
    if (!schema) {
      continue
    }
    if (datasource.config) {
      // strip secrets from response, so they don't show in the network request
      if (datasource.config.auth) {
        delete datasource.config.auth
      }
      // specific to REST datasources, contains passwords
      if (hasAuthConfigs(datasource)) {
        const configs = datasource.config.authConfigs as RestAuthConfig[]
        for (const config of configs) {
          if (config.type === RestAuthType.BASIC) {
            const basic = config.config as RestBasicAuthConfig
            if (!useEnvVars(basic.password)) {
              basic.password = PASSWORD_REPLACEMENT
            }
          } else if (config.type === RestAuthType.BEARER) {
            const bearer = config.config as RestBearerAuthConfig
            if (!useEnvVars(bearer.token)) {
              bearer.token = PASSWORD_REPLACEMENT
            }
          } else if (config.type === RestAuthType.OAUTH2) {
            const oauth2 = config as OAuth2RestAuthConfig
            if (!useEnvVars(oauth2.clientSecret)) {
              oauth2.clientSecret = PASSWORD_REPLACEMENT
            }
          }
        }
      }
      // remove general passwords
      for (const key of Object.keys(datasource.config)) {
        const fieldType = schema.datasource?.[key]?.type
        if (
          (fieldType === DatasourceFieldType.PASSWORD ||
            fieldType === DatasourceFieldType.SENSITIVE_LONGFORM) &&
          !useEnvVars(datasource.config[key])
        ) {
          datasource.config[key] = PASSWORD_REPLACEMENT
        }
      }
    }
  }
  return datasources
}

export async function removeSecretSingle(datasource: Datasource) {
  return (await removeSecrets([datasource]))[0]
}

export async function mergeConfigs(update: Datasource, old: Datasource) {
  if (!(update.config && old.config)) {
    return update
  }
  // specific to REST datasources, fix the auth configs again if required
  if (hasAuthConfigs(update)) {
    const configs = update.config.authConfigs as RestAuthConfig[]
    const oldConfigs = (old.config?.authConfigs as RestAuthConfig[]) || []
    for (const config of configs) {
      const oldConfig = oldConfigs.find((old) => old._id === config._id)
      const field = REST_AUTH_SECRET_FIELD[config.type]
      if (!field) continue
      const isOAuth2 = config.type === RestAuthType.OAUTH2
      const cfg: any = isOAuth2 ? config : config.config
      let oldCfg: any
      if (oldConfig?.type === config.type) {
        oldCfg = isOAuth2
          ? oldConfig
          : (oldConfig as BasicRestAuthConfig | BearerRestAuthConfig).config
      }
      if (cfg[field] === PASSWORD_REPLACEMENT) {
        cfg[field] = oldCfg?.[field]
      }
    }
  }

  const submittedConfig = update.config
  if (
    !old.config.auth &&
    !Object.values(submittedConfig).some(
      (value) => value === PASSWORD_REPLACEMENT || useEnvVars(value)
    )
  ) {
    return update
  }

  const definition = await getDefinition(old.source)
  const credentialFields = Object.entries(definition?.datasource || {})
    .filter(
      ([, field]) =>
        field.type === DatasourceFieldType.PASSWORD ||
        field.type === DatasourceFieldType.SENSITIVE_LONGFORM
    )
    .map(([key]) => key)

  if (old.config.auth) {
    for (const key of credentialFields) {
      if (Object.hasOwn(old.config, key) && update.config[key] === undefined) {
        update.config[key] = PASSWORD_REPLACEMENT
      }
    }
    update.config = merge({}, old.config, update.config)
  }

  const usesBoundCredential = credentialFields.some((key) => useEnvVars(submittedConfig[key]))
  if (usesBoundCredential || Object.values(update.config).includes(PASSWORD_REPLACEMENT)) {
    const restoredConfig = { ...update.config }
    for (const [key, value] of Object.entries(restoredConfig)) {
      if (value !== PASSWORD_REPLACEMENT) {
        continue
      }
      if (Object.hasOwn(old.config, key)) {
        restoredConfig[key] = old.config[key]
      } else {
        delete restoredConfig[key]
      }
    }

    const storedSettings = { ...old.config }
    const updatedSettings = { ...restoredConfig }
    for (const [key, field] of Object.entries(definition?.datasource || {})) {
      if (field.type === DatasourceFieldType.NUMBER) {
        for (const settings of [storedSettings, updatedSettings]) {
          if (Number.isFinite(settings[key])) {
            settings[key] = String(settings[key])
          }
        }
      }
    }
    for (const key of credentialFields) {
      if (Object.hasOwn(update.config, key) && update.config[key] !== PASSWORD_REPLACEMENT) {
        delete storedSettings[key]
        delete updatedSettings[key]
      }
    }
    if (helpers.isSQL(old)) {
      delete storedSettings.staticVariables
      delete storedSettings.dynamicVariables
      delete updatedSettings.staticVariables
      delete updatedSettings.dynamicVariables
    }
    if ([SourceName.POSTGRES, SourceName.SQL_SERVER].includes(old.source)) {
      delete storedSettings.schema
      delete updatedSettings.schema
    }

    if (
      (update.source && update.source !== old.source) ||
      !isEqual(updatedSettings, storedSettings)
    ) {
      throw new HTTPError("Datasource settings cannot change while using stored credentials.", 400)
    }

    update.config = restoredConfig
  }

  return update
}

export async function getExternalDatasources(): Promise<Datasource[]> {
  const db = context.getWorkspaceDB()

  const dsResponse = await db.allDocs<Datasource>(
    getDatasourceParams(undefined, {
      include_docs: true,
    })
  )

  const externalDatasources = dsResponse.rows.map((r) => r.doc!)
  return externalDatasources.map((datasource) => addDatasourceFlags(datasource))
}

export async function save(
  datasource: Datasource,
  opts?: { fetchSchema?: boolean; tablesFilter?: string[] }
): Promise<{ datasource: Datasource; errors: Record<string, string> }> {
  // getIntegration throws an error if the integration is not found
  await getIntegration(datasource.source)

  const db = context.getWorkspaceDB()
  const plus = datasource.plus

  const fetchSchema = opts?.fetchSchema
  const tablesFilter = opts?.tablesFilter || []

  datasource = addDatasourceFlags({
    _id: generateDatasourceID({ plus }),
    ...datasource,
    type: plus ? DocumentType.DATASOURCE_PLUS : DocumentType.DATASOURCE,
  })

  let errors: Record<string, string> = {}
  if (fetchSchema) {
    const schema = await sdk.datasources.buildFilteredSchema(datasource, tablesFilter)
    datasource.entities = schema.tables
    setDefaultDisplayColumns(datasource)
    errors = schema.errors
  }

  const dbResp = await db.put(sdk.tables.populateExternalTableSchemas(datasource))
  datasource._rev = dbResp.rev

  return { datasource, errors }
}

/**
 * Make sure all datasource entities have a display name selected
 */
export function setDefaultDisplayColumns(datasource: Datasource) {
  for (const entity of Object.values(datasource.entities || {})) {
    if (entity.primaryDisplay) {
      continue
    }
    const notAutoColumn = Object.values(entity.schema).find((schema) => !schema.autocolumn)
    if (notAutoColumn) {
      entity.primaryDisplay = notAutoColumn.name
    }
  }
}
