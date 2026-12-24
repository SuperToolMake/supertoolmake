<script>
import { Body, Input, Layout, notifications, Select } from "@supertoolmake/bbui"
import { goto as gotoStore, params } from "@roxi/routify"
import { cloneDeep } from "lodash/fp"
import { onMount } from "svelte"
import { EditorModes } from "@/components/common/CodeEditor"
import CodeEditor from "@/components/common/CodeEditor/CodeEditor.svelte"
import KeyValueBuilder from "@/components/integration/KeyValueBuilder.svelte"
import {
  PaginationLocations,
  PaginationTypes,
  RawRestBodyTypes,
  SchemaTypeOptionsExpanded,
} from "@/constants/backend"
import {
  getRestBindings,
  readableToRuntimeBinding,
  readableToRuntimeMap,
  runtimeToReadableMap,
  toBindingsArray,
} from "@/dataBinding"
import { capitalise } from "@/helpers"
import restUtils, { customQueryIconColor } from "@/helpers/data/utils"
import { datasources, integrations, queries, workspaceApis } from "@/stores/builder"
import { WORKSPACE_API_CONFIG_ID } from "@supertoolmake/types"
import QueryWorkspace from "./QueryWorkspace.svelte"
import DynamicVariableModal from "./DynamicVariableModal.svelte"
import {
  getBindingContext,
  getDefaultRestAuthConfig,
  keyValueArrayToRecord,
  prettifyQueryRequestBody,
} from "./query"
import RestBodyInput from "./RestBodyInput.svelte"
import AuthPicker from "./rest/AuthPicker.svelte"

$: goto = $gotoStore
$params

export let queryId

let editingUrl
let urlField
let query, datasource
let workspace
let breakQs = {},
  requestBindings = {}
let response, schema, enabledHeaders
let dynamicVariables = {},
  addVariableModal,
  varBinding,
  globalDynamicBindings = {}
let restBindings = getRestBindings()
let nestedSchemaFields = {}
let saving = false
let mounted = false
let defaultAuthApplied = false
let defaultAuthKey
let lastSyncedQueryId
let lastSyncedQueryName

function getSelectedQuery() {
  return cloneDeep(
    $queries.list.find((q) => q._id === queryId) || {
      datasourceId: $params.datasourceId || WORKSPACE_API_CONFIG_ID,
      parameters: [],
      fields: {
        // only init the objects, everything else is optional strings
        disabledHeaders: {},
        headers: {},
      },
      queryVerb: "read",
    }
  )
}

const mergeSharedConfig = (legacyDatasource, sharedDatasource) => {
  if (!legacyDatasource) {
    return sharedDatasource
  }
  const { url: _sharedUrl, ...sharedConfig } = sharedDatasource.config || {}
  const datasourceConfig = legacyDatasource.config || {}
  const datasourceAuthIds = new Set((datasourceConfig.authConfigs || []).map((auth) => auth._id))
  return {
    ...legacyDatasource,
    config: {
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
        ...(sharedConfig.authConfigs || []).filter((auth) => !datasourceAuthIds.has(auth._id)),
        ...(datasourceConfig.authConfigs || []),
      ],
    },
  }
}

const cleanUrl = (inputUrl) =>
  url
    ?.replace(/(https)|(http)|[{}:]/g, "")
    ?.replaceAll(".", "_")
    ?.replaceAll("/", " ")
    ?.trim() || inputUrl

function checkQueryName(inputUrl = null) {
  if (query && (!query.name || query.flags?.urlName)) {
    query.flags ??= {}
    query.flags.urlName = true
    query.name = cleanUrl(inputUrl)
  }
}

function buildUrl(base, qsObj) {
  if (!base) {
    return base
  }
  let qs = restUtils.buildQueryString(runtimeToReadableMap(mergedBindings, qsObj))
  let newUrl = base
  if (base.includes("?")) {
    const split = base.split("?")
    newUrl = split[0]
  }
  return qs.length === 0 ? newUrl : `${newUrl}?${qs}`
}

function buildQuery({
  fromQuery,
  urlQueries,
  requestBindings,
  schema,
  nestedSchemaFields,
  enabledHeaders,
  mergedBindings,
}) {
  if (!fromQuery) {
    return
  }
  const newQuery = cloneDeep(fromQuery)
  const queryString = restUtils.buildQueryString(urlQueries)

  newQuery.parameters = restUtils.keyValueToQueryParameters(requestBindings)
  newQuery.fields.requestBody =
    typeof newQuery.fields.requestBody === "object"
      ? readableToRuntimeMap(mergedBindings, newQuery.fields.requestBody)
      : readableToRuntimeBinding(mergedBindings, newQuery.fields.requestBody)

  newQuery.fields.path = fromQuery.fields.path
  newQuery.fields.queryString = queryString
  newQuery.fields.disabledHeaders = restUtils.flipHeaderState(enabledHeaders)
  newQuery.schema = schema || {}
  newQuery.nestedSchemaFields = nestedSchemaFields || {}

  return newQuery
}

function onUpdateBody(requestBody) {
  if (query) {
    query.fields.requestBody = requestBody
  }
}

async function saveQuery(redirectIfNew = true) {
  const toSave = builtQuery
  saving = true
  try {
    const isNew = !query._rev
    const { _id } = await queries.save(toSave.datasourceId, toSave)
    if (dynamicVariables) {
      if (toSave.datasourceId === WORKSPACE_API_CONFIG_ID) {
        await workspaceApis.save({
          ...$workspaceApis.datasource.config,
          dynamicVariables: rebuildVariables(_id, $workspaceApis.datasource),
        })
      } else {
        datasource.config.dynamicVariables = rebuildVariables(_id)
        datasource = await datasources.save({
          integration: integrationInfo,
          datasource,
        })
      }
    }

    notifications.success(`Request saved successfully`)
    if (isNew && redirectIfNew) {
      isModified = false
      workspace.preservePreview(_id)
      goto(`/builder/workspace/apis/query/[queryId]`, {
        queryId: _id,
      })
      return { ok: true }
    }

    query = getSelectedQuery()
    query.fields.requestBody = prettifyQueryRequestBody(query, mergedBindings)

    // Force rebuilding original query
    originalQuery = null

    return { ok: true }
  } catch (e) {
    console.error("Error saving query:", e)
    notifications.error(`Error saving query: ${e?.message || e}`)
  } finally {
    saving = false
  }

  return { ok: false }
}

const validateQuery = () => {
  const forbiddenBindings = /{{\s?user(\.(\w|\$)*\s?|\s?)}}/g
  const bindingError = new Error("'user' is a protected binding and cannot be used")

  if (forbiddenBindings.test(url)) {
    throw bindingError
  }

  if (forbiddenBindings.test(query.fields.requestBody ?? "")) {
    throw bindingError
  }

  Object.values(requestBindings).forEach((bindingValue) => {
    if (forbiddenBindings.test(bindingValue)) {
      throw bindingError
    }
  })

  Object.values(query.fields.headers).forEach((headerValue) => {
    if (forbiddenBindings.test(headerValue)) {
      throw bindingError
    }
  })
}

const handleResult = (result) => {
  if (result.rows.length) {
    schema = result.schema
    nestedSchemaFields = result.nestedSchemaFields
  }
}

const buildAuthConfigs = (datasource) => {
  if (datasource?.config?.authConfigs) {
    return datasource.config.authConfigs.map((c) => ({
      label: c.name,
      value: c._id,
    }))
  }
  return []
}

// convert dynamic variables list to simple key/val object
const getDynamicVariables = (datasource, queryId, matchFn) => {
  const variablesList = datasource?.config?.dynamicVariables
  if (variablesList && variablesList.length > 0) {
    const filtered = queryId
      ? variablesList.filter((variable) => matchFn(variable, queryId))
      : variablesList
    return filtered.reduce((acc, next) => {
      acc[next.name] = next.value
      return acc
    }, {})
  }
  return {}
}

// convert dynamic variables object back to a list, enrich with query id
const rebuildVariables = (queryId, sourceDatasource = datasource) => {
  let variables = []
  if (dynamicVariables) {
    variables = Object.entries(dynamicVariables).map((entry) => {
      return {
        name: entry[0],
        value: entry[1],
        queryId,
      }
    })
  }

  let existing = sourceDatasource?.config?.dynamicVariables || []
  // remove existing query variables (for changes and deletions)
  existing = existing.filter((variable) => variable.queryId !== queryId)
  // re-add the new query variables
  return [...existing, ...variables]
}

const shouldShowVariables = (dynamicVariables, variablesReadOnly) => {
  return Boolean(
    dynamicVariables &&
      // show when editable or when read only and not empty
      (!variablesReadOnly || Object.keys(dynamicVariables).length > 0)
  )
}

const urlChanged = (evt) => {
  breakQs = {}
  const fullUrl = evt.detail
  editingUrl = undefined
  if (!fullUrl) {
    query.fields.path = ""
    return
  }

  const [basePath, qs] = fullUrl?.split("?") || []

  // Update the query fields path with just the base path
  if (query?.fields) {
    query.fields.path = basePath
  }

  // Parse query parameters
  if (qs && qs.length > 0) {
    const parts = qs.split("&")
    for (let part of parts) {
      const [key, value] = part.split("=")
      if (key) {
        breakQs[key] = value || ""
      }
    }
  }
}

$: staticVariables =
  mergeSharedConfig(
    query?.datasourceId === WORKSPACE_API_CONFIG_ID
      ? undefined
      : $datasources.list.find((ds) => ds._id === query?.datasourceId),
    $workspaceApis.datasource
  )?.config?.staticVariables || {}
$: if (query?._id && query._id !== lastSyncedQueryId) {
  lastSyncedQueryId = query._id
  lastSyncedQueryName = query.name
}
$: if (mounted && queryId && $queries.list && query) {
  const updatedQuery = $queries.list.find((q) => q._id === queryId)
  if (updatedQuery?._rev && updatedQuery._rev !== query._rev) {
    query._rev = updatedQuery._rev
  }
  if (
    updatedQuery &&
    lastSyncedQueryName !== undefined &&
    updatedQuery.name !== lastSyncedQueryName &&
    query.name === lastSyncedQueryName
  ) {
    query.name = updatedQuery.name
  }
  if (updatedQuery) {
    lastSyncedQueryName = updatedQuery.name
  }
}

$: customRequestBindings = toBindingsArray(requestBindings, "Binding", "Bindings")
$: globalDynamicRequestBindings = toBindingsArray(globalDynamicBindings, "Dynamic", "Dynamic")
$: dataSourceStaticBindings = toBindingsArray(
  staticVariables,
  "Datasource.Static",
  "Datasource Static"
)

$: mergedBindings = [
  ...dataSourceStaticBindings,
  ...restBindings,
  ...customRequestBindings,
  ...globalDynamicRequestBindings,
]

$: bindingPreviewContext = getBindingContext([
  requestBindings,
  globalDynamicBindings,
  dynamicVariables,
  staticVariables,
])

$: datasourceType = datasource?.source
$: integrationInfo = $integrations[datasourceType]
$: queryConfig = integrationInfo?.query
$: verbOptions = Object.keys(queryConfig || {}).map((verb) => {
  const label = queryConfig?.[verb]?.displayName || capitalise(verb)
  return {
    value: verb,
    label,
  }
})
$: url = buildUrl(query?.fields?.path, breakQs)
$: checkQueryName(url)
$: responseSuccess = response?.info?.code >= 200 && response?.info?.code < 400
$: isGet = query?.queryVerb === "read"
$: authConfigs = buildAuthConfigs(
  mergeSharedConfig(
    query?.datasourceId === WORKSPACE_API_CONFIG_ID
      ? undefined
      : $datasources.list.find((ds) => ds._id === query?.datasourceId),
    $workspaceApis.datasource
  )
)
$: schemaReadOnly = !responseSuccess
$: variablesReadOnly = !responseSuccess
$: showVariablesTab = shouldShowVariables(dynamicVariables, variablesReadOnly)
$: hasSchema = Object.keys(schema || {}).length !== 0

$: runtimeUrlQueries = readableToRuntimeMap(mergedBindings, breakQs)

$: builtQuery = buildQuery({
  fromQuery: query,
  urlQueries: runtimeUrlQueries,
  requestBindings,
  schema,
  nestedSchemaFields,
  enabledHeaders,
  mergedBindings,
})
$: originalQuery = mounted ? (originalQuery ?? cloneDeep(builtQuery)) : undefined
$: isModified = JSON.stringify(originalQuery) !== JSON.stringify(builtQuery)
$: prettyBody = query?.fields?.requestBody
  ? prettifyQueryRequestBody(query, mergedBindings)
  : undefined
$: {
  const key = query?._id || queryId || "new"
  if (key !== defaultAuthKey) {
    defaultAuthKey = key
    defaultAuthApplied = false
  }
}
$: if (!defaultAuthApplied && query && datasource && !queryId && !query._id) {
  const defaultAuth = getDefaultRestAuthConfig(datasource)
  if (defaultAuth && !query.fields?.authConfigId && !query.fields?.authConfigType) {
    query.fields.authConfigId = defaultAuth.authConfigId
    query.fields.authConfigType = defaultAuth.authConfigType
    defaultAuthApplied = true
  } else if (defaultAuth && (query.fields?.authConfigId || query.fields?.authConfigType)) {
    defaultAuthApplied = true
  }
}

const schemaMenuItems = [
  {
    text: "Create dynamic variable",
    onClick: (input) => {
      varBinding = `{{ data.0.[${input.name}] }}`
      addVariableModal.show()
    },
  },
]
const responseHeadersMenuItems = [
  {
    text: "Create dynamic variable",
    onClick: (input) => {
      varBinding = `{{ info.headers.[${input.name}] }}`
      addVariableModal.show()
    },
  },
]

onMount(async () => {
  query = getSelectedQuery()
  schema = query.schema
  nestedSchemaFields = query.nestedSchemaFields || {}

  try {
    // Clear any unsaved changes to the datasource
    await Promise.all([datasources.init(), workspaceApis.fetch()])
  } catch {
    notifications.error("Error getting datasources")
  }

  datasource = mergeSharedConfig(
    query?.datasourceId === WORKSPACE_API_CONFIG_ID
      ? undefined
      : $datasources.list.find((ds) => ds._id === query?.datasourceId),
    $workspaceApis.datasource
  )
  const datasourceUrl = datasource?.config.url
  const qs = query?.fields.queryString
  breakQs = restUtils.breakQueryString(encodeURI(qs ?? ""))
  breakQs = runtimeToReadableMap(mergedBindings, breakQs)

  const path = query.fields.path
  if (
    datasourceUrl &&
    !path?.startsWith("http") &&
    !path?.startsWith("{{") // don't substitute the datasource url when query starts with a variable e.g. the upgrade path
  ) {
    query.fields.path = `${datasource.config.url}/${path ? path : ""}`
  }
  requestBindings = restUtils.queryParametersToKeyValue(query.parameters)
  if (!query.fields.disabledHeaders) {
    query.fields.disabledHeaders = {}
  }
  // make sure the disabled headers are set (migration)
  for (let header of Object.keys(query.fields.headers)) {
    if (!query.fields.disabledHeaders[header]) {
      query.fields.disabledHeaders[header] = false
    }
  }
  enabledHeaders = restUtils.flipHeaderState(query.fields.disabledHeaders)
  if (query && !query.transformer) {
    query.transformer = "return data"
  }
  if (query && !query.flags) {
    query.flags = {
      urlName: false,
    }
  }
  if (query && !query.fields.bodyType) {
    if (query.fields.requestBody) {
      query.fields.bodyType = RawRestBodyTypes.JSON
    } else {
      query.fields.bodyType = RawRestBodyTypes.NONE
    }
  }
  if (query && !query.fields.pagination) {
    query.fields.pagination = {}
  }
  // if query doesn't have ID then its new - don't try to copy existing dynamic variables
  if (!queryId) {
    dynamicVariables = {}
    globalDynamicBindings = getDynamicVariables(datasource)
  } else {
    dynamicVariables = getDynamicVariables(
      datasource,
      query._id,
      (variable, queryId) => variable.queryId === queryId
    )
    globalDynamicBindings = getDynamicVariables(
      datasource,
      query._id,
      (variable, queryId) => variable.queryId !== queryId
    )
  }

  query.fields.requestBody = prettifyQueryRequestBody(query, mergedBindings)

  mounted = true
})
</script>

<DynamicVariableModal
  {datasource}
  {dynamicVariables}
  bind:binding={varBinding}
  bind:this={addVariableModal}
  onChange={() => saveQuery()}
/>
{#if query && queryConfig && mounted}
  <QueryWorkspace
    bind:this={workspace}
    bind:response
    rest
    query={builtQuery}
    tabs={[
      "Params",
      "Headers",
      "Body",
      "Bindings",
      "Pagination",
      "Transformer",
    ]}
    initialTab={isGet ? "Params" : "Body"}
    {saving}
    save={saveQuery}
    focusQuery={() => urlField.querySelector("input")?.focus()}
    canRun={!!(editingUrl ?? url)}
    canSave={isModified || (editingUrl !== undefined && editingUrl !== url)}
    onRename={name => {
      query.flags.urlName = false
      query.name = name
    }}
    saveHint={hasSchema ? "" : "Send the request first to generate a schema"}
    validate={validateQuery}
    onResult={handleResult}
    showVariables={showVariablesTab}
    let:tab
  >
    <div slot="request" class="url-block">
      <div class="verb" style:--method-color={customQueryIconColor(query.queryVerb)}>
        <Select
          bind:value={query.queryVerb}
          options={verbOptions}
          placeholder={false}
          tooltip="HTTP method"
        />
      </div>
      <div class="url" bind:this={urlField}>
        <Input
          on:input={event => (editingUrl = event.currentTarget.value)}
          on:blur={urlChanged}
          value={url}
          placeholder="https://example.com/endpoint"
        />
      </div>
      <div class="auth">
        <AuthPicker
          bind:authConfigId={query.fields.authConfigId}
          bind:authConfigType={query.fields.authConfigType}
          {authConfigs}
        />
      </div>
    </div>
    {#if tab === "Bindings"}
      <KeyValueBuilder
        bind:object={requestBindings}
        tooltip="Set the name of the binding which can be used in Handlebars statements throughout your query"
        name="binding"
        headings
        keyPlaceholder="Binding name"
        valuePlaceholder="Default"
        bindings={[
          ...dataSourceStaticBindings,
          ...restBindings,
          ...globalDynamicRequestBindings,
        ]}
        context={bindingPreviewContext}
      />
    {:else if tab === "Params"}
      {#key breakQs}
        <KeyValueBuilder
          name="param"
          defaults={breakQs}
          headings
          bindings={mergedBindings}
          context={bindingPreviewContext}
          onChange={entries => {
            breakQs = keyValueArrayToRecord(entries)
          }}
        />
      {/key}
    {:else if tab === "Headers"}
      <KeyValueBuilder
        bind:object={query.fields.headers}
        bind:activity={enabledHeaders}
        toggle
        name="header"
        headings
        bindings={mergedBindings}
        context={bindingPreviewContext}
      />
    {:else if tab === "Body"}
      <RestBodyInput
        bind:bodyType={query.fields.bodyType}
        requestBody={prettyBody}
        bindings={customRequestBindings}
        {isGet}
        onChange={onUpdateBody}
      />
    {:else if tab === "Pagination"}
      <div class="pagination">
        <Select
          label="Pagination type"
          bind:value={query.fields.pagination.type}
          options={PaginationTypes}
          placeholder="None"
        />
        {#if query.fields.pagination.type}
          <Select
            label="Pagination parameters location"
            bind:value={query.fields.pagination.location}
            options={PaginationLocations}
            placeholder="Choose where to send pagination parameters"
          />
          <Input
            label={query.fields.pagination.type === "page"
              ? "Page number parameter name "
              : "Request cursor parameter name"}
            bind:value={query.fields.pagination.pageParam}
          />
          <Input
            label={query.fields.pagination.type === "page"
              ? "Page size parameter name"
              : "Request limit parameter name"}
            bind:value={query.fields.pagination.sizeParam}
          />
          {#if query.fields.pagination.type === "cursor"}
            <Input
              label="Response body parameter name for cursor"
              bind:value={query.fields.pagination.responseParam}
            />
          {/if}
        {/if}
      </div>
    {:else if tab === "Transformer"}
      <div class="embed">
        <CodeEditor
          value={query.transformer}
          mode={EditorModes.JS}
          aiEnabled={false}
          on:change={e => (query.transformer = e.detail)}
        />
      </div>
    {/if}
    <svelte:fragment slot="result" let:resultTab>
      {#if resultTab === "Schema"}
        <KeyValueBuilder
          bind:object={schema}
          name="schema"
          headings
          options={SchemaTypeOptionsExpanded}
          menuItems={schemaMenuItems}
          showMenu={!schemaReadOnly}
          readOnly={schemaReadOnly}
          compare={(option, value) => option.type === value?.type}
        />
      {:else if resultTab === "Raw"}
        <pre>{response.extra?.raw || ""}</pre>
      {:else if resultTab === "Headers"}
        <KeyValueBuilder
          object={response.extra?.headers}
          readOnly
          menuItems={responseHeadersMenuItems}
          showMenu={true}
        />
      {:else if resultTab === "Dynamic Variables"}
        <Layout noPadding gap="S">
          <Body size="S">
            Create dynamic variables based on response body or headers from this
            query.
          </Body>
          <KeyValueBuilder
            bind:object={dynamicVariables}
            name="Variable"
            headings
            keyHeading="Name"
            keyPlaceholder="Variable name"
            valueHeading={`Value`}
            valuePlaceholder={`{{ value }}`}
            readOnly={variablesReadOnly}
          />
        </Layout>
      {/if}
    </svelte:fragment>
  </QueryWorkspace>
{/if}

<style>
  .url-block {
    display: flex;
    align-items: center;
    padding-bottom: 6px;
  }
  .url {
    flex: 1;
    min-width: 0;
  }
  .verb {
    width: 98px;
  }
  .verb :global(.spectrum-Picker) {
    border-radius: 6px 0 0 6px;
    border-color: var(--grey-4);
  }
  .verb :global(.picker-label-text) {
    color: var(--method-color);
    font-weight: 600;
  }
  :global(.spectrum--light) .verb :global(.picker-label-text) {
    color: color-mix(in srgb, var(--method-color) 54%, black);
  }
  .url :global(.spectrum-Textfield) {
    border-radius: 0 6px 6px 0;
    margin-left: -1px;
  }
  .verb:focus-within {
    z-index: 1;
  }
  .auth {
    margin-left: var(--spacing-s);
  }
  .auth :global(button) {
    max-width: 100%;
  }
  pre {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    margin: 0;
  }
  .pagination {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: var(--spacing-m);
  }
  .embed {
    height: 100%;
  }
  .embed :global(.cm-editor) {
    min-height: 160px;
    border: 1px solid var(--grey-3);
    border-radius: 6px;
  }
  @container (max-width: 550px) {
    .url-block {
      flex-wrap: wrap;
    }
    .auth {
      max-width: 100%;
    }
    .url {
      min-width: 150px;
    }
  }
</style>
