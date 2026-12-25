<script lang="ts">
import { ActionButton, Select } from "@supertoolmake/bbui"
import { EditorModes } from "@/components/common/CodeEditor"
import CodeEditor from "@/components/common/CodeEditor/CodeEditor.svelte"
import { RawRestBodyTypes, RestBodyTypes } from "@/constants/backend"
import KeyValueBuilder from "./KeyValueBuilder.svelte"
import { keyValueArrayToRecord } from "./query"
import { formatJsonBody, jsonBodyError, requestCompletions } from "./rest/requestBody"

type FormBody = Record<string, string>
type RequestBody = string | FormBody | null

export let onChange: (value: RequestBody) => void
export let requestBody: RequestBody | undefined
export let bodyType: string
export let isGet: boolean
export let bindings: { readableBinding: string }[]

const isForm = (type: string) => type === RawRestBodyTypes.FORM || type === RawRestBodyTypes.ENCODED

let text = typeof requestBody === "string" ? requestBody : ""
let form = requestBody && typeof requestBody === "object" ? requestBody : {}

const updateText = (value: string) => {
  text = value
  onChange(text)
}

const updateForm = (value: FormBody) => {
  form = value
  onChange(form)
}

const changeType = (type: string) => {
  bodyType = type
  if (type === RawRestBodyTypes.NONE) {
    onChange(null)
  } else {
    onChange(isForm(type) ? form : text)
  }
}

$: options = isGet
  ? RestBodyTypes.filter(({ value }) => value === RawRestBodyTypes.NONE || value === bodyType)
  : RestBodyTypes
$: json = bodyType === RawRestBodyTypes.JSON
$: error = json ? jsonBodyError(text) : ""
</script>

<div class="request-body">
  {#if options.length > 1}
    <div class="body-toolbar">
      <Select
        value={bodyType}
        {options}
        on:change={event => changeType(event.detail)}
        size="S"
        autoWidth
        popoverAutoWidth
        placeholder={false}
        tooltip="Body type"
      />
      {#if json}
        <span class="error" role="status">{error}</span>
        <ActionButton
          quiet
          size="S"
          icon="brackets-curly"
          disabled={!!error || !text.trim()}
          on:click={() => updateText(formatJsonBody(text))}
        >Format JSON</ActionButton>
      {/if}
    </div>
  {/if}
  {#if bodyType === RawRestBodyTypes.NONE}
    <div class="none">
      {isGet ? "Use Params to send data with a GET request." : "This request has no body."}
    </div>
  {:else if isForm(bodyType)}
    <KeyValueBuilder
      defaults={form}
      name="param"
      headings
      onChange={entries => updateForm(keyValueArrayToRecord(entries))}
    />
  {:else}
    <div class="embed">
      {#key bodyType}
        <CodeEditor
          value={text}
          mode={json ? EditorModes.JSON : EditorModes.Handlebars}
          highlightJsonBindings={json}
          completions={[requestCompletions(bindings)]}
          jsBindingWrapping={false}
          aiEnabled={false}
          on:change={event => updateText(event.detail)}
        />
      {/key}
    </div>
  {/if}
</div>

<style>
  .request-body {
    display: flex;
    flex-direction: column;
    height: 100%;
    gap: 8px;
  }
  .body-toolbar {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .error {
    flex: 1;
    color: var(--spectrum-global-color-red-600);
    font-size: 12px;
  }
  .none {
    color: var(--grey-6);
    text-align: center;
    padding: 16px;
  }
  .embed {
    flex: 1;
    min-height: 100px;
    border: 1px solid var(--grey-2);
    border-radius: 8px;
    overflow: hidden;
  }
  .embed :global(.code-editor) {
    font-size: 14px;
  }
  .embed :global(.cm-scroller) {
    font-family: var(--font-mono);
    line-height: 1.55;
  }
  .embed :global(.cm-content) {
    padding: 12px 0;
  }
  :global(.spectrum--darkest) .embed :global(.cm-editor),
  :global(.spectrum--darkest) .embed :global(.cm-gutters) {
    background: #191c21 !important;
  }
  :global(.spectrum--darkest) .embed :global(.cm-gutters) {
    color: #949cab;
  }
  .embed :global(.tok-propertyName) {
    color: var(--query-keyword, var(--accent));
    font-weight: 500;
  }
  .embed :global(.tok-string) {
    color: #a11;
  }
  .embed :global(.tok-number) {
    color: #164;
  }
  .embed :global(.tok-bool),
  .embed :global(.tok-keyword) {
    color: #219;
  }
  :global(.spectrum--darkest) .embed :global(.tok-string) {
    color: #ffcc66;
  }
  :global(.spectrum--darkest) .embed :global(.tok-number),
  :global(.spectrum--darkest) .embed :global(.tok-bool),
  :global(.spectrum--darkest) .embed :global(.tok-keyword) {
    color: #a16a94;
  }
  .embed :global(.json .binding-wrap),
  .embed :global(.json .binding-wrap *) {
    color: var(--query-binding, #6e99c4) !important;
  }
</style>
