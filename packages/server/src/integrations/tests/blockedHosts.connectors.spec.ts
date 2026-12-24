jest.mock("@supertoolmake/backend-core", () => {
  const actual = jest.requireActual("@supertoolmake/backend-core")
  return {
    ...actual,
    utils: {
      ...actual.utils,
      resolveSafeHostIp: jest.fn(),
    },
  }
})

import { utils as coreUtils } from "@supertoolmake/backend-core"
import type { ConnectionInfo } from "@supertoolmake/types"
import microsoftSqlServer from "../microsoftSqlServer"
import { MinioIntegration } from "../minio"
import mysql from "../mysql"
import postgres from "../postgres"
import redis from "../redis"

const blockedHostError = "Host is blocked or could not be resolved safely."

describe("database and object-store connectors", () => {
  const resolveSafeHostIp = coreUtils.resolveSafeHostIp as jest.MockedFunction<
    typeof coreUtils.resolveSafeHostIp
  >

  beforeEach(() => {
    resolveSafeHostIp.mockRejectedValue(new Error(blockedHostError))
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  const expectBlocked = async (connection: Promise<ConnectionInfo>) => {
    await expect(connection).resolves.toMatchObject({
      connected: false,
      error: blockedHostError,
    })
    expect(resolveSafeHostIp).toHaveBeenCalled()
  }

  it("blocks PostgreSQL connections before opening a socket", async () => {
    const connection = new postgres.integration({
      host: "db.example.com",
      port: 5432,
      database: "test",
      user: "test",
      password: "test",
      schema: "public",
    }).testConnection()

    await expectBlocked(connection)
  })

  it("blocks MySQL connections before opening a socket", async () => {
    const connection = new mysql.integration({
      host: "db.example.com",
      port: 3306,
      database: "test",
      user: "test",
      password: "test",
      rejectUnauthorized: true,
    }).testConnection()

    await expectBlocked(connection)
  })

  it("blocks SQL Server connections before opening a socket", async () => {
    const connection = new microsoftSqlServer.integration({
      server: "db.example.com",
      port: 1433,
      database: "test",
      user: "test",
      password: "test",
      schema: "dbo",
    }).testConnection()

    await expectBlocked(connection)
  })

  it("blocks Redis connections before opening a socket", async () => {
    const connection = new redis.integration({
      host: "db.example.com",
      port: 6379,
      username: "test",
      password: "test",
    }).testConnection()

    await expectBlocked(connection)
  })

  it("blocks MinIO connections before opening a socket", async () => {
    const connection = new MinioIntegration({
      endpoint: "objects.example.com",
      port: 9000,
      useSSL: false,
      accessKey: "test",
      secretKey: "test",
      bucket: "test",
    }).testConnection()

    await expectBlocked(connection)
  })
})
