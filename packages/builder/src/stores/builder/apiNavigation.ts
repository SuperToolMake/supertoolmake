import { helpers } from "@supertoolmake/shared-core"
import { type Datasource, SourceName } from "@supertoolmake/types"
import { derived } from "svelte/store"
import { queryDatasources } from "./datasources"
import { queries } from "./queries"

export const isApiConnector = (datasource: Datasource) =>
  datasource.source !== SourceName.REST && !helpers.isSQL(datasource)

export const sortByDatasourceName = (a: Datasource, b: Datasource) =>
  (a.name || "").localeCompare(b.name || "", undefined, { sensitivity: "base" })

export const apiNavigation = derived([queryDatasources, queries], ([$sources, $queries]) => {
  const restQueries = $queries.list.filter(
    (query) => $sources.byId.get(query.datasourceId)?.source === SourceName.REST
  )
  const firstQueryId = restQueries.find((query) => query._id)?._id
  const firstConnectorId = $sources.list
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
