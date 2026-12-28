declare module "koa2-ratelimit" {
  import type { Middleware } from "koa"

  export interface RedisOptions {
    socket: {
      host: string
      port: number
    }
    password?: string
    database?: number
  }

  export interface RedisStore {
    client: { disconnect(): void }
  }

  export const Stores: {
    Redis: new (options: RedisOptions) => RedisStore
  }

  export const RateLimit: {
    defaultOptions(options: { store: RedisStore }): void
    middleware(options: { interval: { sec: number }; max: number }): Middleware
  }
}
