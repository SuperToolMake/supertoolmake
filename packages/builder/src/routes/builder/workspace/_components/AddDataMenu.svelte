<script lang="ts">
import { goto as gotoStore } from "@roxi/routify"
import { tick } from "svelte"
import { Icon, Modal, Popover } from "@supertoolmake/bbui"
import { helpers } from "@supertoolmake/shared-core"
import { SourceName, type UIIntegration } from "@supertoolmake/types"
import IntegrationIcon from "@/components/backend/DatasourceNavigator/IntegrationIcon.svelte"
import { datasources, sortedIntegrations } from "@/stores/builder"
import { sortByDatasourceName } from "@/stores/builder/apiNavigation"
import CreateExternalDatasourceModal from "../data/_components/CreateExternalDatasourceModal/index.svelte"
import RestImportQueriesModal from "../data/datasource/[datasourceId]/_components/panels/Queries/RestImportQueriesModal.svelte"

export let section: "apis" | "data"

let anchor: HTMLButtonElement
let menu: HTMLDivElement
let connectionModal: CreateExternalDatasourceModal
let importModal: Modal
let open = false
let choosingDatabase = false

$: goto = $gotoStore
$: sql = section === "data"
$: label = sql ? "Add SQL query or database" : "Add API"
$: databases = $datasources.list.filter(helpers.isSQL).sort(sortByDatasourceName)
$: hasRest = $sortedIntegrations.some((integration) => integration.name === SourceName.REST)
$: connectors = $sortedIntegrations.filter(
  (integration) =>
    integration.name !== SourceName.REST && helpers.isSQL({ source: integration.name }) === sql
)

const showMenu = async (chooseDatabase = false) => {
  choosingDatabase = chooseDatabase
  open = true
  await tick()
  menu?.querySelectorAll("button")[chooseDatabase ? 1 : 0]?.focus()
}

const close = () => {
  open = false
  anchor.focus()
}

const newQuery = (datasourceId: string) => {
  close()
  goto("./query/new/[datasourceId]", { datasourceId })
}

const newRequest = () => {
  close()
  goto("./query/new")
}

const importRequests = () => {
  close()
  importModal.show()
}

const connect = (integration: UIIntegration) => {
  close()
  connectionModal.show(integration)
}

const handleKey = (event: KeyboardEvent) => {
  if (event.key === "Escape" || event.key === "Tab") {
    close()
    return
  }
  if (event.key === "ArrowLeft" && choosingDatabase) {
    showMenu()
    return
  }
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
  event.preventDefault()
  if (!(event.target instanceof HTMLButtonElement)) return
  const items = Array.from(menu.querySelectorAll("button"))
  const index = items.indexOf(event.target)
  const step = event.key === "ArrowDown" ? 1 : -1
  items[(index + step + items.length) % items.length]?.focus()
}
</script>

<button
  type="button"
  class="trigger"
  bind:this={anchor}
  aria-label={label}
  title={label}
  aria-haspopup="menu"
  aria-expanded={open}
  on:click={() => showMenu()}
>
  <Icon name="plus" hoverable hoverColor="var(--ink)" />
</button>

<Popover {anchor} bind:open align="right-context-menu" offset={20} borderRadius="8px" animate={false}>
  <div class="menu" bind:this={menu} role="menu" tabindex="-1" aria-label={label} on:keydown={handleKey}>
    {#if choosingDatabase}
      <button type="button" role="menuitem" aria-label="Back to SQL options" on:click={() => showMenu()}>
        <span aria-hidden="true"><Icon name="arrow-left" size="M" /></span>
        Choose database
      </button>
      <hr />
      {#each databases as database}
        <button type="button" role="menuitem" on:click={() => newQuery(database._id!)}>
          <span aria-hidden="true"><IntegrationIcon integrationType={database.source} schema={database.schema} /></span>
          <span>{database.name}</span>
        </button>
      {/each}
    {:else}
      {#if sql && databases.length}
        <button
          type="button"
          role="menuitem"
          on:keydown={event => {
            if (event.key === "ArrowRight" && databases.length > 1) showMenu(true)
          }}
          on:click={() => databases.length > 1 ? showMenu(true) : newQuery(databases[0]._id!)}
        >
          <span aria-hidden="true"><Icon name="file-sql" size="M" /></span>
          <span>New query</span>
          {#if databases.length > 1}<span aria-hidden="true"><Icon name="caret-right" size="S" /></span>{/if}
        </button>
      {:else if !sql && hasRest}
        <button type="button" role="menuitem" on:click={newRequest}>
          <span aria-hidden="true"><Icon name="globe-simple" size="M" /></span>
          New REST request
        </button>
        <button type="button" role="menuitem" on:click={importRequests}>
          <span aria-hidden="true"><Icon name="upload-simple" size="M" /></span>
          Import requests
        </button>
      {/if}
      {#if connectors.length}
        <hr />
        <div class="heading">{sql ? "Connect database" : "Connect"}</div>
        {#each connectors as integration}
          <button type="button" role="menuitem" on:click={() => connect(integration)}>
            <span aria-hidden="true"><IntegrationIcon integrationType={integration.name} schema={integration} /></span>
            {integration.friendlyName}
          </button>
        {/each}
      {/if}
    {/if}
  </div>
</Popover>

<CreateExternalDatasourceModal bind:this={connectionModal} datasourceRoute="./datasource/[datasourceId]" />
{#if !sql}
  <Modal bind:this={importModal}>
    <RestImportQueriesModal createDatasource={false} />
  </Modal>
{/if}

<style>
  button {
    display: flex;
    align-items: center;
    cursor: pointer;
    background: transparent;
    border: none;
    padding: 0;
    border-radius: 5px;
    color: var(--grey-7);
  }

  .trigger:hover, .trigger[aria-expanded="true"] {
    color: var(--ink);
  }

  .menu {
    width: 250px;
    padding: 8px;
    box-sizing: border-box;
  }

  .menu button {
    width: 100%;
    padding: 0 10px;
    height: 38px;
    gap: 10px;
    font: inherit;
    font-size: 14px;
    color: var(--ink);
    text-align: left;
  }

  .menu button:hover, .menu button:focus-visible {
    background: var(--grey-2);
  }

  span[aria-hidden] {
    display: grid;
    place-items: center;
    width: 18px;
  }

  span:not([aria-hidden]) {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  hr {
    margin: 5px 4px;
    border: none;
    border-top: 1px solid var(--grey-3);
  }

  hr:first-child {
    display: none;
  }

  .heading {
    font-size: 12px;
    font-weight: 500;
    color: var(--grey-7);
    padding: 6px 10px 4px;
  }
</style>
