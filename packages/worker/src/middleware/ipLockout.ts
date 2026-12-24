import { cache } from "@supertoolmake/backend-core"
import type { Ctx } from "@supertoolmake/types"
import type { Next } from "koa"
import env from "../environment"

const ipKey = (ip: string) => `auth:login:ip:${ip}`

export const recordIpFailure = async (ip: string) => {
  if (ip) {
    await cache.increment(ipKey(ip), env.LOGIN_LOCKOUT_SECONDS)
  }
}

export default async (ctx: Pick<Ctx, "ip" | "set" | "throw">, next: Next) => {
  const { ip } = ctx
  if (!ip) {
    return await next()
  }

  // A successful login must not clear failures against other accounts on this IP.
  const count = Number(await cache.get(ipKey(ip)))
  if (count >= env.LOGIN_IP_LOCKOUT_LIMIT) {
    ctx.set("Retry-After", String(env.LOGIN_LOCKOUT_SECONDS))
    console.log(`[auth] login blocked due to IP lockout ip=${ip} count=${count}`)
    return ctx.throw(429, "Too many login attempts. Try again later.")
  }

  return await next()
}
