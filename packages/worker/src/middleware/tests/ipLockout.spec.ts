import { redis } from "@supertoolmake/backend-core"
import { withEnv } from "../../environment"
import ipLockout, { ipKey, recordIpFailure } from "../ipLockout"

describe("ipLockout middleware", () => {
  const ip = "192.0.2.1"
  const makeCtx = () => ({
    ip,
    set: jest.fn(),
    throw: jest.fn((...args: unknown[]): never => {
      throw new Error(String(args[1]))
    }),
  })

  const expireWindow = async () => {
    const client = await redis.clients.getCacheClient()
    await client.delete(ipKey(ip))
  }

  const fail = async () => {
    const ctx = makeCtx()
    await ipLockout(ctx, async () => recordIpFailure(ctx))
  }

  afterEach(expireWindow)

  it("skips the IP counter without a source IP", async () => {
    const next = jest.fn()
    await ipLockout({ ...makeCtx(), ip: "" }, next)
    expect(next).toHaveBeenCalled()
  })

  it("releases successful logins without clearing failures from other accounts", async () => {
    await withEnv({ LOGIN_IP_LOCKOUT_LIMIT: 2 }, async () => {
      await fail()
      for (let i = 0; i < 10; i++) {
        await ipLockout(makeCtx(), async () => {})
      }
      await fail()
      await expect(ipLockout(makeCtx(), jest.fn())).rejects.toThrow("Too many login attempts")
    })
  })

  it("does not release a newer failure when an old login finishes after expiry", async () => {
    await withEnv({ LOGIN_IP_LOCKOUT_LIMIT: 1 }, async () => {
      await ipLockout(makeCtx(), async () => {
        await expireWindow()
        await fail()
      })
      await expect(ipLockout(makeCtx(), jest.fn())).rejects.toThrow("Too many login attempts")
    })
  })

  it("counts a failed verification that finishes after expiry", async () => {
    await withEnv({ LOGIN_IP_LOCKOUT_LIMIT: 1 }, async () => {
      const ctx = makeCtx()
      await ipLockout(ctx, async () => {
        await expireWindow()
        recordIpFailure(ctx)
      })
      await expect(ipLockout(makeCtx(), jest.fn())).rejects.toThrow("Too many login attempts")
    })
  })

  it("releases requests rejected before credential verification", async () => {
    await withEnv({ LOGIN_IP_LOCKOUT_LIMIT: 1 }, async () => {
      await expect(
        ipLockout(makeCtx(), async () => {
          throw new Error("Account temporarily locked")
        })
      ).rejects.toThrow("Account temporarily locked")
      const next = jest.fn()
      await ipLockout(makeCtx(), next)
      expect(next).toHaveBeenCalled()
    })
  })

  it("blocks concurrent attempts above the limit before checking credentials", async () => {
    await withEnv({ LOGIN_IP_LOCKOUT_LIMIT: 2 }, async () => {
      const next = jest.fn()
      const attempts = Array.from({ length: 3 }, () => ipLockout(makeCtx(), next))
      const results = await Promise.allSettled(attempts)
      expect(next).toHaveBeenCalledTimes(2)
      expect(results.filter((result) => result.status === "rejected")).toHaveLength(1)
    })
  })
})
