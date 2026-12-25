<script>
import { Combobox } from "@supertoolmake/bbui"
import { isJSBinding } from "@supertoolmake/string-templates"
import { createEventDispatcher } from "svelte"
import { readableToRuntimeBinding, runtimeToReadableBinding } from "@/dataBinding"

export let value = ""
export let bindings = []
export let placeholder = undefined
export let label
export let disabled = false
export let options = undefined
export let appendBindingsAsOptions = true
export let error

const dispatch = createEventDispatcher()

const onChange = (value, optionPicked) => {
  // Add HBS braces if picking binding
  if (optionPicked && !options?.includes(value)) {
    value = `{{ ${value} }}`
  }

  dispatch("change", readableToRuntimeBinding(bindings, value))
}

const buildOptions = (options, bindings, appendBindingsAsOptions) => {
  if (!appendBindingsAsOptions) {
    return options
  }
  return [].concat(options || []).concat(bindings?.map((binding) => binding.readableBinding) || [])
}

$: readableValue = runtimeToReadableBinding(bindings, value)
$: isJS = isJSBinding(value)
$: allOptions = buildOptions(options, bindings, appendBindingsAsOptions)
</script>

<div class="control" class:disabled>
  <Combobox
    {label}
    {disabled}
    readonly={isJS}
    value={isJS ? "(JavaScript function)" : readableValue}
    on:input={e => onChange(e.currentTarget.value, false)}
    on:pick={e => onChange(e.detail, true)}
    on:blur={() => dispatch("blur")}
    {placeholder}
    options={allOptions}
    {error}
  />
</div>

<style>
  .control {
    flex: 1;
    position: relative;
  }

  .control:not(.disabled) :global(.spectrum-Textfield-input) {
    padding-right: 40px;
  }
</style>
