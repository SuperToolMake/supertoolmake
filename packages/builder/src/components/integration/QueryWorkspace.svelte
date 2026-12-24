<script lang="ts">
import { Icon, Label } from "@supertoolmake/bbui"
import type { PreviewQueryResponse, Query } from "@supertoolmake/types"
import { ValidQueryNameRegex } from "@supertoolmake/shared-core"
import { getContext, onDestroy, tick } from "svelte"
import { getErrorMessage } from "@/helpers/errors"
import { queries } from "@/stores/builder"
import AccessLevelSelect from "./AccessLevelSelect.svelte"
import ConnectedQueryScreens from "./ConnectedQueryScreens.svelte"
import QueryResults from "./QueryViewerSidePanel/index.svelte"

export let query: Query
export let tabs: string[]
export let initialTab = tabs[0]
export let rest = false
export let saving = false
export let canRun = true
export let canSave: boolean
export let saveHint = ""
export let save: () => Promise<unknown>
export let validate: (() => void) | undefined = undefined
export let onRename: (name: string) => void
export let onResult: (response: PreviewQueryResponse) => void
export let showVariables = false
export let focusQuery: (() => void) | undefined = undefined

interface SavedPreview {
  queryId: string
  response?: PreviewQueryResponse
  elapsed: number
  error: string
  lastRequest?: string
  selected: string
  collapsed: boolean
  expanded: boolean
  view: ReturnType<QueryResults["getView"]>
}

// The first save opens a different route. Hand the preview to that editor only.
const transfer = getContext<{ pending?: SavedPreview } | undefined>("query-preview")
const pending = transfer?.pending
const restored = pending?.queryId === query._id ? pending : undefined
const initialView = restored?.view
if (transfer) transfer.pending = undefined

let selected = restored?.selected ?? initialTab
const splitKey = "query-editor-height-percent"
const limitSplit = (value: number) => Math.max(20, Math.min(80, value))
const shortcut = /Mac/.test(navigator.platform) ? "⌘ ↵" : "Ctrl ↵"
let split = limitSplit(Number(localStorage.getItem(splitKey)) || 54)
let workspace: HTMLDivElement
let stack: HTMLDivElement
let results: QueryResults
let expanded = restored?.expanded ?? false
let collapsed = restored?.collapsed ?? false
let running = false
let destroyed = false
export let response: PreviewQueryResponse | undefined = restored?.response
let error = restored?.error ?? ""
let elapsed = restored?.elapsed ?? 0
let lastRequest = restored?.lastRequest

export function preservePreview(queryId: string) {
  if (!transfer || (!response && !error)) return
  transfer.pending = {
    queryId,
    response,
    elapsed,
    error,
    lastRequest,
    selected,
    collapsed,
    expanded,
    view: results.getView(),
  }
}

$: invalidName = !rest && !ValidQueryNameRegex.test(query.name)

function focusNewName(input: HTMLInputElement) {
  if (!query._id) {
    input.focus()
    input.select()
  }
}

function handleNameKeyDown(event: KeyboardEvent) {
  if (query._id || !focusQuery || event.key !== "Tab") return
  if (event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return
  event.preventDefault()
  focusQuery()
}

$: if (!tabs.includes(selected)) selected = tabs[0]
$: request = JSON.stringify([query.queryVerb, query.fields, query.parameters, query.transformer])
$: previous = lastRequest !== undefined && request !== lastRequest
$: action = rest ? "Send" : "Run query"
$: busy = running || saving

onDestroy(() => {
  destroyed = true
})

async function run() {
  if (running || saving || !canRun) return
  // Binding controls commit their values on blur, including on keyboard runs.
  const focused = document.activeElement
  if (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) {
    focused.blur()
  }
  running = true
  await tick()
  try {
    if (destroyed || !canRun) return
    collapsed = false
    error = ""
    lastRequest = request
    validate?.()
    const start = performance.now()
    const result = await queries.preview(query)
    if (destroyed) return
    elapsed = Math.round(performance.now() - start)
    response = result
    onResult(result)
  } catch (err) {
    error = getErrorMessage(err) || "Query failed"
    response = undefined
  } finally {
    running = false
  }
}

function handleKeyDown(event: KeyboardEvent) {
  if (event.target !== document.body && !event.composedPath().includes(workspace)) return
  if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.defaultPrevented) {
    event.preventDefault()
    if (!event.repeat) run()
  }
}

function resize(event: PointerEvent) {
  if (
    !(event.currentTarget instanceof HTMLElement) ||
    !event.currentTarget.hasPointerCapture(event.pointerId)
  ) {
    return
  }
  const bounds = stack.getBoundingClientRect()
  split = limitSplit(((event.clientY - bounds.top - 10) / bounds.height) * 100)
}

function persistSplit() {
  localStorage.setItem(splitKey, String(split))
}

function resizeWithKeys(event: KeyboardEvent) {
  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return
  event.preventDefault()
  split = limitSplit(split + (event.key === "ArrowDown" ? 5 : -5))
  persistSplit()
}
</script>

<!-- Handle the run shortcut before CodeMirror uses it to insert a blank line. -->
<svelte:window on:keydown|capture={handleKeyDown} />
<div class="query-workspace" class:expanded bind:this={workspace}>
  <div class="workspace-inner">
    <div class="heading">
      <div class="title">
        <input
          class="query-name"
          aria-label="Query name"
          placeholder={rest ? "Untitled request" : "Untitled query"}
          value={query.name || ""}
          use:focusNewName
          on:keydown={handleNameKeyDown}
          on:input={event => onRename(event.currentTarget.value)}
          on:blur={event => {
            const value = event.currentTarget.value
            if (value !== value.trim()) onRename(value.trim())
          }}
          aria-invalid={invalidName}
        />
        {#if invalidName}
          <span class="invalid">Remove parentheses from the name</span>
        {/if}
        <slot name="verb" />
      </div>
      <div class="metadata">
        <Label>Access</Label>
        <AccessLevelSelect {query} label={undefined} />
        {#if query._id}
          <ConnectedQueryScreens sourceId={query._id} />
        {/if}
        <button
          class="expand"
          aria-label={expanded ? "Restore sidebar" : "Expand workspace"}
          title={expanded ? "Restore sidebar" : "Expand workspace"}
          aria-pressed={expanded}
          on:click={() => (expanded = !expanded)}
        >
          <Icon name={expanded ? "arrows-in" : "arrows-out"} size="M" />
        </button>
      </div>
    </div>
    <slot name="request" />
    <div class="toolbar">
      <div class="tabs" role="group" aria-label="Query settings">
        {#each tabs as tab}
          <button
            aria-pressed={selected === tab}
            on:click={() => (selected = tab)}
          >
            {tab}{tab === "Bindings" && query.parameters?.length
              ? ` (${query.parameters.length})`
              : ""}
          </button>
        {/each}
      </div>
      <div class="actions">
        <button
          class="run"
          class:muted={running || !canRun}
          disabled={busy || !canRun}
          on:click={run}
        >
          <Icon name="play" size="M" />
          {running ? "Running…" : action}
          <kbd>{shortcut}</kbd>
        </button>
        <button
          class="save"
          aria-busy={saving}
          title={saveHint}
          disabled={busy || !canSave || !query.name?.trim() || invalidName}
          on:click={() => save()}
        >
          <span class="save-icon">
            <Icon name={saving ? "circle-notch" : "floppy-disk"} size="S" hidden />
          </span>
          Save
        </button>
      </div>
    </div>
    <div
      class="stack"
      bind:this={stack}
      class:collapsed
      style:--split={split + "%"}
    >
      <div class="editor">
        {#if selected === "Bindings"}
          <p>
            Use <code>{`{{ ${query.parameters?.[0]?.name || "name"} }}`}</code>
            in your query. Test runs use the default value.
          </p>
        {/if}
        <slot tab={selected} />
      </div>
      <!-- A focusable separator supports arrow keys for resizing both panes. -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex a11y_no_noninteractive_element_interactions -->
      <div
        class="splitter"
        role="separator"
        aria-label="Editor height"
        aria-valuenow={Math.round(split)}
        aria-valuemin="20"
        aria-valuemax="80"
        tabindex="0"
        on:pointerdown={event =>
          event.currentTarget.setPointerCapture(event.pointerId)}
        on:pointermove={resize}
        on:lostpointercapture={persistSplit}
        on:keydown={resizeWithKeys}
      ></div>
      <QueryResults
        bind:this={results}
        {initialView}
        {shortcut}
        bind:collapsed
        {response}
        {running}
        {error}
        {elapsed}
        {previous}
        {rest}
        {showVariables}
        schema={query.schema}
        let:resultTab
      >
        <slot name="result" {resultTab} />
      </QueryResults>
    </div>
  </div>
</div>

<style>
  .query-workspace {
    position: absolute;
    inset: 0;
    overflow: auto;
    container-type: inline-size;
    --rule: 1px solid var(--grey-2);
    --accent: #76e4b4;
  }
  .workspace-inner {
    display: flex;
    flex-direction: column;
    margin: 0 auto;
    max-width: 1256px;
    height: 100%;
    min-height: 480px;
    padding: 12px 28px 20px;
    box-sizing: border-box;
  }
  :global(.spectrum--light) .query-workspace {
    --accent: var(--grey-7);
    --rule: 1px solid var(--grey-3);
  }
  .expanded .workspace-inner {
    max-width: none;
  }
  .heading,
  .title,
  .metadata,
  .toolbar,
  .actions,
  .tabs,
  button {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .heading,
  .toolbar {
    flex-wrap: wrap;
    justify-content: space-between;
  }
  .heading {
    padding-bottom: 12px;
    min-height: 40px;
  }
  .title {
    flex: 1 1 240px;
    min-width: 0;
    gap: 6px;
  }
  .title :global(.spectrum-Picker) {
    padding-inline: 10px;
    border: 0;
    border-radius: 999px;
    background: var(--grey-2);
  }
  .title :global(.spectrum-Picker:hover),
  .title :global(.spectrum-Picker.is-open) {
    background: var(--grey-3);
  }
  .invalid {
    color: var(--spectrum-global-color-red-600);
  }
  .query-name {
    background: transparent;
    color: var(--ink);
    line-height: 1.4;
    font-family: inherit;
    font-size: 18px;
    font-weight: 600;
    border: 1px solid transparent;
    border-radius: 5px;
    padding: 5px;
    margin-left: -6px;
    min-width: min(3ch, 100%);
    width: 340px;
    max-width: 100%;
    text-overflow: ellipsis;
  }
  @supports (field-sizing: content) {
    .query-name {
      field-sizing: content;
      width: auto;
    }
  }
  .query-name:hover,
  .query-name:focus {
    border-color: var(--grey-4);
    background: var(--background);
  }
  .query-name:focus {
    border-color: var(--grey-6);
    outline: 1px solid transparent;
  }
  .toolbar {
    border-bottom: var(--rule);
    margin-bottom: 12px;
    gap: 4px 16px;
  }
  .tabs {
    gap: 22px;
    overflow-x: auto;
  }
  button {
    background: none;
    border: 0;
    font: inherit;
    font-weight: 500;
    font-size: 13px;
    color: var(--grey-7);
    cursor: pointer;
    white-space: nowrap;
    padding: 0;
  }
  button:hover,
  .tabs button[aria-pressed="true"] {
    color: var(--ink);
  }
  button:focus-visible {
    outline: 2px solid var(--spectrum-global-color-blue-500);
    outline-offset: -2px;
  }
  .tabs button {
    height: 46px;
    border-bottom: 2px solid transparent;
  }
  .tabs button[aria-pressed="true"] {
    border-color: var(--query-keyword, var(--accent));
  }
  .expand,
  .actions button {
    padding: 0 12px;
    gap: 6px;
    border-radius: 7px;
    height: 32px;
  }
  .actions {
    margin: 6px 0 6px auto;
  }
  .expand {
    padding: 0 7px;
  }
  .expand:hover,
  .save[aria-busy="true"]:hover,
  .actions button:hover:enabled {
    background: var(--grey-2);
  }
  .actions button {
    border: 1px solid var(--grey-3);
    color: var(--ink);
  }
  .save[aria-busy="true"] {
    opacity: 1;
    cursor: pointer;
  }
  .save-icon {
    width: 16px;
    height: 16px;
  }
  @media (prefers-reduced-motion: no-preference) {
    .save[aria-busy="true"] .save-icon {
      animation: spin 800ms linear infinite;
    }
  }
  @keyframes spin {
    to {
      transform: rotate(1turn);
    }
  }
  .actions button.run {
    background: var(--grey-2);
    color: var(--grey-9);
    border-color: transparent;
    font-size: 14px;
    font-weight: 600;
  }
  .actions button.run:hover:enabled {
    background: var(--grey-3);
  }
  :global(.spectrum--light) .actions button.run:not(.muted) {
    background: var(--grey-8);
    color: white;
  }
  :global(.spectrum--light) .actions button.run:hover:enabled {
    background: var(--grey-7);
  }
  .actions button.run:disabled {
    opacity: 1;
  }
  .actions button.run.muted {
    color: var(--grey-5);
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  kbd {
    font: inherit;
    font-size: 11px;
    opacity: 0.75;
  }
  .stack {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 260px;
    --results-motion: 0s;
  }
  @media (prefers-reduced-motion: no-preference) {
    .stack {
      --results-motion: 200ms ease-in-out;
    }
  }
  .editor {
    /* Reserve room for the splitter and at least 110px of results. */
    height: min(var(--split), calc(100% - 130px));
    transition: flex-grow var(--results-motion);
    min-height: 110px;
    overflow: auto;
  }
  p {
    margin: 0 0 16px;
    color: var(--grey-7);
  }
  code {
    color: var(--spectrum-global-color-green-700);
  }
  .collapsed .editor {
    flex-grow: 1;
  }
  .splitter {
    flex: none;
    cursor: row-resize;
    height: 20px;
    display: grid;
    place-items: center;
    touch-action: none;
    transition: height var(--results-motion);
  }
  .collapsed .splitter {
    height: 12px;
    visibility: hidden;
  }
  .splitter::after {
    content: "";
    width: 46px;
    height: 4px;
    background: var(--grey-3);
    border-radius: 2px;
  }
  .splitter:hover::after,
  .splitter:focus-visible::after {
    background: var(--accent);
  }
  @container (max-width: 780px) {
    .workspace-inner {
      padding: 10px 16px 14px;
    }
    .tabs {
      gap: 14px;
    }
    kbd {
      display: none;
    }
  }
</style>
