<script lang="ts">
import { Table } from "@supertoolmake/bbui"
import type { PreviewQueryResponse } from "@supertoolmake/types"

export let schema: PreviewQueryResponse["schema"]
export let rows: PreviewQueryResponse["rows"]
export let limit: number

// Saved schemas retain fields that older versions of the query returned.
$: visibleRows = rows.slice(0, limit)
$: columns = new Set(visibleRows.flatMap((row) => Object.keys(row ?? {})))
$: previewSchema = Object.fromEntries(
  Array.from(columns, (name) => [name, schema[name] || "string"])
)
</script>

<div class="table">
  <Table
    schema={previewSchema}
    data={visibleRows}
    compact
    allowClickRows={false}
    allowEditRows={false}
    allowEditColumns={false}
    autoSortColumns={false}
  />
  {#if rows.length > limit}
    <button class="show-more" type="button" on:click={() => (limit += 50)}
      >Load more</button
    >
  {/if}
</div>

<style>
  .table :global(.spectrum-Table-cell),
  .show-more {
    min-width: 100px;
  }

  .show-more {
    display: flex;
    padding: 16px;
    justify-content: center;
    width: 100%;
    box-sizing: border-box;
    color: var(--ink);
    font: inherit;
    cursor: pointer;
    transition: background-color 130ms ease-out;

    background-color: var(--spectrum-global-color-gray-50);
    border: 1px solid var(--spectrum-alias-border-color-mid);
    border-top: 0;
  }

  .show-more:hover {
    background-color: var(--spectrum-global-color-gray-100);
  }
</style>
