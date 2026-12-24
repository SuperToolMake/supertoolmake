<script lang="ts">
import {
  ActionButton,
  Body,
  Button,
  Divider,
  List,
  ListItem,
  PopoverAlignment,
} from "@supertoolmake/bbui"
import { RestAuthType } from "@supertoolmake/types"
import { onMount } from "svelte"
import DetailPopover from "@/components/common/DetailPopover.svelte"
import { bb } from "@/stores/bb"
import { oauth2 } from "@/stores/builder"

function addBasicConfiguration() {
  bb.settings("/apis/config")
}

function addOAuth2Configuration() {
  bb.settings("/apis/oauth2")
}

function selectConfiguration(id: string, type?: RestAuthType) {
  if (authConfigId === id) {
    authConfigId = undefined
    authConfigType = undefined
  } else {
    authConfigId = id
    authConfigType = type
  }
  popover.hide()
}

type Config = { label: string; value: string }

export let authConfigId: string | undefined
export let authConfigType: RestAuthType | undefined
export let authConfigs: Config[]

let popover: DetailPopover
let allConfigs: Config[]

$: allConfigs = [
  ...authConfigs,
  ...$oauth2.configs.map((c) => ({
    label: c.name,
    value: c._id,
  })),
]
$: authConfig = allConfigs.find((c) => c.value === authConfigId)

$: title = !authConfig ? "Authentication" : `Auth: ${authConfig.label}`

onMount(() => {
  oauth2.fetch()
})
</script>

<DetailPopover bind:this={popover} {title} align={PopoverAlignment.Right}>
  <div slot="anchor" {title}>
    <ActionButton icon="lock" quiet selected={!!authConfig}>
      Auth
      {#if authConfig}
        <span class="configured" aria-label={title} role="img"></span>
      {/if}
    </ActionButton>
  </div>

  <Body size="S" color="var(--spectrum-global-color-gray-700)">
    Basic & Bearer Authentication
  </Body>

  {#if authConfigs.length}
    <List>
      {#each authConfigs as config}
        <ListItem
          title={config.label}
          on:click={() => selectConfiguration(config.value)}
          selected={config.value === authConfigId}
        />
      {/each}
    </List>
  {/if}
  <div>
    <Button secondary icon="plus" on:click={addBasicConfiguration}
      >Add config</Button
    >
  </div>

  <Divider />

  <Body size="S" color="var(--spectrum-global-color-gray-700)">
    OAuth 2.0 (Token-Based Authentication)
  </Body>

  {#if $oauth2.configs.length}
    <List>
      {#each $oauth2.configs as config}
        <ListItem
          title={config.name}
          on:click={() => selectConfiguration(config._id, RestAuthType.OAUTH2)}
          selected={config._id === authConfigId}
        />
      {/each}
    </List>
  {/if}
  <div>
    <Button secondary icon="plus" on:click={addOAuth2Configuration}
      >Add OAuth2</Button
    >
  </div>
</DetailPopover>

<style>
  .configured {
    display: inline-block;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--spectrum-global-color-green-600);
    margin-left: 4px;
  }
</style>
