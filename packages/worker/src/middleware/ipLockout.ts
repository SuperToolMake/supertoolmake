import { randomUUID } from "node:crypto"
import { redis } from "@supertoolmake/backend-core"
import type { Ctx } from "@supertoolmake/types"
import type { Next } from "koa"
import env from "../environment"

export const ipKey = (ip: string) => `auth:login:ip:attempts:${ip}`
const failedLogins = new WeakSet<object>()

export const recordIpFailure = (ctx: Pick<Ctx, "ip">) => {
  failedLogins.add(ctx)
}

export default async (ctx: Pick<Ctx, "ip" | "set" | "throw">, next: Next) => {
  const { ip } = ctx
  if (!ip) {
    return await next()
  }

  const client = await redis.clients.getCacheClient()
  const attempt = { key: ipKey(ip), id: randomUUID(), ttlSeconds: env.LOGIN_LOCKOUT_SECONDS }
  const allowed = await client.reserveSlot({ ...attempt, limit: env.LOGIN_IP_LOCKOUT_LIMIT })
  if (!allowed) {
    ctx.set("Retry-After", String(env.LOGIN_LOCKOUT_SECONDS))
    console.log(`[auth] login blocked due to IP lockout ip=${ip}`)
    return ctx.throw(429, "Too many login attempts. Try again later.")
  }

  try {
    return await next()
  } finally {
    if (failedLogins.delete(ctx)) {
      await client.retainSlot(attempt)
    } else {
      await client.releaseSlot(attempt)
    }
  }
}
