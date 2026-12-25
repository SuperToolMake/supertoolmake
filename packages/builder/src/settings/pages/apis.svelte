<script>
import { Body, Button, Heading, Layout, notifications } from "@supertoolmake/bbui"
import { cloneDeep } from "lodash/fp"
import { onMount } from "svelte"
import KeyValueBuilder from "@/components/integration/KeyValueBuilder.svelte"
import RestAuthenticationBuilder from "@/routes/builder/workspace/data/datasource/[datasourceId]/_components/panels/Authentication/RestAuthenticationBuilder.svelte"
import { bb } from "@/stores/bb"
import { workspaceApis } from "@/stores/builder"

let config = {}
let originalConfig = {}
let revision
let initialized = false
let saving = false

const updateConfig = (updates) => {
  config = { ...config, ...updates }
}

const updateEntries = ({ key, entries }) => {
  const values = entries.reduce((result, entry) => {
    const name = `${entry?.name || ""}`.trim()
    if (name) {
      result[name] = entry.value
    }
    return result
  }, {})
  updateConfig({ [key]: values })
}

const save = async () => {
  saving = true
  try {
    await workspaceApis.save({ config, _rev: revision })
    notifications.success("API settings saved successfully")
    bb.hideSettings()
  } catch (error) {
    notifications.error(`Error saving API settings: ${error.message}`)
  } finally {
    saving = false
  }
}

onMount(async () => {
  try {
    const response = await workspaceApis.fetch()
    revision = response._rev
    config = cloneDeep(response.config)
    originalConfig = cloneDeep(config)
    initialized = true
  } catch (error) {
    notifications.error(`Error loading API settings: ${error.message}`)
  }
})

$: hasChanges = initialized && JSON.stringify(config) !== JSON.stringify(originalConfig)
</script>

<Layout noPadding gap="L">
  <Layout noPadding gap="XS">
    <Heading size="S">Authentication</Heading>
    <Body size="S">Authentication configurations are available to every REST API query.</Body>
    <RestAuthenticationBuilder
      authConfigs={config.authConfigs || []}
      on:change={(event) => updateConfig({ authConfigs: event.detail })}
    />
  </Layout>

  <Layout noPadding gap="XS">
    <Heading size="S">Headers</Heading>
    <Body size="S">Select these headers on individual requests to send them.</Body>
    {#if initialized}
      <KeyValueBuilder
        name="header"
        object={config.defaultHeaders || {}}
        onChange={entries => updateEntries({ key: "defaultHeaders", entries })}
      />
    {/if}
  </Layout>

  <Layout noPadding gap="XS">
    <Heading size="S">Variables</Heading>
    <Body size="S">Static variables are available to every REST API query.</Body>
    {#if initialized}
      <KeyValueBuilder
        object={config.staticVariables || {}}
        onChange={entries => updateEntries({ key: "staticVariables", entries })}
      />
    {/if}
  </Layout>

  <div class="actions">
    <Button cta disabled={!hasChanges || saving} on:click={save}>Save</Button>
  </div>
</Layout>

<style>
  .actions {
    display: flex;
    justify-content: flex-end;
  }
</style>
