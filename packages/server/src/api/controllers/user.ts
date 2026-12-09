import { context, db as dbCore } from "@supertoolmake/backend-core"
import type {
  ContextUserMetadata,
  Ctx,
  DeleteUserMetadataResponse,
  FetchUserMetadataResponse,
  FindUserMetadataResponse,
  UpdateSelfMetadataRequest,
  UpdateSelfMetadataResponse,
  UpdateUserMetadataRequest,
  UpdateUserMetadataResponse,
  UserCtx,
} from "@supertoolmake/types"
import { InternalTables, USER_METDATA_PREFIX } from "../../db/utils"
import sdk from "../../sdk"
import { stripSensitiveUserFields } from "../../utilities/sensitiveUserFields"
import { getFullUser } from "../../utilities/users"

const userPrefix = `${dbCore.DocumentType.USER}${dbCore.SEPARATOR}`
const userMetadataPrefix = `${USER_METDATA_PREFIX}${userPrefix}`

const isUserMetadataId = (id?: string) =>
  typeof id === "string" &&
  ((id.startsWith(userPrefix) && id.length > userPrefix.length) ||
    (id.startsWith(userMetadataPrefix) && id.length > userMetadataPrefix.length))

export async function fetchMetadata(ctx: Ctx<void, FetchUserMetadataResponse>) {
  ctx.body = await sdk.users.fetchMetadata()
}

export async function updateSelfMetadata(
  ctx: UserCtx<UpdateSelfMetadataRequest, UpdateSelfMetadataResponse>
) {
  // overwrite the ID with current users
  ctx.request.body._id = ctx.user?._id
  // make sure no stale rev
  delete ctx.request.body._rev
  // make sure no csrf token
  delete ctx.request.body.csrfToken
  await updateMetadata(ctx)
}

export async function updateMetadata(
  ctx: UserCtx<UpdateUserMetadataRequest, UpdateUserMetadataResponse>
) {
  const db = context.getWorkspaceDB()
  const user = ctx.request.body
  if (!isUserMetadataId(user._id)) {
    ctx.throw(400, "Invalid user metadata document ID")
  }
  const metadata: ContextUserMetadata = {
    _id: user._id,
    _rev: user._rev,
    tableId: InternalTables.USER_METADATA,
    tenantId: user.tenantId,
    email: user.email,
    userId: user.userId,
    firstName: user.firstName,
    lastName: user.lastName,
    roleId: user.roleId,
    status: user.status,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    appFavourites: user.appFavourites,
    appSort: user.appSort,
    lastVisitedWorkspaceId: user.lastVisitedWorkspaceId,
    tours: user.tours,
    defaultLayout: user.defaultLayout,
  }
  stripSensitiveUserFields(metadata)
  ctx.body = await db.put(metadata)
}

export async function destroyMetadata(ctx: UserCtx<void, DeleteUserMetadataResponse>) {
  const db = context.getWorkspaceDB()
  if (!isUserMetadataId(ctx.params.id)) {
    ctx.throw(400, "Invalid user metadata document ID")
  }
  try {
    const dbUser = await sdk.users.get(ctx.params.id)
    await db.remove(dbUser._id!, dbUser._rev)
  } catch {
    // error just means the global user has no config in this app
  }
  ctx.body = {
    message: `User metadata ${ctx.params.id} deleted.`,
  }
}

export async function findMetadata(ctx: UserCtx<void, FindUserMetadataResponse>) {
  ctx.body = await getFullUser(ctx.params.id)
}
