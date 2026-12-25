import type { RestConfig } from "../../../documents"

export interface WorkspaceAPIResponse {
  _rev?: string
  config: RestConfig
}

export interface UpdateWorkspaceAPIRequest extends WorkspaceAPIResponse {}

export interface UpdateQueryVariablesRequest {
  queryId: string
  variables: Record<string, string>
  originalVariables: Record<string, string>
}
