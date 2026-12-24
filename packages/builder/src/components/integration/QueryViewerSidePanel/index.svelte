<script lang="ts">
import { ActionButton, Icon, notifications } from "@supertoolmake/bbui"
import type { PreviewQueryResponse, Query } from "@supertoolmake/types"
import { onMount } from "svelte"
import { jsonFile } from "./jsonResults"
import JSONPanel from "./JSONPanel.svelte"
import PreviewPanel from "./PreviewPanel.svelte"

export let response: PreviewQueryResponse | undefined
export let schema: Query["schema"]
export let running: boolean
export let elapsed: number
export let previous: boolean
export let error: string
export let rest: boolean
export let shortcut: string
export let showVariables: boolean
export let collapsed = false
export let initialView: ResultView | undefined = undefined

interface ResultView {
  resultTab: string
  limit: number
  scrollTop: number
  scrollLeft: number
}

const initialLimit = 50
const primary = rest ? "JSON" : "Preview"
let resultTab = initialView?.resultTab ?? primary
let hadResponse = !!response
let limit = initialView?.limit ?? initialLimit
let output: HTMLDivElement
let downloading = false

async function downloadJSON() {
  downloading = true
  try {
    const file = await jsonFile(rows)
    const link = document.createElement("a")
    link.href = URL.createObjectURL(file)
    link.download = "query-results.json"
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  } catch {
    notifications.error("Could not download the query results.")
  } finally {
    downloading = false
  }
}

export function getView(): ResultView {
  return { resultTab, limit, scrollTop: output.scrollTop, scrollLeft: output.scrollLeft }
}

onMount(() => {
  if (initialView) {
    output.scrollTop = initialView.scrollTop
    output.scrollLeft = initialView.scrollLeft
  }
})

$: if (running) limit = initialLimit
$: rows = response?.rows || []
$: code = rest && response?.info?.code
$: failed = !!error || (code && code >= 400)
$: tabs = [
  primary,
  rest ? "Preview" : "JSON",
  "Schema",
  ...(rest && response ? ["Raw", "Headers"] : []),
  ...(showVariables ? ["Dynamic Variables"] : []),
]
$: if (response && !hadResponse) {
  resultTab = primary
  hadResponse = true
}
$: if (error) {
  resultTab = primary
  hadResponse = false
}
$: if (!tabs.includes(resultTab)) resultTab = primary
</script>

<section class="results" class:collapsed aria-label="Query results">
  <div class="toolbar">
    <div class="tabs" role="group" aria-label="Result view">
      {#each tabs as tab}
        <button
          aria-pressed={resultTab === tab}
          on:click={() => {
            resultTab = tab
            collapsed = false
          }}
        >
          {tab}
        </button>
      {/each}
    </div>
    <div class="status" role="status">
      {#if running}
        Running…
      {:else if error || response}
        {#if previous}<span>Previous run</span>{/if}
        <span class="outcome" class:failed>
          <Icon name={failed ? "warning-circle" : "check"} size="S" />
          {#if error}
            Failed
          {:else if code}
            HTTP {code}
          {:else}
            {rows.length} {rows.length === 1 ? "row" : "rows"}
          {/if}
        </span>
        {#if response && !error}
          <span>{response.info?.time || `${elapsed} ms`}</span>
          {#if rest && response.info?.size}
            <span>{response.info.size}</span>
          {/if}
        {/if}
      {/if}
    </div>
    {#if resultTab === "JSON" && response && !error && !running && !collapsed}
      <ActionButton
        quiet
        size="S"
        icon="download-simple"
        disabled={downloading}
        on:click={downloadJSON}
      >
        {downloading ? "Preparing…" : "Download JSON"}
      </ActionButton>
    {/if}
    <button
      class="toggle"
      aria-expanded={!collapsed}
      aria-label={collapsed ? "Show results" : "Collapse results"}
      title={collapsed ? "Show results" : "Collapse results"}
      on:click={() => (collapsed = !collapsed)}
    >
      <Icon name={collapsed ? "caret-up" : "caret-down"} size="M" />
    </button>
  </div>
  <div class="output" bind:this={output} inert={collapsed} aria-busy={running}>
    {#if running}
      <div class="empty">Waiting for results…</div>
    {:else if resultTab === "Schema" || resultTab === "Dynamic Variables"}
      <div class="fields"><slot {resultTab} /></div>
    {:else if error}
      <details open>
        <summary>Query failed</summary>
        <pre>{error}</pre>
      </details>
    {:else if !response}
      <div class="empty">
        <div class="prompt">
          <Icon name={rest ? "paper-plane-tilt" : "play"} size="L" />
          <span>{rest ? "Send a request to get started." : "Run your query to see results."}</span>
          <kbd>{shortcut}</kbd>
        </div>
      </div>
    {:else if resultTab === "Raw" || resultTab === "Headers"}
      <div class="fields"><slot {resultTab} /></div>
    {:else if !rows.length}
      <div class="empty">
        {rest ? "The response body was empty." : "No rows returned."}
      </div>
    {:else if resultTab === "JSON"}
      <JSONPanel {rows} />
    {:else}
      <PreviewPanel {schema} {rows} bind:limit />
    {/if}
  </div>
</section>

<style>
  .results {
    display: flex;
    flex-direction: column;
    flex: 1 0 auto;
    transition: flex-grow var(--results-motion);
    border: var(--rule);
    background: var(--background-alt);
    border-radius: 8px;
    overflow: hidden;
  }
  :global(.spectrum--light) .results {
    background: var(--background);
  }
  .collapsed {
    flex-grow: 0;
  }
  .toolbar,
  .tabs,
  .status,
  .outcome,
  button {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .toolbar {
    position: relative;
    flex: none;
    background: var(--background);
    border-bottom: var(--rule);
    padding: 0 10px 0 16px;
  }
  .tabs {
    gap: 20px;
    overflow-x: auto;
  }
  .status {
    margin-left: auto;
    color: var(--grey-7);
    white-space: nowrap;
    font-size: 12px;
  }
  .outcome {
    color: var(--spectrum-global-color-green-700);
    gap: 5px;
  }
  .failed,
  summary {
    color: var(--spectrum-global-color-red-600);
  }
  button {
    height: 44px;
    background: none;
    border: 0;
    border-bottom: 2px solid transparent;
    padding: 0;
    font: inherit;
    font-size: 13px;
    font-weight: 500;
    white-space: nowrap;
    color: var(--grey-7);
    cursor: pointer;
  }
  button:hover,
  button[aria-pressed="true"] {
    color: var(--ink);
  }
  button[aria-pressed="true"] {
    border-color: var(--query-keyword, var(--accent));
  }
  button:focus-visible {
    outline-offset: -2px;
  }
  .toggle {
    padding: 0 6px;
  }
  .collapsed .toggle::after {
    content: "";
    position: absolute;
    inset: 0;
  }
  .collapsed .tabs button {
    position: relative;
    z-index: 1;
  }
  .collapsed .toolbar:hover {
    background: var(--grey-2);
  }
  .output {
    /* Only the header contributes to the collapsed height. */
    contain: size;
    flex: 1;
    overflow: auto;
  }
  .empty {
    display: grid;
    place-items: center;
    color: var(--grey-6);
    height: 100%;
  }
  .prompt {
    color: var(--grey-7);
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 13px;
  }
  kbd {
    padding: 2px 5px;
    border: 1px solid var(--grey-3);
    border-radius: 4px;
    font: 12px var(--font-sans);
  }
  .fields,
  details {
    padding: 16px;
  }
  summary {
    cursor: pointer;
    font-weight: 600;
  }
  pre {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  @container (max-width: 750px) {
    .toolbar {
      flex-wrap: wrap;
      gap: 0 10px;
    }
    .tabs {
      gap: 12px;
    }
    .status {
      gap: 6px;
    }
    button {
      height: 34px;
    }
  }
</style>
