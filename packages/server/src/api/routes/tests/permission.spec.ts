import { roles } from "@supertoolmake/backend-core"
import { PermissionLevel } from "@supertoolmake/types"
import { InternalTables } from "../../../db/utils"
import sdk from "../../../sdk"
import { afterAll as cleanup, getConfig, getRequest } from "./utilities"

describe("table permissions", () => {
  const config = getConfig()
  const request = getRequest()
  // well-formed table IDs are enough here - permission checks run before
  // any table data is read
  const tableId = "ta_public_access_test"

  beforeAll(async () => {
    await config.init()
  })

  afterAll(() => cleanup())

  it("rejects setting a table to public through the API", async () => {
    await config.api.permission.add(
      {
        roleId: roles.BUILTIN_ROLE_IDS.PUBLIC,
        resourceId: tableId,
        level: PermissionLevel.READ,
      },
      { status: 400 }
    )
    await config.api.permission.add(
      {
        roleId: roles.BUILTIN_ROLE_IDS.PUBLIC,
        resourceId: InternalTables.USER_METADATA,
        level: PermissionLevel.WRITE,
      },
      { status: 400 }
    )
  })

  it("reports public as an excluded role for tables", async () => {
    const res = await config.api.permission.get(tableId)
    expect(res.excludedRoles).toContain(roles.BUILTIN_ROLE_IDS.PUBLIC)
  })

  it("does not allow unauthenticated access to a table set to public", async () => {
    // simulate pre-existing data where the table was set to public directly
    await config.doInContext(undefined, async () => {
      await sdk.permissions.setPermissions(tableId, {
        readRole: roles.BUILTIN_ROLE_IDS.PUBLIC,
        writeRole: roles.BUILTIN_ROLE_IDS.PUBLIC,
      })
    })

    await request
      .get(`/api/${tableId}/rows`)
      .set(config.publicHeaders({ prodApp: false }))
      .expect(401)
    await request
      .post(`/api/${tableId}/rows`)
      .set(config.publicHeaders({ prodApp: false }))
      .send({ name: "test" })
      .expect(401)
  })

  it("still allows public access to be revoked from a table", async () => {
    await config.api.permission.revoke(
      {
        roleId: roles.BUILTIN_ROLE_IDS.PUBLIC,
        resourceId: tableId,
        level: PermissionLevel.READ,
      },
      { status: 200 }
    )
    await config.api.permission.revoke(
      {
        roleId: roles.BUILTIN_ROLE_IDS.PUBLIC,
        resourceId: tableId,
        level: PermissionLevel.WRITE,
      },
      { status: 200 }
    )
  })
})
