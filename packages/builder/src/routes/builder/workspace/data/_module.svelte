<script>
import { Layout } from "@supertoolmake/bbui"
import { isActive } from "@roxi/routify"
import { onDestroy, onMount, setContext } from "svelte"
import DatasourceNavigator from "@/components/backend/DatasourceNavigator/DatasourceNavigator.svelte"
import NavHeader from "@/components/common/NavHeader.svelte"
import { getHorizontalResizeActions } from "@/components/common/resizable"
import TopBar from "@/components/common/TopBar.svelte"
import Panel from "@/components/design/Panel.svelte"
import { builderStore } from "@/stores/builder"
import { helpers } from "@supertoolmake/shared-core"
import AddDataMenu from "../_components/AddDataMenu.svelte"

let searchValue
const MIN_PANEL_WIDTH = 260
let maxWidth = Math.max(window.innerWidth / 3, MIN_PANEL_WIDTH)
let panelWidth = MIN_PANEL_WIDTH

// Load persisted panel width from localStorage
const loadPanelWidth = () => {
  const saved = localStorage.getItem("datasource-panel-width")
  if (!saved) {
    return
  }

  const width = parseInt(saved, 10)
  if (!Number.isFinite(width)) {
    return
  }

  const clamped = Math.max(MIN_PANEL_WIDTH, Math.min(width, maxWidth))
  panelWidth = clamped
}

const updateMaxWidth = () => {
  maxWidth = Math.max(window.innerWidth / 3, MIN_PANEL_WIDTH)
}

let gridDispatch = null

// Function to be called by child components to register grid dispatch
const registerGridDispatch = (dispatch) => {
  gridDispatch = dispatch
}

// Make registerGridDispatch available to child components
setContext("data-layout", { registerGridDispatch })

const [resizable, resizableHandle] = getHorizontalResizeActions(
  panelWidth,
  (width) => {
    if (width) {
      localStorage.setItem("datasource-panel-width", width.toString())
      panelWidth = width
    }
  },
  () => {
    // Callback for when resize starts - close any open popovers
    if (gridDispatch) {
      gridDispatch("close-edit-column", {})
    }
  }
)

onMount(() => {
  loadPanelWidth()
  window.addEventListener("resize", updateMaxWidth)
})

onDestroy(() => {
  window.removeEventListener("resize", updateMaxWidth)
})
</script>

<!-- routify:options index=1 -->
<div class="wrapper" class:resizing-panel={$builderStore.isResizingPanel}>
  <TopBar breadcrumbs={[{ text: "SQL tables" }]} icon="database"></TopBar>
  <div class="data">
    {#if !$isActive("./new")}
      <div class="panel-container" style="width: {panelWidth}px;" use:resizable>
        <Panel borderRight={false} borderBottomHeader={false} resizable={true}>
          <span class="panel-title-content" slot="panel-title-content">
            <NavHeader
              title="Sources"
              placeholder="Search for sources"
              bind:value={searchValue}
            >
              <AddDataMenu slot="add" section="data" />
            </NavHeader>
          </span>
          <Layout paddingX="L" paddingY="none" gap="S">
            <DatasourceNavigator
              searchTerm={searchValue}
              datasourceFilter={helpers.isSQL}
            />
          </Layout>
        </Panel>
        <div class="divider">
          <div
            class="dividerClickExtender"
            role="separator"
            use:resizableHandle
          ></div>
        </div>
      </div>
    {/if}

    <div class="content drawer-container">
      <slot />
    </div>
  </div>
</div>

<style>
  .wrapper {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    flex: 1 1 auto;
  }
  .data {
    flex: 1 1 auto;
    display: flex;
    flex-direction: row;
    justify-content: flex-start;
    align-items: stretch;
    height: 0;
  }
  .data:has(:global(.query-workspace.expanded)) .panel-container {
    display: none;
  }
  .panel-container {
    display: flex;
    min-width: 262px;
    width: 260px;
    max-width: 33.33vw;
    height: 100%;
    overflow: visible;
    transition: width 300ms ease-out;
  }
  .content {
    padding: 28px 40px 40px 40px;
    overflow-y: auto;
    gap: var(--spacing-l);
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    align-items: stretch;
    flex: 1 1 auto;
    z-index: 2;
    position: relative;
  }

  .panel-title-content {
    display: contents;
  }

  .divider {
    position: relative;
    height: 100%;
    width: 2px;
    background: var(--spectrum-global-color-gray-200);
    transition: background 130ms ease-out;
    min-width: 2px;
    z-index: 1;
    flex-shrink: 0;
  }
  .divider:hover {
    background: var(--spectrum-global-color-gray-300);
    cursor: col-resize;
  }
  .dividerClickExtender {
    position: absolute;
    cursor: col-resize;
    height: 100%;
    width: 12px;
    left: -5px;
    top: 0;
  }
  .wrapper.resizing-panel {
    user-select: none;
    -webkit-user-select: none;
    -moz-user-select: none;
    -ms-user-select: none;
  }
</style>
