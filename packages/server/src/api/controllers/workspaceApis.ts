import type {
  UpdateQueryVariablesRequest,
  UpdateWorkspaceAPIRequest,
  UserCtx,
  WorkspaceAPIResponse,
} from "@supertoolmake/types"
import { WORKSPACE_API_CONFIG_ID } from "@supertoolmake/types"
import sdk from "../../sdk"

export async function fetch(ctx: UserCtx<void, WorkspaceAPIResponse>) {
  ctx.body = await sdk.workspaceApis.getResponse()
}

export async function update(ctx: UserCtx<UpdateWorkspaceAPIRequest, WorkspaceAPIResponse>) {
  await sdk.workspaceApis.save(ctx.request.body)
  ctx.body = await sdk.workspaceApis.getResponse()
}

export async function updateQueryVariables(
  ctx: UserCtx<UpdateQueryVariablesRequest, WorkspaceAPIResponse>
) {
  const query = await sdk.queries.find(ctx.request.body.queryId)
  if (query.datasourceId !== WORKSPACE_API_CONFIG_ID) {
    ctx.throw(400, "Expected a workspace API query")
  }
  await sdk.workspaceApis.updateQueryVariables(ctx.request.body)
  ctx.body = await sdk.workspaceApis.getResponse()
}
