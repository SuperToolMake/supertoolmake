<script>
import { goto, params } from "@roxi/routify"
import QueryViewer from "@/components/integration/QueryViewer.svelte"
import RestQueryViewer from "@/components/integration/RestQueryViewer.svelte"
import { IntegrationTypes } from "@/constants/backend"
import { datasources } from "@/stores/builder"

$params
$goto

const buildNewQuery = ({ datasourceId, isRestQuery }) => {
  let query = {
    name: "Untitled query",
    transformer: "return data",
    schema: {},
    datasourceId,
    parameters: [],
    fields: {},
    queryVerb: "read",
  }
  if (isRestQuery) {
    query.flags = {}
    query.fields = { disabledHeaders: {}, headers: {} }
  }
  return query
}

$: datasource = $datasources.list.find((ds) => ds._id === $params.datasourceId)
$: {
  if (!datasource) {
    $goto("../../../")
  }
}
$: isRestQuery = datasource?.source === IntegrationTypes.REST
$: query = buildNewQuery({ datasourceId: $params.datasourceId, isRestQuery })
$: {
  if (isRestQuery) {
    $goto(`../../../../apis/query/new/${$params.datasourceId}`)
  }
}
</script>

{#if datasource && query}
  {#if isRestQuery}
    <RestQueryViewer />
  {:else}
    <QueryViewer {query} />
  {/if}
{/if}
