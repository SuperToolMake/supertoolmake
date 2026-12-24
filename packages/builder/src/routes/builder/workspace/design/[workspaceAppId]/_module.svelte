<script lang="ts">
import { goto as gotoStore, params } from "@roxi/routify"
import { onMount } from "svelte"
import { screenStore, workspaceAppStore } from "@/stores/builder"

$: goto = $gotoStore
$: appExists = $workspaceAppStore.workspaceApps.some((app) => app._id === $params.workspaceAppId)
$: appScreens = $screenStore.screens.filter((s) => s.workspaceAppId === $params.workspaceAppId)

const fallback = () => {
  const screenId = appScreens[0]?._id
  if (screenId) {
    screenStore.select(screenId)
    goto("./[screenId]", { screenId })
    return
  }

  goto("../new")
}

$: if ($params.workspaceAppId && !appExists) {
  goto("../../design", {}, { mode: "replace" })
}

$: if (appExists && $params.screenId && !appScreens.some((s) => s._id === $params.screenId)) {
  fallback()
}

onMount(() => {
  if (!appExists) {
    return
  }

  workspaceAppStore.select($params.workspaceAppId)
  if (!$params.screenId) {
    fallback()
  }
})
</script>

<slot />
