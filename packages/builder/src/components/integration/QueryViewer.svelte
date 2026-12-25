<script lang="ts">
import { Checkbox, Input, notifications, Select } from "@supertoolmake/bbui"
import { Utils } from "@supertoolmake/frontend-core"
import { goto as gotoStore } from "@roxi/routify"
import { cloneDeep } from "lodash/fp"
import IntegrationQueryEditor from "@/components/integration/index.svelte"
import BindingBuilder from "@/components/integration/QueryViewerBindingBuilder.svelte"
import { capitalise } from "@/helpers"
import { getErrorMessage } from "@/helpers/errors"
import { queryDatasources, integrations, queries } from "@/stores/builder"
import ExtraQueryConfig from "./ExtraQueryConfig.svelte"
import QueryEditor from "./QueryEditor.svelte"
import SchemaPanel from "./QueryViewerSidePanel/SchemaPanel.svelte"
import QueryWorkspace from "./QueryWorkspace.svelte"
import type {
  Datasource,
  Integration,
  PreviewQueryResponse,
  Query,
  QuerySchema,
  PaginationConfig,
} from "@supertoolmake/types"

export let query: Query
$: goto = $gotoStore

let queryHash = ""
let schemaHash = ""

let saving = false
let modified = false

let newQuery: Query
let queryEditor: QueryEditor | undefined
let workspace: QueryWorkspace

let datasource: Datasource
let integration: Integration
let schemaType: string

let schema: Record<string, QuerySchema | string> = {}
let nestedSchemaFields: Record<string, Record<string, string | QuerySchema>> = {}

let pagination: PaginationConfig | undefined

const parseQuery = (query: Query) => {
  if (
    query._id &&
    query._id === newQuery?._id &&
    (saving || modified || query._rev === newQuery._rev)
  ) {
    return
  }
  modified = false
  const foundDatasource = $queryDatasources.byId.get(query.datasourceId)
  if (!foundDatasource) {
    return
  }
  datasource = foundDatasource

  const matchingIntegration = $integrations[datasource.source]
  if (!matchingIntegration) {
    return
  }
  integration = matchingIntegration
  schemaType = integration.query[query.queryVerb].type

  newQuery = cloneDeep(query)
  nestedSchemaFields = newQuery.nestedSchemaFields || {}
  schema = newQuery.schema
  // Set the location where the query code will be written to an empty string so that it doesn't
  // get changed from undefined -> "" by the input, breaking our unsaved changes checks
  ;(newQuery.fields as Record<string, unknown>)[schemaType] ??= ""

  // Initialize pagination for SQL Read queries
  if (newQuery.queryVerb === "read" && schemaType === "sql") {
    if (!newQuery.fields.pagination) {
      newQuery.fields.pagination = {
        enabled: false,
        offsetBinding: "offset",
        limitBinding: "limit",
      }
    }
    pagination = newQuery.fields.pagination
  } else {
    pagination = undefined
  }

  queryHash = JSON.stringify(newQuery)
  schemaHash = JSON.stringify(schema)
}

const checkIsModified = (newQuery: Query) => {
  const newQueryHash = JSON.stringify(newQuery)
  const newSchemaHash = JSON.stringify(schema)
  modified = newQueryHash !== queryHash || newSchemaHash !== schemaHash

  return modified
}

const handleResult = (response: PreviewQueryResponse) => {
  if (response.rows.length) {
    nestedSchemaFields = response.nestedSchemaFields
    schema = response.schema
    checkIsModified(newQuery)
  }
}

async function saveQuery() {
  try {
    saving = true
    const submitted = cloneDeep(newQuery)
    const submittedSchema = cloneDeep(schema)
    const response = await queries.save(submitted.datasourceId, {
      ...submitted,
      schema: submittedSchema,
      nestedSchemaFields: cloneDeep(nestedSchemaFields),
    })

    const { _id, _rev } = response
    newQuery._id = _id
    newQuery._rev = _rev
    queryHash = JSON.stringify({ ...submitted, _id, _rev })
    schemaHash = JSON.stringify(submittedSchema)
    checkIsModified(newQuery)
    notifications.success("Query saved successfully")
    if (!query._id && _id && !modified) {
      workspace.preservePreview(_id)
      goto("../../../[queryId]", { queryId: _id })
    }
  } catch (error) {
    notifications.error(getErrorMessage(error) || "Error saving query")
  } finally {
    saving = false
  }
}

function resetDependentFields() {
  if (newQuery.fields.extra) {
    newQuery.fields.extra = {}
  }
}

function handleQueryVerbChange() {
  resetDependentFields()
  schemaType = integration.query[newQuery.queryVerb].type

  if (newQuery.queryVerb === "read" && schemaType === "sql") {
    if (!newQuery.fields.pagination) {
      newQuery.fields.pagination = {
        enabled: false,
        offsetBinding: "offset",
        limitBinding: "limit",
      }
    }
    pagination = newQuery.fields.pagination
  } else {
    pagination = undefined
  }
}

const setPaginationField = (field: string, value: unknown) => {
  if (!newQuery.fields.pagination) {
    newQuery.fields.pagination = {
      enabled: false,
      offsetBinding: "offset",
      limitBinding: "limit",
    }
  }
  const newPagination = {
    ...newQuery.fields.pagination,
    [field]: value,
  }
  // Reassign the parent fields object to trigger Svelte reactivity
  newQuery.fields = {
    ...newQuery.fields,
    pagination: newPagination,
  }
  pagination = newQuery.fields.pagination
}

function populateExtraQuery(extraQueryFields: Query["fields"]["extra"]) {
  newQuery.fields.extra = extraQueryFields
}

const handleSchemaChange = (newSchema?: Record<string, QuerySchema | string>) => {
  if (newSchema) {
    schema = newSchema
    checkIsModified(newQuery)
  }
}

$: parseQuery(query)
$: queryVerbs = Object.keys(integration.query).sort(
  (a, b) => Number(b === "read") - Number(a === "read")
)
$: tabs = [
  ...(schemaType === "sql" ? [] : ["Config"]),
  "Query",
  "Bindings",
  ...(pagination && newQuery.queryVerb === "read" ? ["Pagination"] : []),
  "Transformer",
]

const debouncedCheckIsModified = Utils.debounce(checkIsModified, 100)

$: debouncedCheckIsModified(newQuery)
</script>

{#key query._id || query.datasourceId}
  <QueryWorkspace
    bind:this={workspace}
    query={{ ...newQuery, schema }}
    {tabs}
    {saving}
    save={saveQuery}
    focusQuery={queryEditor?.focus}
    canSave={modified}
    onRename={name => (newQuery.name = name)}
    onResult={handleResult}
    let:tab
  >
    <svelte:fragment slot="verb">
      <Select
        bind:value={newQuery.queryVerb}
        on:change={handleQueryVerbChange}
        autoWidth
        quiet
        bordered={false}
        size="S"
        placeholder={false}
        options={queryVerbs}
        getOptionLabel={verb =>
          integration.query[verb]?.displayName || capitalise(verb)}
      />
    </svelte:fragment>
    {#if tab === "Query"}
      <IntegrationQueryEditor
        bind:editor={queryEditor}
        noLabel
        {datasource}
        bind:query={newQuery}
        fill
        schema={integration.query[newQuery.queryVerb]}
      />
    {:else if tab === "Config"}
      {#if integration?.extra && newQuery.queryVerb}
        <div class="extraQueryConfig">
          <ExtraQueryConfig
            query={newQuery}
            {populateExtraQuery}
            config={integration.extra}
          />
        </div>
      {/if}
    {:else if tab === "Bindings"}
      <div class="settings">
        <BindingBuilder
          queryBindings={newQuery.parameters}
          onChange={(bindings: { name: string; value: string }[]) => {
            newQuery.parameters = bindings.map(({ name, value }) => ({
              name,
              default: value,
            }))
          }}
        />
      </div>
    {:else if tab === "Pagination" && pagination}
      <div class="settings">
        <div class="pagination">
          {#key pagination.enabled}
            <Checkbox
              text="Enable pagination"
              bind:value={pagination.enabled}
              on:change={e => setPaginationField("enabled", e.detail)}
            />
          {/key}
          {#if pagination.enabled}
            <div class="pagination-inputs">
              <Input
                label="Offset binding name"
                placeholder="e.g., offset"
                value={pagination.offsetBinding}
                on:change={e => setPaginationField("offsetBinding", e.detail)}
              />
              <Input
                label="Limit binding name"
                placeholder="e.g., limit"
                value={pagination.limitBinding}
                on:change={e => setPaginationField("limitBinding", e.detail)}
              />
            </div>
          {/if}
        </div>
      </div>
    {:else if tab === "Transformer"}
      <QueryEditor
        mode="js"
        fill
        value={newQuery.transformer || ""}
        onChange={(value: string) => (newQuery.transformer = value)}
      />
    {/if}
    <svelte:fragment slot="result">
      <SchemaPanel {schema} onSchemaChange={handleSchemaChange} />
    </svelte:fragment>
  </QueryWorkspace>
{/key}

<style>
  .settings,
  .extraQueryConfig {
    max-width: 800px;
  }
  .pagination {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-m);
  }
  .pagination-inputs {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: var(--spacing-m);
  }
</style>
