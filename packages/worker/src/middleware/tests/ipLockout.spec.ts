import { cache } from "@supertoolmake/backend-core"
import env from "../../environment"
import ipLockout, { recordIpFailure } from "../ipLockout"

jest.mock("@supertoolmake/backend-core", () => ({
  cache: {
    get: jest.fn(),
    increment: jest.fn(),
  },
}))

describe("ipLockout middleware", () => {
  const ip = "1.2.3.4"
  const key = `auth:login:ip:${ip}`
  const ctx = {
    ip,
    set: jest.fn(),
    throw: jest.fn((...args: unknown[]): never => {
      throw new Error(String(args[1]))
    }),
  }
  const next = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
  })

  it("skips the IP counter without a source IP", async () => {
    await ipLockout({ ...ctx, ip: "" }, next)
    await recordIpFailure("")

    expect(next).toHaveBeenCalled()
    expect(cache.get).not.toHaveBeenCalled()
    expect(cache.increment).not.toHaveBeenCalled()
  })

  it("allows a login below the failure limit without refreshing the counter", async () => {
    jest.mocked(cache.get).mockResolvedValue(env.LOGIN_IP_LOCKOUT_LIMIT - 1)

    await ipLockout(ctx, next)

    expect(cache.get).toHaveBeenCalledWith(key)
    expect(next).toHaveBeenCalled()
    expect(cache.increment).not.toHaveBeenCalled()
  })

  it("increments the IP counter with an expiry on failure", async () => {
    await recordIpFailure(ip)

    expect(cache.increment).toHaveBeenCalledWith(key, env.LOGIN_LOCKOUT_SECONDS)
  })

  it("blocks at the failure limit without extending the lockout", async () => {
    jest.mocked(cache.get).mockResolvedValue(env.LOGIN_IP_LOCKOUT_LIMIT)

    await expect(ipLockout(ctx, next)).rejects.toThrow("Too many login attempts. Try again later.")

    expect(next).not.toHaveBeenCalled()
    expect(cache.increment).not.toHaveBeenCalled()
    expect(ctx.set).toHaveBeenCalledWith("Retry-After", String(env.LOGIN_LOCKOUT_SECONDS))
    expect(ctx.throw).toHaveBeenCalledWith(429, "Too many login attempts. Try again later.")
  })
})
