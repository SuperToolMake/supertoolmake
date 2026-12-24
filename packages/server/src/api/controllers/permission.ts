import { context, permissions, roles } from "@supertoolmake/backend-core"
import type {
  AddPermissionRequest,
  AddPermissionResponse,
  FetchBuiltinPermissionsResponse,
  FetchPermissionLevelsRequest,
  FetchResourcePermissionInfoResponse,
  GetResourcePermsResponse,
  RemovePermissionRequest,
  RemovePermissionResponse,
  ResourcePermissionInfo,
  UserCtx,
} from "@supertoolmake/types"
import sdk from "../../sdk"
import { PermissionUpdateType } from "../../sdk/workspace/permissions"
import {
  CURRENTLY_SUPPORTED_LEVELS,
  getBasePermissions,
  isTableResource,
} from "../../utilities/security"

const SUPPORTED_LEVELS = CURRENTLY_SUPPORTED_LEVELS

export async function fetchBuiltin(ctx: UserCtx<void, FetchBuiltinPermissionsResponse>) {
  ctx.body = Object.values(permissions.getBuiltinPermissions())
}

export async function fetchLevels(ctx: UserCtx<void, FetchPermissionLevelsRequest>) {
  // for now only provide the read/write perms externally
  ctx.body = SUPPORTED_LEVELS
}

export async function fetch(ctx: UserCtx<void, FetchResourcePermissionInfoResponse>) {
  const db = context.getWorkspaceDB()
  const dbRoles = await sdk.permissions.getAllDBRoles(db)
  const permissions: Record<string, Record<string, string>> = Object.create(null)
  // create an object with structure role ID -> resource ID -> level
  for (const role of dbRoles) {
    if (!role.permissions) {
      continue
    }
    const roleId = roles.getExternalRoleID(role._id!, role.version)
    if (!roleId) {
      ctx.throw(400, "Unable to retrieve role")
    }
    for (const [resource, levelArr] of Object.entries(role.permissions)) {
      const levels: string[] = Array.isArray(levelArr) ? levelArr : [levelArr]
      const perms: Record<string, string> = permissions[resource] || Object.create(null)
      levels.forEach((level) => (perms[level] = roleId!))
      permissions[resource] = perms
    }
  }
  // apply the base permissions
  const finalPermissions: FetchResourcePermissionInfoResponse = Object.create(null)
  for (const [resource, permission] of Object.entries(permissions)) {
    const basePerms = getBasePermissions(resource)
    finalPermissions[resource] = Object.assign(Object.create(null), basePerms, permission)
  }
  ctx.body = finalPermissions
}

export async function getResourcePerms(ctx: UserCtx<void, GetResourcePermsResponse>) {
  const resourceId = ctx.params.resourceId
  const resourcePermissions = await sdk.permissions.getResourcePerms(resourceId)

  const isTable = isTableResource(resourceId)

  ctx.body = {
    permissions: Object.entries(resourcePermissions).reduce(
      (p, [level, role]) => {
        p[level] = {
          role: role.role,
          permissionType: role.type,
        }
        return p
      },
      {} as Record<string, ResourcePermissionInfo>
    ),
    excludedRoles: isTable ? [roles.BUILTIN_ROLE_IDS.PUBLIC] : undefined,
  }
}

export async function addPermission(ctx: UserCtx<void, AddPermissionResponse>) {
  const params: AddPermissionRequest = ctx.params
  const isPublicRole =
    roles.getDBRoleID(params.roleId) === roles.getDBRoleID(roles.BUILTIN_ROLE_IDS.PUBLIC)
  if (isPublicRole && isTableResource(params.resourceId)) {
    ctx.throw(400, "Public access cannot be set on tables")
  }
  await sdk.permissions.updatePermissionOnRole(params, PermissionUpdateType.ADD)
  ctx.body = { message: "Permission added." }
}

export async function removePermission(ctx: UserCtx<void, RemovePermissionResponse>) {
  const params: RemovePermissionRequest = ctx.params
  await sdk.permissions.updatePermissionOnRole(params, PermissionUpdateType.REMOVE)
  ctx.body = { message: "Permission removed." }
}
