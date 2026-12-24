<script>
import { Label } from "@supertoolmake/bbui"
import { Theme } from "@supertoolmake/types"
import { onMount } from "svelte"
import { themeStore } from "@/stores/portal"
import CodeMirror from "./codemirror"
import { buildSqlTables, shouldSuggest, showSqlHints } from "./sqlHints"

const THEMES = {
  DARK: "tomorrow-night-eighties",
  LIGHT: "default",
}

export let label = undefined
export let value = ""
export let onChange
export let readOnly = false
export let lineNumbers = true
export let tab = true
export let mode
export let entities = undefined
export let parameters = []
export let editorHeight = 500
export let editorWidth = 640
export let fill = false

let width
let height
$: sqlMode = mode === "sql" || mode?.startsWith("text/x-")

$: editorTheme = $themeStore.theme === Theme.LIGHT ? THEMES.LIGHT : THEMES.DARK
$: tables = buildSqlTables(entities)

const suggest = (editor) => showSqlHints({ editor, tables, parameters, manual: true })

// We have to expose set and update methods, rather
// than making this state-driven through props,
// because it's difficult to update an editor
// without resetting scroll otherwise
export async function set(new_value, new_mode) {
  if (new_mode !== mode) {
    mode = new_mode
    await createEditor(mode)
  }

  value = new_value
  updating_externally = true
  if (editor) {
    editor.setValue(value)
  }
  updating_externally = false
}

export function update(new_value) {
  value = new_value

  if (editor) {
    const { left, top } = editor.getScrollInfo()
    editor.setValue(value)
    editor.scrollTo(left, top)
  }
}

export function resize() {
  editor.refresh()
}

export function focus() {
  editor.focus()
}

export function insertAtCursor(text) {
  if (editor) {
    editor.replaceSelection(text)
    editor.focus()
  }
}

const modes = {
  js: {
    name: "javascript",
    json: false,
  },
  json: {
    name: "javascript",
    json: true,
  },
  sql: {
    name: "sql",
  },
  svelte: {
    name: "handlebars",
    base: "text/html",
  },
}

const bindingOverlay = {
  token(stream) {
    if (stream.match(/^\{\{[^{}]*\}\}/)) {
      return "binding"
    }

    // Always advance past an incomplete binding before looking for the next one.
    stream.next()
    stream.eatWhile(/[^{]/)
    return null
  },
}

const refs = {}
let editor
let updating_externally = false
let destroyed = false

async function createEditor(mode) {
  if (destroyed || !CodeMirror) return

  if (editor) {
    editor.closeHint()
    editor.toTextArea()
  }

  const opts = {
    placeholder: fill && sqlMode ? "Write SQL to query your data…" : "",
    lineNumbers,
    lineWrapping: true,
    indentWithTabs: true,
    indentUnit: 2,
    tabSize: 2,
    value: value || "",
    mode: modes[mode] || mode,

    readOnly,
    autoCloseBrackets: true,
    autoCloseTags: true,
    theme: editorTheme,
  }

  if (!tab)
    opts.extraKeys = {
      Tab: tab,
      "Shift-Tab": tab,
    }

  if (destroyed) return

  if (sqlMode && !readOnly) {
    opts.extraKeys = { ...opts.extraKeys, "Ctrl-Space": suggest }
  }

  editor = CodeMirror.fromTextArea(refs.editor, opts)
  if (sqlMode) editor.addOverlay(bindingOverlay)

  editor.on("change", (instance, change) => {
    if (!updating_externally) {
      onChange(instance.getValue())
      if (
        sqlMode &&
        !readOnly &&
        change.origin === "+input" &&
        !instance.state.completionActive &&
        shouldSuggest(instance)
      ) {
        showSqlHints({ editor: instance, tables, parameters })
      }
    }
  })

  editor.refresh()
}

$: if (editor && editor.getOption("theme") !== editorTheme) {
  editor.setOption("theme", editorTheme)
}

$: if (editor && width && height) {
  editor.refresh()
}

onMount(() => {
  createEditor(mode).then(() => {
    if (editor) {
      editor.refresh()
    }
  })

  return () => {
    destroyed = true
    if (editor) {
      editor.closeHint()
      editor.toTextArea()
    }
  }
})
</script>

{#if label}
  <Label small>{label}</Label>
{/if}
<div
  class:sqlMode
  class:fill
  bind:clientWidth={width}
  bind:clientHeight={height}
  style={`--code-mirror-height: ${editorHeight}px; --code-mirror-width: ${editorWidth}px; --code-mirror-resize: ${fill ? "none" : "vertical"};`}
>
  <textarea tabindex="0" bind:this={refs.editor} readonly {value}></textarea>
</div>

<style>
  textarea {
    visibility: hidden;
  }

  div {
    margin-top: var(--spacing-s);
  }

  div :global(.CodeMirror) {
    height: var(--code-mirror-height);
    min-height: 200px;
    border-radius: var(--border-radius-s);
    font-family: var(--font-mono);
    line-height: 1.3;
    resize: var(--code-mirror-resize);
  }

  div.fill {
    height: 100%;
    margin: 0;
  }
  div.fill :global(.CodeMirror) {
    height: 100%;
    min-height: 0;
    box-sizing: border-box;
    border: 1px solid var(--grey-2);
    border-radius: 8px;
    line-height: 1.55;
  }
  div.fill :global(.CodeMirror-lines) {
    padding: 12px 0;
  }
  div.fill :global(.CodeMirror-placeholder) {
    color: var(--grey-6);
  }
  div.fill :global(.cm-s-tomorrow-night-eighties.CodeMirror),
  div.fill :global(.cm-s-tomorrow-night-eighties .CodeMirror-gutters) {
    background: #191c21;
  }
  div.fill :global(.cm-s-tomorrow-night-eighties .CodeMirror-linenumber) {
    color: #949cab;
    padding: 0 12px;
  }
  div.fill.sqlMode :global(span.cm-keyword) {
    color: var(--query-keyword, var(--accent)) !important;
    font-weight: 500;
  }

  div.sqlMode :global(span.cm-keyword) {
    color: #2bab72 !important;
    font-weight: 700;
  }

  :global(.spectrum--light) div.sqlMode :global(span.cm-binding),
  div.sqlMode :global(span.cm-binding) {
    color: var(--query-binding, #6e99c4) !important;
    font-weight: 400 !important;
  }

  :global(.CodeMirror-hints.sql-hints) {
    min-width: 225px;
    max-width: min(420px, 95vw);
    max-height: 248px;
    padding: 4px;
    border: 1px solid var(--grey-3);
    border-radius: 8px;
    background: var(--background);
    box-shadow: 0 6px 20px rgb(0 0 0 / 18%);
    font: 13px var(--font-mono);
  }
  :global(.sql-hints .CodeMirror-hint) {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 0 9px;
    height: 30px;
    color: var(--ink);
    border-radius: 4px;
  }
  :global(.sql-hints .CodeMirror-hint:hover) {
    background: var(--background-alt);
  }
  :global(.sql-hints li.CodeMirror-hint-active) {
    background: var(--grey-3);
  }
  :global(.sql-hints i) {
    font-size: 16px;
    color: var(--grey-7);
  }
  :global(.sql-hints span),
  :global(.sql-hints small) {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  :global(.sql-hints small) {
    margin-left: auto;
    padding-left: 12px;
    font: 12px var(--font-sans);
    color: var(--grey-7);
  }
</style>
