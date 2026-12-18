import { cache, context, csv, db as dbCore, HTTPError } from "@supertoolmake/backend-core"
import {
  canBeDisplayColumn,
  helpers,
  PROTECTED_EXTERNAL_COLUMNS,
  PROTECTED_INTERNAL_COLUMNS,
} from "@supertoolmake/shared-core"
import {
  type BulkImportRequest,
  type BulkImportResponse,
  type CsvToJsonRequest,
  type CsvToJsonResponse,
  type DeleteTableResponse,
  type Document,
  DocumentType,
  type FetchTablesResponse,
  FieldType,
  type FindTableResponse,
  type MigrateTableRequest,
  type MigrateTableResponse,
  type PublishTableRequest,
  type PublishTableResponse,
  type SaveTableRequest,
  type SaveTableResponse,
  SEPARATOR,
  type Table,
  TableSourceType,
  type UserCtx,
  type ValidateNewTableImportRequest,
  type ValidateTableImportRequest,
  type ValidateTableImportResponse,
} from "@supertoolmake/types"
import { cloneDeep } from "lodash"
import { isExternalTable, isSQL } from "../../../integrations/utils"
import sdk from "../../../sdk"
import { processTable } from "../../../sdk/workspace/tables/getters"
import { assertTableId } from "../../../utilities/documentId"
import { isRows, isSchema, validate as validateSchema } from "../../../utilities/schema"
import { builderSocket } from "../../../websockets"
import { publishWorkspaceInternal } from "../deploy"
import * as external from "./external"

function checkDefaultFields(table: Table) {
  for (const [key, field] of Object.entries(table.schema)) {
    if (!("default" in field) || field.default == null) {
      continue
    }
    if (helpers.schema.isRequired(field.constraints)) {
      throw new HTTPError(`Cannot make field "${key}" required, it has a default value.`, 400)
    }
  }
}

async function guardTable(table: Table, isCreate: boolean) {
  checkDefaultFields(table)

  if (table.primaryDisplay && !canBeDisplayColumn(table.schema[table.primaryDisplay]?.type)) {
    // Prevent throwing errors from existing badly configured tables. Only throw for new tables or if this setting is being updated
    if (
      isCreate ||
      (await sdk.tables.getTable(table._id!)).primaryDisplay !== table.primaryDisplay
    ) {
      throw new HTTPError(`Column "${table.primaryDisplay}" cannot be used as a display type.`, 400)
    }
  }
}

// covers both internal and external
export async function fetch(ctx: UserCtx<void, FetchTablesResponse>) {
  const internal = await sdk.tables.getAllInternalTables()

  const datasources = await sdk.datasources.getExternalDatasources()

  const external: Table[] = []
  for (const datasource of datasources) {
    const entities = datasource.entities
    if (entities) {
      for (const entity of Object.values(entities)) {
        external.push({
          ...(await processTable(entity)),
          sourceType: TableSourceType.EXTERNAL,
          sourceId: datasource._id!,
          sql: isSQL(datasource),
        })
      }
    }
  }

  const result: FetchTablesResponse = []
  for (const table of [...internal, ...external]) {
    result.push(table)
  }
  ctx.body = result
}

export async function find(ctx: UserCtx<void, FindTableResponse>) {
  const tableId = ctx.params.tableId
  const table = await sdk.tables.getTable(tableId)

  ctx.body = table
}

export async function save(ctx: UserCtx<SaveTableRequest, SaveTableResponse>) {
  const { rows, ...table } = ctx.request.body
  const renaming = ctx.request.body._rename

  const isCreate = !table._id
  if (table._id) {
    assertTableId(table._id)
  }

  await guardTable(table, isCreate)

  let savedTable: Table
  if (isCreate) {
    savedTable = await sdk.tables.create(table)
    savedTable = await processTable(savedTable)
  } else {
    const api = external
    const { table: updatedTable } = await api.updateTable(ctx, renaming)
    savedTable = updatedTable
    savedTable = await processTable(savedTable)
  }
  ctx.message = `Table ${table.name} saved successfully.`

  ctx.body = savedTable
  builderSocket?.emitTableUpdate(ctx, cloneDeep(savedTable))
}

export async function destroy(ctx: UserCtx<void, DeleteTableResponse>) {
  const tableId = ctx.params.tableId
  assertTableId(tableId)
  const deletedTable = await external.destroy(ctx)

  ctx.table = deletedTable
  ctx.body = { message: `Table ${tableId} deleted.` }
  builderSocket?.emitTableDeletion(ctx, deletedTable)
}

export async function bulkImport(ctx: UserCtx<BulkImportRequest, BulkImportResponse>) {
  await external.bulkImport(ctx)

  // right now we don't trigger anything for bulk import because it
  // can only be done in the builder, but in the future we may need to
  // think about events for bulk items

  ctx.body = { message: `Bulk rows created.` }
}

export async function csvToJson(ctx: UserCtx<CsvToJsonRequest, CsvToJsonResponse>) {
  const { csvString } = ctx.request.body

  const result = await csv.jsonFromCsvString(csvString)

  ctx.body = result
}

export async function validateNewTableImport(
  ctx: UserCtx<ValidateNewTableImportRequest, ValidateTableImportResponse>
) {
  const { rows, schema } = ctx.request.body

  if (isRows(rows) && isSchema(schema)) {
    ctx.body = validateSchema(rows, schema, PROTECTED_INTERNAL_COLUMNS)
  } else {
    ctx.status = 422
  }
}

export async function validateExistingTableImport(
  ctx: UserCtx<ValidateTableImportRequest, ValidateTableImportResponse>
) {
  const { rows, tableId } = ctx.request.body

  let schema = null

  let protectedColumnNames
  if (tableId) {
    const table = await sdk.tables.getTable(tableId)
    schema = table.schema

    if (!isExternalTable(table)) {
      schema._id = {
        name: "_id",
        type: FieldType.STRING,
      }
      protectedColumnNames = PROTECTED_INTERNAL_COLUMNS.filter((x) => x !== "_id")
    } else {
      protectedColumnNames = PROTECTED_EXTERNAL_COLUMNS
    }
  } else {
    ctx.status = 422
    return
  }

  if (tableId && isRows(rows) && isSchema(schema)) {
    ctx.body = validateSchema(rows, schema, protectedColumnNames)
  } else {
    ctx.status = 422
  }
}

export async function migrate(ctx: UserCtx<MigrateTableRequest, MigrateTableResponse>) {
  const { oldColumn, newColumn } = ctx.request.body
  const tableId = ctx.params.tableId as string
  const table = await sdk.tables.getTable(tableId)
  const result = await sdk.tables.migrate(table, oldColumn, newColumn)

  for (const table of result.tablesUpdated) {
    builderSocket?.emitTableUpdate(ctx, table, {
      includeOriginator: true,
    })
  }

  ctx.body = { message: `Column ${oldColumn} migrated.` }
}

export async function duplicate(ctx: UserCtx<void, SaveTableResponse>) {
  const tableId = ctx.params.tableId as string
  const table = await sdk.tables.getTable(tableId)

  if (isExternalTable(table)) {
    throw new HTTPError("Cannot duplicate external tables", 422)
  }

  const duplicatedTable = await sdk.tables.duplicate(table)

  ctx.message = `Table ${table.name} duplicated successfully.`
  ctx.body = duplicatedTable

  const processedTable = await processTable(duplicatedTable)
  builderSocket?.emitTableUpdate(ctx, cloneDeep(processedTable))
}

export async function publish(ctx: UserCtx<PublishTableRequest, PublishTableResponse>) {
  const tableId = ctx.params.tableId as string
  const table = await sdk.tables.getTable(tableId)

  if (!table) {
    ctx.throw(404, "Table not found")
  }

  if (isExternalTable(table)) {
    ctx.throw(400, "Publishing production data is only supported for internal tables")
  }

  const appId = context.getWorkspaceId()!
  const prodWorkspaceId = dbCore.getProdWorkspaceID(appId)
  const prodPublished = await sdk.workspaces.isWorkspacePublished(prodWorkspaceId)

  if (!prodPublished) {
    await publishWorkspaceInternal(ctx)
  }

  const replication = new dbCore.Replication({
    source: dbCore.getDevWorkspaceID(appId),
    target: prodWorkspaceId,
  })

  const filter = new Function(
    "doc",
    `
      var _id = doc && doc._id;
      var tableId = ${JSON.stringify(tableId)};
      var separator = ${JSON.stringify(SEPARATOR)};
      var tableSegment = separator + tableId + separator;
      var tableSuffix = separator + tableId;

      if (!_id || _id.indexOf("_design") === 0) {
        return false;
      }
      if (_id.indexOf(${JSON.stringify(DocumentType.AUTOMATION_LOG)}) === 0) {
        return false;
      }
      if (_id.indexOf(${JSON.stringify(DocumentType.WORKSPACE_METADATA)}) === 0) {
        return false;
      }
      return _id === tableId ||
        _id.lastIndexOf(tableSuffix) === _id.length - tableSuffix.length ||
        _id.indexOf(tableSegment) !== -1;
    `
  ) as (doc: Document) => boolean

  await replication.replicate({
    tablesToSync: undefined,
    filter,
  })

  const metadata = await sdk.workspaces.metadata.tryGet({
    production: true,
  })

  if (!metadata?._id) {
    ctx.throw(400, "Production workspace metadata missing. Please publish the workspace first.")
  }

  metadata.resourcesPublishedAt = {
    ...metadata.resourcesPublishedAt,
    [tableId]: new Date().toISOString(),
  }

  const prodDb = context.getProdWorkspaceDB()
  await prodDb.put(metadata)
  await cache.workspace.invalidateWorkspaceMetadata(prodWorkspaceId)

  ctx.body = {
    tableId,
    publishedAt: metadata.resourcesPublishedAt[tableId],
  }
}
