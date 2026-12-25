import { cache } from "@supertoolmake/backend-core"
import type { Ctx } from "@supertoolmake/types"
import type { Next } from "koa"
import env from "../environment"

const ipKey = (ip: string) => `auth:login:ip:${ip}`
const failedLogins = new WeakSet<object>()

export const recordIpFailure = async (ctx: Pick<Ctx, "ip">) => {
  failedLogins.add(ctx)
  if (ctx.ip) {
    await cache.setExpiry(ipKey(ctx.ip), env.LOGIN_LOCKOUT_SECONDS)
  }
}

export default async (ctx: Pick<Ctx, "ip" | "set" | "throw">, next: Next) => {
  const { ip } = ctx
  if (!ip) {
    return await next()
  }

  const key = ipKey(ip)
  const count = await cache.increment(key)
  if (count === 1) {
    await cache.setExpiry(key, env.LOGIN_LOCKOUT_SECONDS)
  }
  if (count > env.LOGIN_IP_LOCKOUT_LIMIT) {
    await cache.decrement(key)
    ctx.set("Retry-After", String(env.LOGIN_LOCKOUT_SECONDS))
    console.log(
      `[auth] login blocked due to IP lockout ip=${ip} count=${count}`
    )
    return ctx.throw(429, "Too many login attempts. Try again later.")
  }

  try {
    return await next()
  } finally {
    if (!failedLogins.delete(ctx)) {
      await cache.decrement(key)
    }
  }
}
