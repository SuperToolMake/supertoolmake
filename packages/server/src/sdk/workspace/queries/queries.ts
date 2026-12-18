import { context, HTTPError } from "@supertoolmake/backend-core"
import { isQueryId } from "@supertoolmake/shared-core"
import { processJsonStringSync, processStringSync } from "@supertoolmake/string-templates"
import type { JSONValue, Query, QuerySchema } from "@supertoolmake/types"
import { BaseQueryVerbs } from "../../../constants"
import { getQueryParams, isProdWorkspaceID } from "../../../db/utils"
import { getEnvironmentVariables } from "../../utils"

export interface EnrichContextOpts {
  escapeNewlines?: boolean
}

interface EnrichJsonOptions extends Required<EnrichContextOpts> {
  preserveNullValues: boolean
}

const DEFAULT_ENRICH_CONTEXT_OPTS: Required<EnrichContextOpts> = {
  escapeNewlines: true,
}

const JSON_TEMPLATE_FIELDS = new Set(["json", "customData", "requestBody", "delete", "row", "rows"])
type EnrichableRecord = Record<string, JSONValue | undefined>

const processTemplateString = (
  value: string,
  parameters: object,
  options: Required<EnrichContextOpts>
) => {
  return processStringSync(value, parameters, {
    noEscaping: true,
    noHelpers: true,
    escapeNewlines: options.escapeNewlines,
  })
}

const enrichJsonTemplate = (template: string, parameters: object, options: EnrichJsonOptions) =>
  enrichJsonValue(
    processJsonStringSync(template, parameters, {
      noEscaping: true,
      noHelpers: true,
      escapeNewlines: options.escapeNewlines,
    }) as JSONValue,
    parameters,
    options
  )

const setJsonKey = (target: Record<string, JSONValue>, key: string, value: JSONValue) => {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  })
}

const enrichJsonValue = (
  value: JSONValue,
  parameters: object,
  options: EnrichJsonOptions
): JSONValue => {
  if (Array.isArray(value)) {
    return value.map((item) => enrichJsonValue(item, parameters, options))
  }

  if (value === null || typeof value !== "object") {
    return typeof value === "string" ? processTemplateString(value, parameters, options) : value
  }

  const enrichedQuery: Record<string, JSONValue> = {}
  for (const key of Object.keys(value)) {
    const fieldValue = value[key]
    if (fieldValue === undefined || (fieldValue === null && !options.preserveNullValues)) {
      continue
    }
    const enrichedKey = processTemplateString(key, parameters, options)
    setJsonKey(enrichedQuery, enrichedKey, enrichJsonValue(fieldValue, parameters, options))
  }
  return enrichedQuery
}

const enrichContextObject = async (
  fields: EnrichableRecord,
  parameters: object,
  options: Required<EnrichContextOpts>
): Promise<Record<string, JSONValue>> => {
  const enrichedQuery: Record<string, JSONValue> = {}
  for (const key of Object.keys(fields)) {
    const fieldValue = fields[key]
    if (fieldValue == null) {
      continue
    }
    const enrichedKey = processTemplateString(key, parameters, options)
    const isJsonField = JSON_TEMPLATE_FIELDS.has(enrichedKey)
    const jsonOptions: EnrichJsonOptions = { ...options, preserveNullValues: isJsonField }
    if (typeof fieldValue === "string") {
      setJsonKey(
        enrichedQuery,
        enrichedKey,
        isJsonField
          ? enrichJsonTemplate(fieldValue, parameters, jsonOptions)
          : processTemplateString(fieldValue, parameters, options)
      )
    } else {
      setJsonKey(enrichedQuery, enrichedKey, enrichJsonValue(fieldValue, parameters, jsonOptions))
    }
  }
  return enrichedQuery
}

const isBlankJsonField = (value: any) => typeof value === "string" && value.trim() === ""

function updateSchema(query: Query): Query {
  if (!query.schema) {
    return query
  }
  const schema: Record<string, QuerySchema> = {}
  for (const key of Object.keys(query.schema)) {
    if (typeof query.schema[key] === "string") {
      schema[key] = { type: query.schema[key] as string, name: key }
    } else {
      schema[key] = query.schema[key] as QuerySchema
    }
  }
  query.schema = schema
  return query
}

function updateSchemas(queries: Query[]): Query[] {
  return queries.map((query) => updateSchema(query))
}

// simple function to append "readable" to all read queries
function enrichQueries(input: any) {
  const wasArray = Array.isArray(input)
  const queries = wasArray ? input : [input]
  for (const query of queries) {
    if (query.queryVerb === BaseQueryVerbs.READ) {
      query.readable = true
    }
  }
  return wasArray ? queries : queries[0]
}

export async function find(queryId: string) {
  if (!isQueryId(queryId)) {
    throw new HTTPError("Query not found", 404)
  }
  const db = context.getWorkspaceDB()
  const workspaceId = context.getWorkspaceId()
  const query = enrichQueries(await db.get(queryId))
  // remove properties that could be dangerous in real app
  if (isProdWorkspaceID(workspaceId)) {
    delete query.fields
    delete query.parameters
  }
  return updateSchema(query)
}

export async function fetch(opts: { enrich: boolean } = { enrich: true }) {
  const db = context.getWorkspaceDB()

  const body = await db.allDocs(
    getQueryParams(null, {
      include_docs: true,
    })
  )

  let queries = body.rows.map((row: any) => row.doc)
  if (opts.enrich) {
    queries = await enrichQueries(queries)
  }
  return updateSchemas(queries)
}

export async function enrichArrayContext(
  fields: any[],
  inputs = {},
  opts: EnrichContextOpts = {}
): Promise<any[]> {
  const map: Record<string, any> = {}
  for (const index in fields) {
    map[index] = fields[index]
  }
  const output = await enrichContext(map, inputs, opts)
  const outputArray: any[] = []
  for (const [key, value] of Object.entries(output)) {
    outputArray[parseInt(key)] = value
  }
  return outputArray
}

export async function enrichContext(
  fields: Record<string, any>,
  inputs = {},
  opts: EnrichContextOpts = {}
): Promise<Record<string, any>> {
  const options: Required<EnrichContextOpts> = {
    ...DEFAULT_ENRICH_CONTEXT_OPTS,
    ...opts,
  }
  if (!fields || !inputs) {
    return {}
  }
  if (Array.isArray(fields)) {
    return enrichArrayContext(fields, inputs, options)
  }
  const env = await getEnvironmentVariables()
  const parameters = { ...inputs, env }
  const enrichedQuery = await enrichContextObject(fields, parameters, options)
  for (const key of ["json", "customData", "requestBody"]) {
    if (!Object.hasOwn(enrichedQuery, key) || isBlankJsonField(enrichedQuery[key])) {
      continue
    }
    try {
      const json = [enrichedQuery.json, enrichedQuery.customData, enrichedQuery.requestBody].find(
        (v) => v !== undefined && !(typeof v === "string" && v.trim() === "")
      )
      enrichedQuery.json = typeof json === "string" ? JSON.parse(json) : json
    } catch (_err) {
      // no json found, ignore
    }
    delete enrichedQuery.customData
  }
  return enrichedQuery
}
