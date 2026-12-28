<script lang="ts">
import { params } from "@roxi/routify"
import { writable } from "svelte/store"
import TopBar from "@/components/common/TopBar.svelte"
import {
  builderStore,
  componentStore,
  componentTreeSearchStore,
  screenStore,
  selectedComponent,
  selectedScreen,
  workspaceAppStore,
} from "@/stores/builder"
import { rememberComponent } from "@/stores/builder/componentSelections"
import { setAddComponentPanel } from "./_components/addComponentPanel"
import AppPanel from "./_components/AppPanel.svelte"
import LeftPanel from "./_components/LeftPanel.svelte"

const isAddingComponent = setAddComponentPanel(writable(false))

$: screenStore.select($params.screenId)
$: if ($selectedScreen?._id && !$selectedComponent) {
  componentStore.select(`${$selectedScreen._id}-screen`)
}

$: screenId = $screenStore.selectedScreenId
$: componentId = $componentStore.selectedComponentId
$: if (screenId && componentId) {
  rememberComponent({ screenId, componentId })
}
$: if (componentId) {
  $isAddingComponent = false
}
$: if ($isAddingComponent) {
  componentTreeSearchStore.clearSearch()
}
</script>

<div class="design" class:resizing-panel={$builderStore.isResizingPanel}>
  <TopBar
    breadcrumbs={[
      { text: "Apps", url: "../../" },
      { text: $workspaceAppStore.selectedWorkspaceApp?.name },
    ]}
    icon="browser"
  ></TopBar>
  <div class="content">
    <LeftPanel />
    <AppPanel />
    <slot />
  </div>
</div>

<style>
  .design {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    align-items: stretch;
  }
  .content {
    display: flex;
    flex-direction: row;
    justify-content: flex-start;
    align-items: stretch;
    flex: 1 1 auto;
    height: 0;
  }
  .design.resizing-panel {
    user-select: none;
    -webkit-user-select: none;
    -moz-user-select: none;
    -ms-user-select: none;
  }
</style>
