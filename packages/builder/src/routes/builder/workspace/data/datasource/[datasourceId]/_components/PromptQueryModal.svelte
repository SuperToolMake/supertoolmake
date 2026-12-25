<script>
import { Body, Heading, Modal, ModalContent } from "@supertoolmake/bbui"
import { goto as gotoStore, params as paramsStore } from "@roxi/routify"
import { datasources } from "@/stores/builder"

let modal
$: params = $paramsStore
$: goto = $gotoStore
$: if (params.promptQuery === "true" && modal) {
  modal.show()
}
$: selectedDatasource = $datasources.selected
$: confirmText = selectedDatasource?.source === "REST" ? "Add action" : "Create new query"
</script>

<Modal
  bind:this={modal}
  on:cancel={() => goto("$leaf", { datasourceId: params.datasourceId }, { mode: "replace" })}
>
  <ModalContent
    size="L"
    cancelText="Cancel"
    {confirmText}
    onConfirm={() =>
      goto("../../../query/new/[datasourceId]", { datasourceId: params.datasourceId }, { mode: "replace" })}
    showCloseIcon={false}
  >
    <div slot="header" class="header">
      <Heading size="M">You're ready to query your data!</Heading>
    </div>
    <div class="body">
      <Body>Your database is connected and ready to use.</Body>
      <Body
        >Create a query using <span>Create</span>, <span>Read</span>,
        <span>Update</span>
        and <span>Delete</span> functions.</Body
      >
    </div>
  </ModalContent>
</Modal>

<style>
  .header {
    display: flex;
    align-items: center;
  }

  .body :global(p:first-child) {
    margin-bottom: 16px;
  }

  .body :global(span) {
    font-weight: bold;
  }
</style>
