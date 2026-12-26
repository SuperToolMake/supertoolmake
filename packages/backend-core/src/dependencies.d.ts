declare module "sanitize-s3-objectkey" {
  export default function sanitize(key: string): string
}

declare module "koa-passport" {
  import type { Middleware, Next } from "koa"
  import type { Ctx } from "@supertoolmake/types"

  const passport: {
    use(strategy: object): void
    initialize(): Middleware
    session(): Middleware
    authenticate(
      strategy: string | object,
      options: object,
      callback?: Function
    ): (ctx: Ctx, next: Next) => Promise<void>
  }
  export default passport
}

declare module "passport-oauth2-refresh" {
  export function use(strategy: object, options?: { setRefreshOAuth2(): unknown }): void
  export function requestNewAccessToken(
    provider: string,
    refreshToken: string,
    callback: (err: unknown, accessToken: string, refreshToken: string, params: unknown) => void
  ): void
}
