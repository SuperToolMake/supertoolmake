<script lang="ts">
import type { Completion, CompletionSource } from "@codemirror/autocomplete"
import { StandardSQL, type SQLDialect } from "@codemirror/lang-sql"
import { Label } from "@supertoolmake/bbui"
import type { QueryParameter, Table } from "@supertoolmake/types"
import { EditorModes } from "@/components/common/CodeEditor"
import CodeEditor from "@/components/common/CodeEditor/CodeEditor.svelte"
import { sqlHints } from "./sqlHints"

const modes = {
  sql: EditorModes.SQL,
  js: EditorModes.JS,
  json: EditorModes.JSON,
  handlebars: EditorModes.Handlebars,
}

export let label: string | null = null
export let value = ""
export let onChange: (value: string) => void
export let readOnly = false
export let mode: keyof typeof modes
export let dialect: SQLDialect = StandardSQL
export let entities: Record<string, Pick<Table, "name" | "schema">> | undefined = undefined
export let parameters: QueryParameter[] = []
export let editorHeight: number | string = 500
export let editorWidth: number | string = 640
export let fill = false

let editor: CodeEditor
export const focus = () => editor.focus()
export const insertAtCursor = (text: string) => editor.insertAtCursor(text)

const getParameters = () => parameters
$: sql = mode === "sql"
$: hints = sql ? sqlHints({ dialect, entities, getParameters }) : null
const complete: CompletionSource = (context) => hints?.(context) ?? null

const sqlIcons: Record<string, string> = {
  class: "table",
  constant: "table",
  property: "columns",
  variable: "brackets-curly",
}

const renderSqlIcon = (completion: Completion) => {
  const name = completion.type && sqlIcons[completion.type]
  if (!name) return null
  const icon = document.createElement("i")
  icon.className = `ph ph-regular ph-${name}`
  icon.setAttribute("aria-hidden", "true")
  return icon
}
</script>

{#if label}
  <Label small>{label}</Label>
{/if}
<div
  class="query-editor"
  class:fill
  style:--editor-height={editorHeight + "px"}
  style:--editor-width={editorWidth + "px"}
>
  {#key dialect}
    <CodeEditor
      bind:this={editor}
      mode={modes[mode]}
      sqlDialect={dialect}
      value={value ?? ""}
      placeholder={fill && sql ? "Write SQL to query your data…" : null}
      readonly={readOnly}
      readonlyLineNumbers
      autocompleteEnabled={sql && !readOnly}
      completions={[complete]}
      renderCompletionIcon={sql ? renderSqlIcon : undefined}
      jsBindingWrapping={false}
      on:change={event => onChange(event.detail)}
    />
  {/key}
</div>

<style>
  .query-editor {
    height: var(--editor-height);
    width: var(--editor-width);
    max-width: 100%;
    min-height: 200px;
    margin-top: var(--spacing-s);
    resize: vertical;
    overflow: hidden;
    border-radius: var(--border-radius-s);
  }
  .query-editor.fill {
    height: 100%;
    width: 100%;
    min-height: 0;
    margin: 0;
    resize: none;
    box-sizing: border-box;
    border: 1px solid var(--grey-2);
    border-radius: 8px;
  }
  .query-editor :global(.cm-scroller) {
    font-family: var(--font-mono);
    line-height: 1.55;
  }
  :global(.spectrum--darkest) .query-editor.fill :global(.sql .cm-editor),
  :global(.spectrum--darkest) .query-editor.fill :global(.sql .cm-gutters) {
    background: #191c21 !important;
  }
  :global(.spectrum--darkest) .query-editor :global(.sql .cm-line) {
    color: #ccc;
  }
  :global(.spectrum--darkest) .query-editor :global(.sql .cm-lineNumbers) {
    color: #949cab;
  }
  :global(.spectrum--darkest) .query-editor :global(.sql .tok-comment) {
    color: #d27b53;
  }
  :global(.spectrum--darkest) .query-editor :global(.sql .tok-string) {
    color: #ffcc66;
  }
  :global(.spectrum--darkest) .query-editor :global(.sql .tok-string2) {
    color: #6699cc;
  }
  :global(.spectrum--darkest) .query-editor :global(.sql :is(.tok-number, .tok-bool, .tok-atom)) {
    color: #a16a94;
  }
  .query-editor :global(.sql .tok-keyword) {
    color: var(--query-keyword, var(--accent, #2bab72)) !important;
    font-weight: 500;
  }
  .query-editor :global(.binding-wrap),
  .query-editor :global(.binding-wrap *) {
    color: var(--query-binding, #6e99c4) !important;
  }
  .query-editor :global(.sql .cm-tooltip-autocomplete) {
    padding: 4px;
    border: 1px solid var(--grey-3);
    border-radius: 8px;
    background: var(--background);
    box-shadow: 0 6px 20px rgb(0 0 0 / 18%);
  }
  .query-editor :global(.sql .cm-tooltip-autocomplete > ul) {
    min-width: min(225px, 90vw);
    max-width: min(420px, 90vw);
    max-height: 248px;
    font: 13px var(--font-mono);
  }
  .query-editor :global(.sql .cm-tooltip-autocomplete > ul > li.sql-option) {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 0 9px;
    height: 30px;
    color: var(--ink);
    border-radius: 4px;
  }
  .query-editor :global(.sql .sql-option:hover) {
    background: var(--background-alt);
  }
  .query-editor :global(.sql .cm-tooltip-autocomplete li.sql-option[aria-selected]) {
    background: var(--grey-3);
  }
  .query-editor :global(.sql-option i) {
    font-size: 16px;
    color: var(--grey-7);
  }
  .query-editor :global(.sql-option .cm-completionLabel),
  .query-editor :global(.sql-option .cm-completionDetail) {
    overflow: hidden;
    text-overflow: ellipsis;
    font: inherit;
    text-transform: none;
  }
  .query-editor :global(.sql-option .cm-completionDetail) {
    margin-left: auto;
    padding-left: 12px;
    font: 12px var(--font-sans);
    color: var(--grey-7);
  }
</style>
