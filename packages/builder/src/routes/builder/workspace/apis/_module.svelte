<script lang="ts">
import { Divider, Layout } from "@supertoolmake/bbui"
import { WORKSPACE_API_CONFIG_ID, type Datasource } from "@supertoolmake/types"
import { goto as gotoStore, isActive } from "@roxi/routify"
import { onMount } from "svelte"
import DatasourceNavigator from "@/components/backend/DatasourceNavigator/DatasourceNavigator.svelte"
import RestQueryNavigator from "@/components/backend/DatasourceNavigator/RestQueryNavigator.svelte"
import NavHeader from "@/components/common/NavHeader.svelte"
import { getHorizontalResizeActions } from "@/components/common/resizable"
import TopBar from "@/components/common/TopBar.svelte"
import Panel from "@/components/design/Panel.svelte"
import { IntegrationTypes } from "@/constants/backend"
import { builderStore, datasources, queries } from "@/stores/builder"
import { helpers } from "@supertoolmake/shared-core"

let searchValue: string
let panelWidth = 260

const loadPanelWidth = () => {
  const saved = localStorage.getItem("api-panel-width")
  if (saved) {
    const width = parseInt(saved, 10)
    if (width && width > 100 && width < window.innerWidth) {
      panelWidth = width
    }
  }
}

const sortByDatasourceName = (a: SortableDatasource, b: SortableDatasource) =>
  (a.name || "").localeCompare(b.name || "", undefined, {
    sensitivity: "base",
  })

const datasourceFilter = (datasource: any) =>
  !helpers.isSQL(datasource) && datasource.source !== IntegrationTypes.REST

$: goto = $gotoStore

type SortableDatasource = Pick<Datasource, "name">

const [resizable, resizableHandle] = getHorizontalResizeActions(panelWidth, (width: number) => {
  if (width) {
    localStorage.setItem("api-panel-width", width.toString())
    panelWidth = width
  }
})

onMount(() => {
  loadPanelWidth()
})

$: restQueries = ($queries.list || []).filter(
  (query) =>
    ($datasources.list || []).some(
      (datasource) =>
        datasource._id === query.datasourceId && datasource.source === IntegrationTypes.REST
    ) || query.datasourceId === WORKSPACE_API_CONFIG_ID
)
$: hasRestQueries = restQueries.length > 0

$: nonSqlDatasources = ($datasources.list || []).filter(datasourceFilter)
$: hasNonSqlDatasources = nonSqlDatasources.length > 0

const APIS_BASE_ROUTE = "/builder/workspace/apis"

$: shouldRedirectToNew =
  !(hasNonSqlDatasources || hasRestQueries || $isActive("./new")) && $isActive(APIS_BASE_ROUTE)

$: if (shouldRedirectToNew) {
  goto("./new")
}
</script>

<!-- routify:options index=1 -->
<div class="wrapper" class:resizing-panel={$builderStore.isResizingPanel}>
  <TopBar icon="globe-simple" breadcrumbs={[{ text: "APIs" }]}></TopBar>
  <div class="data">
    {#if !$isActive("./new")}
      <div class="panel-container" style="width: {panelWidth}px;" use:resizable>
        <Panel borderRight={false} borderBottomHeader={false} resizable={true}>
          <span class="panel-title-content" slot="panel-title-content">
            <NavHeader
              title="APIs"
              placeholder="Search APIs"
              bind:value={searchValue}
              onAdd={() => {
                goto("./new")
              }}
            />
          </span>
          <Layout paddingX="L" paddingY="none" gap="S">
            {#if hasRestQueries}
              <RestQueryNavigator searchTerm={searchValue} />
            {/if}
            {#if hasRestQueries && hasNonSqlDatasources}
              <Divider size="S" noMargin />
            {/if}
            {#if hasNonSqlDatasources}
              <DatasourceNavigator
                searchTerm={searchValue}
                {datasourceFilter}
                datasourceSort={sortByDatasourceName}
              />
            {/if}
          </Layout>
        </Panel>
        <div class="divider">
          <div
            class="dividerClickExtender"
            role="separator"
            use:resizableHandle
          />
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
