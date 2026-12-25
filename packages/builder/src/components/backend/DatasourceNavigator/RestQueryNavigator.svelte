<script lang="ts">
import { WORKSPACE_API_CONFIG_ID, type Query } from "@supertoolmake/types"
import { goto as gotoStore } from "@roxi/routify"
import NavItem from "@/components/common/NavItem.svelte"
import { IntegrationTypes } from "@/constants/backend"
import AddQueryButton from "./AddQueryButton.svelte"
import QueryNavItem from "./QueryNavItem.svelte"

export let queries: Query[]
export let searching: boolean

const datasource = {
  _id: WORKSPACE_API_CONFIG_ID,
  source: IntegrationTypes.REST,
  name: "REST",
}

let expanded = true
$: goto = $gotoStore
$: opened = searching || expanded
const toggle = () => {
  expanded = !expanded
}
</script>

<NavItem
  text={datasource.name}
  icon="globe-simple"
  withArrow
  {opened}
  on:click={toggle}
  on:iconClick={toggle}
>
  <AddQueryButton label="New REST request" onAdd={() => goto("./query/new")} />
</NavItem>
{#if opened}
  {#each queries as query (query._id)}
    <QueryNavItem {datasource} {query} />
  {/each}
{/if}
