<script>
import { SchemaTypeOptionsExpanded } from "@/constants/backend"
import KeyValueBuilder from "../KeyValueBuilder.svelte"
import { keyValueArrayToRecord } from "../query"

export let schema
export let onSchemaChange = () => {}
</script>

{#key schema}
  <KeyValueBuilder
    onChange={entries => onSchemaChange(keyValueArrayToRecord(entries))}
    object={schema}
    name="field"
    headings
    options={SchemaTypeOptionsExpanded}
    compare={(option, value) => option.type === value?.type}
  />
{/key}
