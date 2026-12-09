import { db, roles, utils } from "@supertoolmake/backend-core"
import type { UserMetadata } from "@supertoolmake/types"
import { SSOProviderType, type UserSSO } from "@supertoolmake/types"
import * as setup from "./utilities"
import { checkPermissionsEndpoint } from "./utilities/TestFunctions"

jest.mock("../../../utilities/workerRequests", () => ({
  getGlobalUsers: jest.fn(() => {
    return {}
  }),
  getGlobalSelf: jest.fn(() => {
    return {}
  }),
  deleteGlobalUser: jest.fn(),
}))

describe("/users", () => {
  const request = setup.getRequest()
  const config = setup.getConfig()

  afterAll(setup.afterAll)

  beforeAll(async () => {
    await config.init()
  })

  describe("fetch", () => {
    it("returns a list of users from an instance db", async () => {
      const id1 = `us_${utils.newid()}`
      const id2 = `us_${utils.newid()}`
      await config.createUser({ _id: id1 })
      await config.createUser({ _id: id2 })

      const res = await config.api.user.fetch()
      const ids = res.map((u) => u._id)
      expect(ids).toContain(`ro_ta_users_${id1}`)
      expect(ids).toContain(`ro_ta_users_${id2}`)
    })

    it("should apply authorization to endpoint", async () => {
      await config.createUser()
      await checkPermissionsEndpoint({
        config,
        request,
        method: "GET",
        url: `/api/users/metadata`,
        passRole: roles.BUILTIN_ROLE_IDS.ADMIN,
        failRole: roles.BUILTIN_ROLE_IDS.PUBLIC,
      })
    })
  })

  describe("update", () => {
    it("rejects a non-user document ID", async () => {
      const user = await config.createUser()
      await config.api.user.update({ ...user, _id: `qu_${utils.newid()}` }, { status: 400 })
    })

    it("does not write unrelated document fields from user metadata", async () => {
      const user = await config.createUser()
      const metadata = {
        ...user,
        _rev: undefined,
        type: "automation",
        definition: { trigger: { stepId: "APP" } },
        tableId: "ta_attacker",
      }

      const { id } = await config.api.user.update(metadata)
      const stored = await db.getDB(config.getDevWorkspaceId()).get<UserMetadata>(id)
      expect(stored).not.toHaveProperty("type")
      expect(stored).not.toHaveProperty("definition")
      expect(stored.tableId).toBe("ta_users")
    })

    it("should be able to update the user", async () => {
      const user: UserMetadata = await config.createUser({
        _id: `us_update${utils.newid()}`,
      })
      user.roleId = roles.BUILTIN_ROLE_IDS.BASIC
      delete user._rev
      const res = await config.api.user.update(user)
      expect(res.ok).toEqual(true)
    })

    it("should be able to update the user multiple times", async () => {
      const user = await config.createUser()
      delete user._rev

      const res1 = await config.api.user.update({
        ...user,
        roleId: roles.BUILTIN_ROLE_IDS.BASIC,
      })
      const res2 = await config.api.user.update({
        ...user,
        _rev: res1.rev,
        roleId: roles.BUILTIN_ROLE_IDS.ADMIN,
      })
      expect(res2.ok).toEqual(true)
    })

    it("should strip sensitive fields from user metadata updates", async () => {
      const user = await config.createUser()
      const metadata: UserMetadata & Partial<UserSSO> = {
        ...user,
        oauth2: { accessToken: "access", refreshToken: "refresh" },
        provider: "google",
        providerType: SSOProviderType.GOOGLE,
        profile: { displayName: "Metadata User" },
        thirdPartyProfile: { id: "external" },
        ssoId: "sso-user",
        forceResetPassword: false,
      }
      delete metadata._rev

      await config.api.user.update(metadata)

      const found = await config.api.user.find(user._id!)
      for (const field of [
        "oauth2",
        "provider",
        "providerType",
        "profile",
        "thirdPartyProfile",
        "ssoId",
        "forceResetPassword",
      ]) {
        expect(found).not.toHaveProperty(field)
      }
    })

    it("should require the _rev field for multiple updates", async () => {
      const user = await config.createUser()
      delete user._rev

      await config.api.user.update({
        ...user,
        roleId: roles.BUILTIN_ROLE_IDS.BASIC,
      })
      await config.api.user.update(
        { ...user, roleId: roles.BUILTIN_ROLE_IDS.ADMIN },
        { status: 409 }
      )
    })
  })

  describe("destroy", () => {
    it("rejects a non-user document ID", async () => {
      await config.api.user.destroy(`qu_${utils.newid()}`, { status: 400 })
    })

    it("should be able to delete the user", async () => {
      const user = await config.createUser()
      const res = await config.api.user.destroy(user._id!)
      expect(res.message).toBeDefined()
    })
  })

  describe("find", () => {
    it("should be able to find the user", async () => {
      const user = await config.createUser()
      const res = await config.api.user.find(user._id!)
      expect(res._id).toEqual(user._id)
      expect(res.roleId).toEqual(roles.BUILTIN_ROLE_IDS.ADMIN)
      expect(res.tableId).toBeDefined()
    })
  })
})
