import type { RestConfig, RestQueryFields } from "@supertoolmake/types"

interface RestConfigOptions {
  workspace: RestConfig
  datasource?: RestConfig
  fields: RestQueryFields
}

export const mergeRestConfig = ({
  workspace,
  datasource,
  fields,
}: RestConfigOptions): RestConfig => {
  const { url, defaultHeaders, ...shared } = workspace
  const local = datasource ?? {}
  const localNames = new Set(local.dynamicVariables?.map(({ name }) => name.toLowerCase()))
  const localAuth = new Set(local.authConfigs?.map(({ _id }) => _id))
  const overrides = new Set(
    [...Object.keys(local.defaultHeaders || {}), ...Object.keys(fields.headers || {})].map((name) =>
      name.toLowerCase()
    )
  )
  const selected = new Set(fields.workspaceHeaders)
  const headers = Object.entries(defaultHeaders || {}).filter(
    ([name]) => selected.has(name) && !overrides.has(name.toLowerCase())
  )

  return {
    ...shared,
    ...local,
    url: datasource ? local.url : url,
    defaultHeaders: { ...Object.fromEntries(headers), ...local.defaultHeaders },
    staticVariables: { ...shared.staticVariables, ...local.staticVariables },
    dynamicVariables: [
      ...(shared.dynamicVariables || []).filter(({ name }) => !localNames.has(name.toLowerCase())),
      ...(local.dynamicVariables || []),
    ],
    authConfigs: [
      ...(shared.authConfigs || []).filter(({ _id }) => !localAuth.has(_id)),
      ...(local.authConfigs || []),
    ],
  }
}
