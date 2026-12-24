<script>
import { Input, Label, Layout } from "@supertoolmake/bbui"
import { capitalise } from "@/helpers"
import KeyValueBuilder from "./KeyValueBuilder.svelte"
import Editor from "./QueryEditor.svelte"

export let fields = {}
export let schema
export let editable

function getDisplayName(field) {
  let name
  if (schema.fields[field]?.display) {
    name = schema.fields[field]?.display
  } else {
    name = field
  }
  return capitalise(name)
}

$: schemaKeys = Object.keys(schema?.fields || {})
</script>

<form on:submit|preventDefault>
  <Layout noPadding gap="S">
    {#each schemaKeys as field}
      {#if schema.fields[field]?.type === "object"}
        <Label small>{getDisplayName(field)}</Label>
        <KeyValueBuilder
          name={getDisplayName(field)}
          readOnly={!editable}
          bind:object={fields[field]}
        />
      {:else if schema.fields[field]?.type === "json"}
        <div>
          <Label extraSmall grey>{getDisplayName(field)}</Label>
          <Editor
            mode="json"
            onChange={value => (fields[field] = value)}
            readOnly={!editable}
            value={fields[field]}
          />
        </div>
      {:else}
        <div class="horizontal">
          <Label small>{getDisplayName(field)}</Label>
          <Input
            placeholder="Enter {getDisplayName(field)}"
            outline
            disabled={!editable}
            type={schema.fields[field]?.type}
            required={schema.fields[field]?.required}
            bind:value={fields[field]}
          />
        </div>
      {/if}
    {/each}
  </Layout>
</form>
{#if schema.customisable}
  <Editor
    label="Query"
    mode="json"
    onChange={value => (fields.customData = value)}
    readOnly={!editable}
    value={fields.customData}
  />
{/if}

<style>
  .horizontal {
    display: grid;
    grid-template-columns: 20% 1fr;
    grid-gap: var(--spacing-l);
    align-items: center;
  }
</style>
