import type {
  UpdateQueryVariablesRequest,
  UpdateWorkspaceAPIRequest,
  WorkspaceAPIResponse,
} from "@supertoolmake/types"
import type { BaseAPIClient } from "./types"

export interface WorkspaceAPIEndpoints {
  getWorkspaceAPI: () => Promise<WorkspaceAPIResponse>
  updateQueryVariables: (request: UpdateQueryVariablesRequest) => Promise<WorkspaceAPIResponse>
  saveWorkspaceAPI: (request: UpdateWorkspaceAPIRequest) => Promise<WorkspaceAPIResponse>
}

export const buildWorkspaceAPIEndpoints = (API: BaseAPIClient): WorkspaceAPIEndpoints => ({
  getWorkspaceAPI: async () => await API.get({ url: "/api/workspace/apis" }),
  updateQueryVariables: async (request) =>
    await API.put({ url: "/api/workspace/apis/variables", body: request }),
  saveWorkspaceAPI: async (request) => await API.put({ url: "/api/workspace/apis", body: request }),
})
