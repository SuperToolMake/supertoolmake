import { helpers } from "@supertoolmake/shared-core"
import { type Datasource, SourceName, WORKSPACE_API_CONFIG_ID } from "@supertoolmake/types"
import { derived } from "svelte/store"
import { datasources } from "./datasources"
import { queries } from "./queries"

export const isApiConnector = (datasource: Datasource) =>
  datasource.source !== SourceName.REST && !helpers.isSQL(datasource)

export const sortByDatasourceName = (a: Datasource, b: Datasource) =>
  (a.name || "").localeCompare(b.name || "", undefined, { sensitivity: "base" })

export const apiNavigation = derived([datasources, queries], ([$datasources, $queries]) => {
  const restIds = new Set([WORKSPACE_API_CONFIG_ID])
  for (const datasource of $datasources.list) {
    if (datasource.source === SourceName.REST && datasource._id) {
      restIds.add(datasource._id)
    }
  }
  const restQueries = $queries.list.filter((query) => restIds.has(query.datasourceId))
  const firstQueryId = restQueries.find((query) => query._id)?._id
  const firstConnectorId = $datasources.list
    .filter(isApiConnector)
    .sort(sortByDatasourceName)
    .find((datasource) => datasource._id)?._id

  return {
    restQueries,
    firstQueryId,
    firstConnectorId,
    hasApis: !!(firstQueryId || firstConnectorId),
  }
})
