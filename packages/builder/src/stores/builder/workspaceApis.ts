import {
  type Datasource,
  SourceName,
  type UpdateQueryVariablesRequest,
  type UpdateWorkspaceAPIRequest,
  WORKSPACE_API_CONFIG_ID,
  type WorkspaceAPIResponse,
} from "@supertoolmake/types"
import { writable } from "svelte/store"
import { API } from "@/api"

interface WorkspaceAPIState {
  datasource: Datasource
  loading: boolean
}

const store = writable<WorkspaceAPIState>({
  datasource: {
    _id: WORKSPACE_API_CONFIG_ID,
    type: "datasource",
    source: SourceName.REST,
    name: "APIs",
    config: {},
  },
  loading: false,
})

const applyResponse = (response: WorkspaceAPIResponse) => {
  store.update((state) => ({
    datasource: { ...state.datasource, _rev: response._rev, config: response.config },
    loading: false,
  }))
  return response
}

export const workspaceApis = {
  subscribe: store.subscribe,
  async fetch() {
    store.update((state) => ({ ...state, loading: true }))
    try {
      return applyResponse(await API.getWorkspaceAPI())
    } catch (error) {
      store.update((state) => ({ ...state, loading: false }))
      throw error
    }
  },
  async save(request: UpdateWorkspaceAPIRequest) {
    return applyResponse(await API.saveWorkspaceAPI(request))
  },
  async updateQueryVariables(request: UpdateQueryVariablesRequest) {
    return applyResponse(await API.updateQueryVariables(request))
  },
}
