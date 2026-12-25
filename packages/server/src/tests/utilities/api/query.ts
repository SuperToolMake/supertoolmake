import { constants } from "@supertoolmake/backend-core"
import type {
  ExecuteQueryRequest,
  ExecuteV2QueryResponse,
  PreviewQueryRequest,
  PreviewQueryResponse,
  Query,
  UpdateQueryVariablesRequest,
  UpdateWorkspaceAPIRequest,
  WorkspaceAPIResponse,
} from "@supertoolmake/types"
import { type Expectations, TestAPI } from "./base"

export class QueryAPI extends TestAPI {
  getWorkspaceAPI = () => this._get<WorkspaceAPIResponse>("/api/workspace/apis")

  saveWorkspaceAPI = ({
    body,
    expectations,
  }: {
    body: UpdateWorkspaceAPIRequest
    expectations?: Expectations
  }) => this._put<WorkspaceAPIResponse>("/api/workspace/apis", { body, expectations })

  updateQueryVariables = ({
    body,
    expectations,
  }: {
    body: UpdateQueryVariablesRequest
    expectations?: Expectations
  }) => this._put<WorkspaceAPIResponse>("/api/workspace/apis/variables", { body, expectations })

  save = async (body: Query, expectations?: Expectations): Promise<Query> => {
    return await this._post<Query>(`/api/queries`, { body, expectations })
  }

  execute = async (
    queryId: string,
    body?: ExecuteQueryRequest,
    expectations?: Expectations
  ): Promise<ExecuteV2QueryResponse> => {
    return await this._post<ExecuteV2QueryResponse>(`/api/v2/queries/${queryId}`, {
      body,
      expectations,
    })
  }

  preview = async (queryPreview: PreviewQueryRequest, expectations?: Expectations) => {
    return await this._post<PreviewQueryResponse>(`/api/queries/preview`, {
      body: queryPreview,
      expectations,
    })
  }

  delete = async (query: Query, expectations?: Expectations) => {
    return await this._delete(`/api/queries/${query._id!}/${query._rev!}`, {
      expectations,
    })
  }

  get = async (queryId: string, expectations?: Expectations) => {
    return await this._get<Query>(`/api/queries/${queryId}`, { expectations })
  }

  getProd = async (queryId: string, expectations?: Expectations) => {
    return await this._get<Query>(`/api/queries/${queryId}`, {
      expectations,
      headers: {
        [constants.Header.WORKSPACE_ID]: this.config.getProdWorkspaceId(),
      },
    })
  }

  fetch = async (expectations?: Expectations) => {
    return await this._get<Query[]>(`/api/queries`, { expectations })
  }
}
