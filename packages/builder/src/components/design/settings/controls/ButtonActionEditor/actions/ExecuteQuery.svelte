<script>
import { Checkbox, Layout, Select } from "@supertoolmake/bbui"
import DrawerBindableInput from "@/components/common/bindings/DrawerBindableInput.svelte"
import IntegrationQueryEditor from "@/components/integration/index.svelte"
import BindingBuilder from "@/components/integration/QueryBindingBuilder.svelte"
import { queryDatasources, integrations, queries } from "@/stores/builder"

export let parameters
export let bindings = []

$: datasource = $queryDatasources.byId.get(parameters.datasourceId)
$: availableQueries = $queries.list.filter((query) => query.datasourceId === datasource?._id)
$: query = availableQueries.find((q) => q._id === parameters.queryId)
$: definition = datasource && query && $integrations[datasource.source]?.query[query.queryVerb]

// Ensure query params exist so they can be bound
$: {
  if (!parameters.queryParams) {
    parameters.queryParams = {}
  }
}
</script>

<Layout gap="XS" noPadding>
  <Select
    label="Datasource"
    value={parameters.datasourceId}
    on:change={event => {
      if (event.detail !== parameters.datasourceId) {
        parameters.datasourceId = event.detail
        parameters.queryId = undefined
        parameters.queryParams = {}
      }
    }}
    options={$queryDatasources.list}
    getOptionLabel={source => source.name}
    getOptionValue={source => source._id}
  />

  {#if datasource}
    <Select
      label="Query"
      bind:value={parameters.queryId}
      options={availableQueries}
      getOptionLabel={query => query.name}
      getOptionValue={query => query._id}
    />
    <Checkbox
      text="Do not display default notification"
      bind:value={parameters.notificationOverride}
    />
    {#if query}
      <Checkbox text="Require confirmation" bind:value={parameters.confirm} />

      {#if parameters.confirm}
        <div class="params">
          <DrawerBindableInput
            label="Title"
            placeholder="Prompt User"
            value={parameters.customTitleText}
            on:change={e => (parameters.customTitleText = e.detail)}
            {bindings}
          />
          <DrawerBindableInput
            label="Message"
            placeholder="Are you sure you want to continue?"
            value={parameters.confirmText}
            on:change={e => (parameters.confirmText = e.detail)}
            {bindings}
          />

          <DrawerBindableInput
            label="Confirm Text"
            placeholder="Confirm"
            value={parameters.confirmButtonText}
            on:change={e => (parameters.confirmButtonText = e.detail)}
            {bindings}
          />

          <DrawerBindableInput
            label="Cancel Text"
            placeholder="Cancel"
            value={parameters.cancelButtonText}
            on:change={e => (parameters.cancelButtonText = e.detail)}
            {bindings}
          />
        </div>
      {/if}

      {#if query?.parameters?.length > 0}
        <br />
        <div class="params">
          <BindingBuilder
            customParams={parameters.queryParams}
            queryBindings={query.parameters}
            bind:bindings
            onChange={params => (parameters.queryParams = params)}
          />
          <IntegrationQueryEditor
            height={200}
            {query}
            schema={definition}
            editable={false}
            {datasource}
          />
        </div>
      {/if}
    {/if}
  {/if}
</Layout>

<style>
  .params {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-l);
  }
</style>
