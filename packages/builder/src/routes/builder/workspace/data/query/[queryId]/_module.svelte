<script lang="ts">
import { params } from "@roxi/routify"
import { queries } from "@/stores/builder"

const validate = (id: string) => id === "new" || $queries.list?.some((q) => q._id === id)

const setQueryId = (queryId: string) => {
  if (validate(queryId)) {
    queries.select(queryId)
  }
}

$: setQueryId($params.queryId)
</script>

{#key $queries.selectedQueryId}
  <slot />
{/key}
