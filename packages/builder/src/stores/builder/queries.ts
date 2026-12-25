import type {
  ImportRestQueryInfoRequest,
  ImportRestQueryInfoResponse,
  ImportRestQueryRequest,
  PreviewQueryResponse,
  Query,
  QueryPreview,
  QuerySchema,
  SaveQueryRequest,
} from "@supertoolmake/types"
import { derived, get, type Writable } from "svelte/store"
import { API } from "@/api"
import { duplicateName } from "@/helpers/duplicate"
import { DerivedBudiStore } from "@/stores/BudiStore"
import { queryDatasources } from "./datasources"
import { integrations } from "./integrations"

const sortQueries = (queryList: Query[]) => {
  queryList.sort((q1, q2) => {
    return q1.name.localeCompare(q2.name)
  })
}

const skipUnsavedPromptIds = new Set<string>()

interface BuilderQueryStore {
  list: Query[]
  selectedQueryId: string | null
}

interface DerivedQueryStore extends BuilderQueryStore {
  selected?: Query
}

export class QueryStore extends DerivedBudiStore<BuilderQueryStore, DerivedQueryStore> {
  constructor() {
    const makeDerivedStore = (store: Writable<BuilderQueryStore>) => {
      return derived(store, ($store): DerivedQueryStore => {
        return {
          list: $store.list,
          selectedQueryId: $store.selectedQueryId,
          selected: $store.list?.find((q) => q._id === $store.selectedQueryId),
        }
      })
    }

    super(
      {
        list: [],
        selectedQueryId: null,
      },
      makeDerivedStore
    )

    this.select = this.select.bind(this)
  }

  async fetch() {
    const queries = await API.getQueries()
    sortQueries(queries)
    this.store.update((state) => ({
      ...state,
      list: queries,
    }))
  }

  async save(datasourceId: string, query: SaveQueryRequest) {
    const datasource = get(queryDatasources).byId.get(datasourceId)
    if (datasource) {
      const definition = get(integrations)[datasource.source]?.query[query.queryVerb]
      if (definition?.readable !== undefined) {
        query.readable = definition.readable
      }
    }
    query.datasourceId = datasourceId
    const selectedAtStart = get(this.store).selectedQueryId
    const savedQuery = await API.saveQuery(query)
    this.store.update((state) => {
      const idx = state.list.findIndex((query) => query._id === savedQuery._id)
      const queries = state.list
      if (idx >= 0) {
        queries.splice(idx, 1, savedQuery)
      } else {
        queries.push(savedQuery)
      }
      sortQueries(queries)
      return {
        ...state,
        list: queries,
        selectedQueryId:
          state.selectedQueryId === selectedAtStart
            ? savedQuery._id || null
            : state.selectedQueryId,
      }
    })
    return savedQuery
  }

  async importQueries(data: ImportRestQueryRequest) {
    return await API.importQueries(data)
  }

  async fetchImportInfo(data: ImportRestQueryInfoRequest): Promise<ImportRestQueryInfoResponse> {
    return await API.getImportInfo(data)
  }

  select(id: string | null) {
    this.store.update((state) => ({
      ...state,
      selectedQueryId: id,
    }))
  }

  async preview(query: QueryPreview): Promise<PreviewQueryResponse> {
    const result = await API.previewQuery(query)
    // Assume all the fields are strings and create a basic schema from the
    // unique fields returned by the server
    const schema: Record<string, QuerySchema> = {}
    for (const [field, metadata] of Object.entries(result.schema)) {
      schema[field] = (metadata as QuerySchema) || { type: "string" }
    }
    return { ...result, schema, rows: result.rows || [] }
  }

  async delete(query: Query) {
    if (!(query._id && query._rev)) {
      throw new Error("Query ID or Revision is missing")
    }
    await API.deleteQuery(query._id, query._rev)
    this.store.update((state) => ({
      ...state,
      list: state.list.filter((existing) => existing._id !== query._id),
    }))
    skipUnsavedPromptIds.delete(query._id)
  }

  async duplicate(query: Query) {
    const list = get(this.store).list
    const newQuery = { ...query }
    const datasourceId = query.datasourceId

    delete newQuery._id
    delete newQuery._rev
    newQuery.name = duplicateName(
      query.name,
      list.map((q) => q.name)
    )

    return await this.save(datasourceId, newQuery)
  }

  removeDatasourceQueries(datasourceId: string) {
    this.store.update((state) => {
      state.list
        .filter((query) => query.datasourceId === datasourceId)
        .forEach((query) => {
          if (query._id) {
            skipUnsavedPromptIds.delete(query._id)
          }
        })
      return {
        ...state,
        list: state.list.filter((table) => table.datasourceId !== datasourceId),
      }
    })
  }

  init = this.fetch
}

export const queries = new QueryStore()
