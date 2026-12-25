<script lang="ts">
import { Icon } from "@supertoolmake/bbui"
import type { JSONValue } from "@supertoolmake/types"
import { previewJSON } from "./jsonResults"

export let rows: JSONValue[]

$: preview = previewJSON(rows)
</script>

{#if preview.count < rows.length}
  <div class="notice" role="status">
    <Icon name="info" size="S" />
    <span>
      {#if !preview.count}
        The first row exceeds the 1 MB preview limit.
      {:else}
        Showing the first {preview.count} of {rows.length.toLocaleString()} rows.
        {#if preview.sizeLimited}The preview reached the 1 MB limit.{/if}
      {/if}
      The JSON download includes the full result.
    </span>
  </div>
{/if}
{#if preview.text}
  <pre>{preview.text}</pre>
{/if}

<style>
  .notice {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 16px;
    background: var(--background);
    border-bottom: var(--rule);
    font-size: 13px;
    color: var(--grey-7);
  }
  pre {
    font: 13px/1.5 var(--font-mono);
    color: var(--ink);
    padding: 12px 16px;
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
