import { cache } from "@supertoolmake/backend-core"
import env from "../../environment"
import ipLockout, { recordIpFailure } from "../ipLockout"

jest.mock("@supertoolmake/backend-core", () => ({
  cache: {
    increment: jest.fn(),
    decrement: jest.fn(),
    setExpiry: jest.fn(),
  },
}))

describe("ipLockout middleware", () => {
  const ip = "1.2.3.4"
  const key = `auth:login:ip:${ip}`
  let count: number

  const makeCtx = () => ({
    ip,
    set: jest.fn(),
    throw: jest.fn((...args: unknown[]): never => {
      throw new Error(String(args[1]))
    }),
  })

  beforeEach(() => {
    jest.clearAllMocks()
    count = 0
    jest.mocked(cache.increment).mockImplementation(async () => ++count)
    jest.mocked(cache.decrement).mockImplementation(async () => --count)
  })

  it("skips the IP counter without a source IP", async () => {
    const next = jest.fn()

    await ipLockout({ ...makeCtx(), ip: "" }, next)

    expect(next).toHaveBeenCalled()
    expect(cache.increment).not.toHaveBeenCalled()
  })

  it("releases a successful login without clearing failures from other accounts", async () => {
    const failedCtx = makeCtx()
    const successfulCtx = makeCtx()

    await ipLockout(failedCtx, async () => recordIpFailure(failedCtx))
    await ipLockout(successfulCtx, async () => {})

    expect(count).toBe(1)
    expect(cache.decrement).toHaveBeenCalledWith(key)
    expect(cache.setExpiry).toHaveBeenCalledTimes(2)
    expect(cache.setExpiry).toHaveBeenLastCalledWith(
      key,
      env.LOGIN_LOCKOUT_SECONDS
    )
  })

  it("releases a request rejected before credential verification", async () => {
    const ctx = makeCtx()

    await expect(
      ipLockout(ctx, async () => {
        throw new Error("Account temporarily locked")
      })
    ).rejects.toThrow("Account temporarily locked")

    expect(count).toBe(0)
  })

  it("blocks concurrent attempts above the limit before checking credentials", async () => {
    let finishAuthentication: () => void = () => {}
    const authentication = new Promise<void>(resolve => {
      finishAuthentication = resolve
    })
    const next = jest.fn(async () => authentication)
    const attempts = Array.from(
      { length: env.LOGIN_IP_LOCKOUT_LIMIT + 1 },
      () => ipLockout(makeCtx(), next)
    )
    const results = Promise.allSettled(attempts)

    await new Promise(resolve => setImmediate(resolve))

    expect(next).toHaveBeenCalledTimes(env.LOGIN_IP_LOCKOUT_LIMIT)
    expect(count).toBe(env.LOGIN_IP_LOCKOUT_LIMIT)
    expect(cache.setExpiry).toHaveBeenCalledTimes(1)

    finishAuthentication()
    const outcomes = await results

    expect(
      outcomes.filter(result => result.status === "rejected")
    ).toHaveLength(1)
    expect(count).toBe(0)
  })
})
