<script>
import { goto, params } from "@roxi/routify"
import { onMount } from "svelte"
import { screenStore } from "@/stores/builder"

onMount(() => {
  const screenId = `screen_${$params.id}`
  const screen = $screenStore.screens.find((s) => s._id === screenId)
  if (!screen) {
    $goto("/builder/workspace/design", {}, { mode: "replace" })
    return
  }
  $goto(
    "/builder/workspace/design/[workspaceAppId]/[screenId]",
    { workspaceAppId: screen.workspaceAppId, screenId },
    { mode: "replace" }
  )
})
</script>
