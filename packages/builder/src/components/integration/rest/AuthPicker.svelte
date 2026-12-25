<script lang="ts">
import { onMount } from "svelte"
import { ActionButton, ActionMenu, Icon, MenuItem, MenuSeparator } from "@supertoolmake/bbui"
import { RestAuthType, type RestQueryFields } from "@supertoolmake/types"
import { bb } from "@/stores/bb"
import { oauth2 } from "@/stores/builder"

interface Config {
  label: string
  value: string
  type?: RestAuthType
}

export let authConfigId: string | undefined
export let authConfigs: Config[]
export let disabled = false
export let onChange: (
  auth: Pick<RestQueryFields, "authConfigId" | "authConfigType"> & { removed?: boolean }
) => void

let previousSelection: string | undefined

$: options = [
  ...authConfigs,
  ...$oauth2.configs.map((config) => ({
    label: `${config.name} (OAuth2)`,
    value: config._id,
    type: RestAuthType.OAUTH2,
  })),
]
$: selected = options.find((option) => option.value === authConfigId)

$: {
  // Only clear a previously available selection, never one that is still loading.
  if (previousSelection && previousSelection === authConfigId && !selected) {
    onChange({ authConfigId: undefined, authConfigType: undefined, removed: true })
  }
  previousSelection = selected?.value
}

const selectConfiguration = (config?: Config) => {
  if (config?.value === authConfigId) return
  onChange({ authConfigId: config?.value, authConfigType: config?.type })
}

onMount(() => {
  oauth2.fetch()
})
</script>

<ActionMenu align="right" minWidth={280} {disabled}>
  <svelte:fragment slot="control" let:open>
    <ActionButton quiet selected={open} {disabled}>
      <span class="label" class:configured={!!selected} title={selected?.label}>
        <Icon
          name={selected ? "lock" : "lock-open"}
          weight={selected ? "fill" : "regular"}
          color="var(--spectrum-global-color-gray-600)"
          hidden
        />
        Auth
        <span class="sr-only">{selected?.label || "None"}</span>
      </span>
    </ActionButton>
  </svelte:fragment>

  {#each [undefined, ...options] as option}
    <MenuItem on:click={() => selectConfiguration(option)}>
      {option?.label ?? "No auth"}
      <svelte:fragment slot="right">
        {#if option === selected}
          <Icon name="check" size="S" />
        {/if}
      </svelte:fragment>
    </MenuItem>
  {/each}
  <MenuSeparator />
  <MenuItem icon="plus" on:click={() => bb.settings("/apis/config")}>
    Add authentication
  </MenuItem>
</ActionMenu>

<style>
  .label {
    display: flex;
    align-items: center;
    gap: var(--spacing-s);
  }
  .configured,
  .label.configured :global(i) {
    color: var(--larus-green, var(--spectrum-global-color-green-700));
  }
  .sr-only {
    position: absolute;
    clip-path: inset(50%);
    width: 1px;
    height: 1px;
    overflow: hidden;
  }
</style>
