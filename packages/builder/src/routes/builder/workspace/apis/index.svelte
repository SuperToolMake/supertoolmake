<script lang="ts">
import { goto } from "@roxi/routify"
import { onMount } from "svelte"
import { apiNavigation } from "@/stores/builder/apiNavigation"

onMount(() => {
  const { firstQueryId, firstConnectorId } = $apiNavigation
  const base = "/builder/workspace/apis"
  if (firstQueryId) {
    $goto(`${base}/query/[queryId]`, { queryId: firstQueryId }, { mode: "replace" })
  } else if (firstConnectorId) {
    $goto(
      `${base}/datasource/[datasourceId]`,
      { datasourceId: firstConnectorId },
      { mode: "replace" }
    )
  } else {
    $goto(`${base}/new`, {}, { mode: "replace" })
  }
})
</script>
