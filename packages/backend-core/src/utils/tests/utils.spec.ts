import type { Ctx, Workspace } from "@supertoolmake/types"
import { structures } from "../../../tests"
import { DBTestConfiguration } from "../../../tests/extra"
import { Header } from "../../constants"
import * as db from "../../db"
import env from "../../environment"
import * as utils from "../../utils"
import { newid } from "../../utils"

jest.mock("../../db", () => {
  const actual = jest.requireActual("../../db")
  return {
    ...actual,
    getAllWorkspaces: jest.fn(actual.getAllWorkspaces),
  }
})

describe("utils", () => {
  const config = new DBTestConfiguration()

  describe("getWorkspaceIdFromCtx", () => {
    it("gets workspaceId from header", async () => {
      const ctx = structures.koa.newContext()
      const expected = db.generateWorkspaceID({
        tenantId: config.tenantId,
        random: true,
      })
      ctx.request.headers = {
        [Header.WORKSPACE_ID]: expected,
      }

      const actual = await utils.getWorkspaceIdFromCtx(ctx)
      expect(actual).toBe(expected)
    })

    it("gets workspaceId from body", async () => {
      const ctx = structures.koa.newContext()
      const expected = db.generateWorkspaceID()
      ctx.request.body = {
        appId: expected,
      }

      const actual = await utils.getWorkspaceIdFromCtx(ctx)
      expect(actual).toBe(expected)
    })

    it("gets workspaceId from path", async () => {
      const ctx = structures.koa.newContext()
      const expected = db.generateWorkspaceID()
      ctx.path = `/apps/${expected}`

      const actual = await utils.getWorkspaceIdFromCtx(ctx)
      expect(actual).toBe(expected)
    })

    it("gets workspaceId from url", async () => {
      await config.doInTenant(async () => {
        const url = "http://example.com"
        env._set("PLATFORM_URL", url)

        const ctx = structures.koa.newContext()
        ctx.host = `${config.tenantId}.example.com`

        const expected = db.generateWorkspaceID({
          tenantId: config.tenantId,
          random: true,
        })
        const app = structures.apps.app(expected)

        // set custom url
        const appUrl = newid()
        app.url = `/${appUrl}`
        ctx.path = `/app/${appUrl}`

        jest.mocked(db.getAllWorkspaces).mockResolvedValueOnce([app])

        const actual = await utils.getWorkspaceIdFromCtx(ctx)
        expect(actual).toBe(expected)
      })
    })

    it("uses the only published workspace for a live app URL", async () => {
      await config.doInTenant(async () => {
        const expected = db.generateWorkspaceID({
          tenantId: config.tenantId,
          random: true,
        })
        jest.mocked(db.getAllWorkspaces).mockResolvedValueOnce([{ appId: expected } as Workspace])
        const ctx = structures.koa.newContext()
        ctx.path = "/app/live-app"

        expect(await utils.getWorkspaceIdFromCtx(ctx)).toBe(expected)
      })
    })

    it("does not resolve a live app when there is no published workspace", async () => {
      await config.doInTenant(async () => {
        jest.mocked(db.getAllWorkspaces).mockResolvedValueOnce([])
        const ctx = structures.koa.newContext()
        ctx.path = "/app/live-app"

        expect(await utils.getWorkspaceIdFromCtx(ctx)).toBeUndefined()
      })
    })

    it("gets workspaceId from query params", async () => {
      const ctx = structures.koa.newContext()
      const expected = db.generateWorkspaceID()
      ctx.query = { appId: expected }

      const actual = await utils.getWorkspaceIdFromCtx(ctx)
      expect(actual).toBe(expected)
    })

    it("should return proper appid if the app url is /preview", async () => {
      await config.doInTenant(async () => {
        const ctx = structures.koa.newContext()
        const appId = db.generateWorkspaceID({
          tenantId: config.tenantId,
          random: true,
        })
        const app = structures.apps.app(appId)

        // set custom url
        const appUrl = `preview-${newid()}`
        app.url = `/${appUrl}`
        ctx.path = `/app/${appUrl}`

        jest.mocked(db.getAllWorkspaces).mockResolvedValueOnce([app])

        const actual = await utils.getWorkspaceIdFromCtx(ctx)
        expect(actual).toBe(appId)
      })
    })

    it("throws 403 when header and body have different valid app IDs", async () => {
      const ctx = structures.koa.newContext()

      const appId1 = db.generateWorkspaceID()
      const appId2 = db.generateWorkspaceID({ random: true })

      ctx.request.headers = {
        [Header.WORKSPACE_ID]: appId1,
      }
      ctx.request.body = {
        appId: appId2,
      }

      await expect(utils.getWorkspaceIdFromCtx(ctx)).rejects.toThrow()
      expect(ctx.throw).toHaveBeenCalledTimes(1)
      expect(ctx.throw).toHaveBeenCalledWith(403, "App id conflict")
    })

    it("throws 403 when header and path have different valid app IDs", async () => {
      const ctx = structures.koa.newContext()

      const appId1 = db.generateWorkspaceID()
      const appId2 = db.generateWorkspaceID({ random: true })

      ctx.request.headers = {
        [Header.WORKSPACE_ID]: appId1,
      }
      ctx.path = `/apps/${appId2}`

      await expect(utils.getWorkspaceIdFromCtx(ctx)).rejects.toThrow()
      expect(ctx.throw).toHaveBeenCalledWith(403, "App id conflict")
    })

    it("returns same app ID when found across multiple sources consistently", async () => {
      const ctx = structures.koa.newContext()
      const expected = db.generateWorkspaceID()

      ctx.request.headers = {
        [Header.WORKSPACE_ID]: expected,
      }
      ctx.request.body = {
        appId: expected,
      }
      ctx.query = { appId: expected }

      const actual = await utils.getWorkspaceIdFromCtx(ctx)
      expect(actual).toBe(expected)
    })

    it("ignores invalid app IDs that don't start with app prefix", async () => {
      const ctx = structures.koa.newContext()
      const validAppId = db.generateWorkspaceID()
      const invalidAppId = "invalid_app_id"

      ctx.request.headers = {
        [Header.WORKSPACE_ID]: invalidAppId,
      }
      ctx.request.body = {
        appId: validAppId,
      }

      const actual = await utils.getWorkspaceIdFromCtx(ctx)
      expect(actual).toBe(validAppId)
    })

    it("returns undefined when no valid app ID is found in any source", async () => {
      const ctx = structures.koa.newContext()

      ctx.request.headers = {
        [Header.WORKSPACE_ID]: "invalid_id",
      }
      ctx.request.body = {
        appId: "also_invalid",
      }
      ctx.query = { appId: "still_invalid" }

      const actual = await utils.getWorkspaceIdFromCtx(ctx)
      expect(actual).toBe(undefined)
    })
  })

  describe("isServingBuilder", () => {
    let ctx: Ctx

    const expectResult = (result: boolean) => expect(utils.isServingBuilder(ctx)).toBe(result)

    beforeEach(() => {
      ctx = structures.koa.newContext()
    })

    it("returns true if current path is in builder", async () => {
      ctx.path = "/builder/workspace/app_"
      expectResult(true)
    })

    it("returns true for the workspace root and false for unrelated paths", async () => {
      ctx.path = "/builder/workspace"
      expectResult(true)

      ctx.path = "/xx"
      expectResult(false)
    })
  })

  describe("isServingBuilderPreview", () => {
    let ctx: Ctx

    const expectResult = (result: boolean) =>
      expect(utils.isServingBuilderPreview(ctx)).toBe(result)

    beforeEach(() => {
      ctx = structures.koa.newContext()
    })

    it("returns true if current path is in builder preview", async () => {
      ctx.path = "/app/app_dev_123456/preview"
      expectResult(true)
    })

    it("returns false if current path is not in builder preview", async () => {
      ctx.path = "/builder"
      expectResult(false)

      ctx.path = "/xx"
      expectResult(false)
    })
  })

  describe("isPublicAPIRequest", () => {
    let ctx: Ctx

    const expectResult = (result: boolean) => expect(utils.isPublicApiRequest(ctx)).toBe(result)

    beforeEach(() => {
      ctx = structures.koa.newContext()
    })

    it("returns true if current path remains to public API", async () => {
      ctx.path = "/api/public/v1/invoices"
      expectResult(true)

      ctx.path = "/api/public/v1"
      expectResult(true)

      ctx.path = "/api/public/v2"
      expectResult(true)

      ctx.path = "/api/public/v21"
      expectResult(true)
    })

    it("returns false if current path doesn't remain to public API", async () => {
      ctx.path = "/api/public"
      expectResult(false)

      ctx.path = "/xx"
      expectResult(false)
    })
  })

  describe("hasCircularStructure", () => {
    it("should detect a circular structure", () => {
      const a: any = { b: "b" }
      const b = { a }
      a.b = b
      expect(utils.hasCircularStructure(b)).toBe(true)
    })

    it("should allow none circular structures", () => {
      expect(utils.hasCircularStructure({ a: "b" })).toBe(false)
    })
  })
})
