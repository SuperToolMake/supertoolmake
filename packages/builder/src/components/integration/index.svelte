<script>
import { MSSQL, MySQL, PostgreSQL, StandardSQL } from "@codemirror/lang-sql"
import { Input, Label } from "@supertoolmake/bbui"
import { IntegrationTypes } from "@/constants/backend"
import Editor from "./QueryEditor.svelte"
import FieldsBuilder from "./QueryFieldsBuilder.svelte"

const QueryTypes = {
  SQL: "sql",
  JSON: "json",
  FIELDS: "fields",
}

const dialects = {
  [IntegrationTypes.MYSQL]: MySQL,
  [IntegrationTypes.POSTGRES]: PostgreSQL,
  [IntegrationTypes.SQL_SERVER]: MSSQL,
}

export let query
export let datasource
export let schema
export let editable = true
export let height = 500
export let noLabel = false
export let fill = false
export let editor = undefined

function updateQuery(value) {
  query.fields[schema.type] = value
}

$: urlDisplay =
  schema?.urlDisplay &&
  `${datasource.config?.url || ""}${
    datasource.config?.url && query.fields.path ? "/" : ""
  }${query.fields.path || ""}${query.fields.queryString ? `?${query.fields.queryString}` : ""}`

$: shouldDisplayJsonBox = schema?.type === QueryTypes.JSON
</script>

{#if schema}
  {#key query._id}
    {#if schema.type === QueryTypes.SQL}
      <Editor
        bind:this={editor}
        editorHeight={height}
        {fill}
        label={noLabel ? null : "Query"}
        mode="sql"
        dialect={dialects[datasource?.source] || StandardSQL}
        entities={datasource?.entities}
        onChange={updateQuery}
        readOnly={!editable}
        value={query.fields.sql}
        parameters={query.parameters}
      />
    {:else if shouldDisplayJsonBox}
      <Editor
        bind:this={editor}
        editorHeight={height}
        {fill}
        label={noLabel ? null : "Query"}
        mode="json"
        onChange={updateQuery}
        readOnly={!editable}
        value={query.fields.json}
        parameters={query.parameters}
      />
    {:else if schema.type === QueryTypes.FIELDS}
      <FieldsBuilder bind:fields={query.fields} {schema} {editable} />
      {#if schema.urlDisplay}
        <div class="url-row">
          <Label small>URL</Label>
          <Input thin outline disabled value={urlDisplay} />
        </div>
      {/if}
    {/if}
  {/key}
{/if}

<style>
  .url-row {
    display: grid;
    grid-template-columns: 20% 1fr;
    grid-gap: var(--spacing-l);
    align-items: center;
  }
</style>
