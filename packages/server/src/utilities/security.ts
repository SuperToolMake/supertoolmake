import { DocumentType, permissions, roles } from "@supertoolmake/backend-core"
import { getDocumentType } from "@supertoolmake/shared-core"
import { InternalTables } from "../db/utils"

export const CURRENTLY_SUPPORTED_LEVELS: string[] = [
  permissions.PermissionLevel.WRITE,
  permissions.PermissionLevel.READ,
  permissions.PermissionLevel.EXECUTE,
]

export function getPermissionType(resourceId: string) {
  const docType = getDocumentType(resourceId)
  switch (docType) {
    case DocumentType.TABLE:
    case DocumentType.ROW:
    case DocumentType.DATASOURCE_PLUS:
      return permissions.PermissionType.TABLE
    case DocumentType.QUERY:
    case DocumentType.DATASOURCE:
      return permissions.PermissionType.QUERY
    default:
      // legacy views don't have an ID, will end up here
      return permissions.PermissionType.LEGACY_VIEW
  }
}

/**
 * Whether the resource is governed by table permissions - this covers internal
 * tables, external (SQL) tables and their rows.
 */
export function isTableResource(resourceId: string) {
  return getPermissionType(resourceId) === permissions.PermissionType.TABLE
}

/**
 *  works out the basic permissions based on builtin roles for a resource, using its ID
 */
export function getBasePermissions(resourceId: string): Record<string, string> {
  const isInternalTable = (Object.values(InternalTables) as string[]).includes(resourceId)
  if (isInternalTable) {
    return {
      [permissions.PermissionLevel.READ]: roles.BUILTIN_ROLE_IDS.ADMIN,
      [permissions.PermissionLevel.WRITE]: roles.BUILTIN_ROLE_IDS.ADMIN,
    }
  }
  const type = getPermissionType(resourceId)
  const basePermissions: Record<string, string> = {}
  for (const [roleId, role] of Object.entries(roles.getBuiltinRoles())) {
    if (!role.permissionId) {
      continue
    }

    const perms = permissions.getBuiltinPermissionByID(role.permissionId)
    if (!perms) {
      continue
    }

    const typedPermission = perms.permissions.find((perm) => perm.type === type)
    if (!typedPermission) {
      continue
    }

    if (CURRENTLY_SUPPORTED_LEVELS.includes(typedPermission.level)) {
      const level = typedPermission.level
      basePermissions[level] = roles.lowerBuiltinRoleID(basePermissions[level], roleId)
      if (permissions.isPermissionLevelHigherThanRead(level)) {
        basePermissions[permissions.PermissionLevel.READ] = roles.lowerBuiltinRoleID(
          basePermissions[permissions.PermissionLevel.READ],
          roleId
        )
      }
    }
  }
  return basePermissions
}
