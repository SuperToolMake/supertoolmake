<script lang="ts">
import { componentStore, screenStore } from "@/stores/builder"
import { getAddComponentPanel } from "./_components/addComponentPanel"
import ComponentSettingsPanel from "./_components/Component/ComponentSettingsPanel.svelte"
import NavigationPanel from "./_components/Navigation/index.svelte"
import NewComponentPanel from "./_components/NewComponent/NewComponentPanel.svelte"
import ScreenSettingsPanel from "./_components/Screen/index.svelte"

const isAddingComponent = getAddComponentPanel()
$: componentId = $componentStore.selectedComponentId
$: screenId = $screenStore.selectedScreenId
</script>

{#if $isAddingComponent}
  <NewComponentPanel />
{:else if componentId === `${screenId}-screen`}
  <ScreenSettingsPanel />
{:else if componentId === `${screenId}-navigation`}
  <NavigationPanel />
{:else}
  <ComponentSettingsPanel />
{/if}
