<script lang="ts">
import { Icon } from "@supertoolmake/bbui"

export let label: string
export let onAdd: () => void
</script>

<button type="button" aria-label={label} title={label} on:click|stopPropagation={onAdd}>
  <Icon name="plus" size="M" />
</button>

<style>
  button {
    display: grid;
    place-items: center;
    border: none;
    background: transparent;
    color: inherit;
    cursor: pointer;
    padding: 2px;
    border-radius: 4px;
  }
  button:hover {
    background: var(--grey-3);
  }
</style>
