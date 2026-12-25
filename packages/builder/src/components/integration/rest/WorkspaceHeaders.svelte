<script lang="ts">
import { tick } from "svelte"
import { ActionButton, ActionMenu, Icon, MenuItem, MenuSeparator } from "@supertoolmake/bbui"
import { bb } from "@/stores/bb"

export let names: string[]
export let overrides: Set<string>
export let selected: string[] = []
export let onChange: (names: string[]) => void

let menu: ActionMenu
let label: HTMLSpanElement
let items: HTMLLIElement
let openedByKeyboard = false

$: selection = new Set(selected)
$: count = names.filter((name) => selection.has(name) && !overrides.has(name.toLowerCase())).length

const toggle = (name: string) => {
  onChange(selection.has(name) ? selected.filter((item) => item !== name) : [...selected, name])
}

const enabledItem = '[role^="menuitem"]:not([aria-disabled="true"])'

const focusMenu = async () => {
  await tick()
  if (openedByKeyboard) {
    items?.querySelector<HTMLElement>(enabledItem)?.focus()
  } else {
    items?.focus()
  }
}

const handleKey = (event: KeyboardEvent) => {
  if (!(event.target instanceof HTMLElement)) return
  if (event.key === "Escape" || event.key === "Tab") {
    menu.hide()
    label.closest("button")?.focus()
    return
  }
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault()
    event.target.click()
    return
  }
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
  event.preventDefault()
  const options = Array.from(items.querySelectorAll<HTMLElement>(enabledItem))
  const index = options.indexOf(event.target)
  const step = event.key === "ArrowDown" ? 1 : -1
  const start = index === -1 && step === -1 ? 0 : index
  options[(start + step + options.length) % options.length]?.focus()
}
</script>

<ActionMenu bind:this={menu} align="right" minWidth={280} on:open={focusMenu}>
  <svelte:fragment slot="control" let:open>
    <ActionButton quiet selected={open} on:click={event => openedByKeyboard = event.detail === 0}>
      <span class="label" class:configured={count > 0} bind:this={label}>
        <Icon
          name="stack"
          weight={count ? "fill" : "regular"}
          color="var(--spectrum-global-color-gray-600)"
          hidden
        />
        Workspace headers
        <span class="count">{count}</span>
      </span>
    </ActionButton>
  </svelte:fragment>

  <li role="presentation" tabindex="-1" bind:this={items} on:keydown={handleKey}>
    <ul role="presentation">
      {#if names.length}
        <li role="presentation" class="options">
          <ul role="group" aria-label="Workspace headers">
            {#each names as name (name)}
              {@const overridden = overrides.has(name.toLowerCase())}
              {@const checked = !overridden && selection.has(name)}
              <MenuItem
                noClose
                disabled={overridden}
                {checked}
                on:click={() => toggle(name)}
              >
                {name}
                <svelte:fragment slot="right">
                  {#if overridden}
                    <span class="override">Overridden locally</span>
                  {:else if checked}
                    <Icon name="check" size="S" hidden />
                  {/if}
                </svelte:fragment>
              </MenuItem>
            {/each}
          </ul>
        </li>
        <MenuSeparator />
      {/if}
      <MenuItem icon="gear" on:click={() => bb.settings("/apis/config")}>
        Manage workspace headers
      </MenuItem>
    </ul>
  </li>
</ActionMenu>

<style>
  .label {
    display: flex;
    align-items: center;
    gap: var(--spacing-s);
    white-space: nowrap;
  }
  .configured,
  .label.configured :global(i) {
    color: var(--larus-green, var(--spectrum-global-color-green-700));
  }
  .count {
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    padding: 1px 6px;
    border-radius: 5px;
    background: var(--grey-2);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .options {
    max-width: min(360px, calc(100vw - 32px));
    max-height: min(288px, 40vh);
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .override {
    font-size: 12px;
    white-space: nowrap;
  }
</style>
