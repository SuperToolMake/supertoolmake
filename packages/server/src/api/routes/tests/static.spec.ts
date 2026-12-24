import { Readable } from "node:stream"
import { constants, db, objectStore } from "@supertoolmake/backend-core"
import nock from "nock"
import * as fileSystem from "../../../utilities/fileSystem"
import { afterAll as _afterAll, getConfig, getRequest } from "./utilities"

jest.mock("@supertoolmake/backend-core", () => {
  const actual = jest.requireActual("@supertoolmake/backend-core")
  return {
    ...actual,
    objectStore: {
      ...actual.objectStore,
      getReadStream: jest.fn(),
    },
  }
})

describe("/static", () => {
  const request = getRequest()
  const config = getConfig()

  afterAll(() => {
    _afterAll()
  })

  beforeAll(async () => {
    await config.init()
  })

  describe("/api/assets/:appId/*file", () => {
    it.each([
      "attachments/private.txt",
      "private.html",
      "private.js",
    ])("does not serve non-client files through the public asset route: %s", async (file) => {
      const serveLocally = jest.spyOn(fileSystem, "shouldServeLocally").mockResolvedValue(false)
      const getReadStream = objectStore.getReadStream as jest.MockedFunction<
        typeof objectStore.getReadStream
      >
      getReadStream.mockResolvedValue({
        stream: Readable.from(["private attachment"]),
        contentType: "text/plain",
      })

      try {
        await request
          .get(`/api/assets/${config.getProdWorkspaceId()}/${file}`)
          .set(config.publicHeaders())
          .expect(404)
        expect(getReadStream).not.toHaveBeenCalled()
      } finally {
        getReadStream.mockReset()
        serveLocally.mockRestore()
      }
    })
  })

  describe("/app", () => {
    beforeEach(() => {
      jest.clearAllMocks()
    })

    it("should serve the app by url", async () => {
      const headers = config.defaultHeaders()
      delete headers[constants.Header.WORKSPACE_ID]
      const workspaceId = config.getProdWorkspaceId()
      // Default-workspace discovery must see only this suite's fixture.
      const workspaceLookup = nock(db.getCouchInfo().url, { allowUnmocked: true })
        .get("/_all_dbs")
        .reply(200, [workspaceId])

      const res = await request.get(`/app${config.getProdWorkspace().url}`).set(headers).expect(200)

      workspaceLookup.done()
      expect(res.body.appId).toBe(workspaceId)
      expect(res.body.clientLibPath).toContain(`/api/assets/${workspaceId}/client?`)
    })

    it("should serve the app preview by id", async () => {
      const res = await request
        .get(`/${config.devWorkspaceId}`)
        .set(config.defaultHeaders())
        .expect(200)

      expect(res.body.appId).toBe(config.devWorkspaceId)
    })
  })

  describe("/", () => {
    it("should move permanently from base call (public call)", async () => {
      const res = await request.get(`/`)
      expect(res.status).toEqual(301)
      expect(res.text).toEqual(`Redirecting to /builder.`)
    })

    it("should not error when trying to get 'apple-touch-icon.png' (public call)", async () => {
      const res = await request.get(`/apple-touch-icon.png`)
      expect(res.status).toEqual(302)
      expect(res.text).toEqual(`Redirecting to /builder/logo_supertoolmake.png.`)
    })
  })
})
