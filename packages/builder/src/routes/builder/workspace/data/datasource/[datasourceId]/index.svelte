<script>
import { Body, Heading, Layout, Tab, Tabs } from "@supertoolmake/bbui"
import { WORKSPACE_API_CONFIG_ID } from "@supertoolmake/types"
import { params } from "@roxi/routify"
import IntegrationIcon from "@/components/backend/DatasourceNavigator/IntegrationIcon.svelte"
import { IntegrationTypes } from "@/constants/backend"
import { datasources, integrations } from "@/stores/builder"
import ApiIndex from "../../../apis/index.svelte"
import EditDatasourceConfig from "./_components/EditDatasourceConfig.svelte"
import PromptQueryModal from "./_components/PromptQueryModal.svelte"
import QueriesPanel from "./_components/panels/Queries/index.svelte"
import RelationshipsPanel from "./_components/panels/Relationships.svelte"
import TablesPanel from "./_components/panels/Tables/index.svelte"

$params

let selectedPanel = $params.tab ?? null
let panelOptions = []

const getOptions = (datasource) => {
  if (!datasource) {
    panelOptions = []
    selectedPanel = null
    return
  }

  if (datasource.plus) {
    // Google Sheets' integration definition specifies `relationships: false` as it doesn't support relationships like other plus datasources
    panelOptions =
      $integrations[datasource.source].relationships === false
        ? ["Tables", "Queries"]
        : ["Tables", "Relationships", "Queries"]
    selectedPanel = panelOptions.includes(selectedPanel) ? selectedPanel : "Tables"
  } else {
    panelOptions = ["Queries"]
    selectedPanel = "Queries"
  }
}

$: datasource = $datasources.selected
$: isRest =
  $params.datasourceId === WORKSPACE_API_CONFIG_ID || datasource?.source === IntegrationTypes.REST

$: getOptions(datasource)
</script>

{#if isRest}
  <ApiIndex />
{:else}
  <PromptQueryModal />

  <section>
    <Layout noPadding>
      <Layout gap="XS" noPadding>
        <header>
          <IntegrationIcon
            integrationType={datasource?.source}
            schema={$integrations?.[datasource?.source]}
            size="26"
          />
          <Heading size="M">{$datasources.selected?.name}</Heading>
        </header>
      </Layout>
      <EditDatasourceConfig {datasource} />
      <div class="tabs">
        <Tabs size="L" noPadding noHorizPadding selected={selectedPanel}>
          {#each panelOptions as panelOption}
            <Tab
              title={panelOption}
              on:click={() => (selectedPanel = panelOption)}
            />
          {/each}
        </Tabs>
      </div>

      {#if selectedPanel === null}
        <Body>loading...</Body>
      {:else if selectedPanel === "Tables"}
        <TablesPanel {datasource} />
      {:else if selectedPanel === "Relationships"}
        <RelationshipsPanel {datasource} />
      {:else if selectedPanel === "Queries"}
        <QueriesPanel {datasource} />
      {:else}
        <Body>Something went wrong</Body>
      {/if}
    </Layout>
  </section>
{/if}

<style>
  section {
    margin: 0 auto;
    width: 640px;
  }

  header {
    margin-top: 35px;
    display: flex;
    gap: var(--spacing-l);
    align-items: center;
    margin-bottom: 12px;
  }

</style>
