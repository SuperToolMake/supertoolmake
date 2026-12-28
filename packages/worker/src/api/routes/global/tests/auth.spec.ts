import type { SSOUser, User } from "@supertoolmake/types"

jest.mock("nodemailer")

import { generator, mocks, structures, TestConfiguration } from "../../../../tests"

const sendMailMock = mocks.email.mock()

import { cache, constants, redis } from "@supertoolmake/backend-core"
import nock from "nock"
import type { Response } from "superagent"
import { withEnv } from "../../../../environment"
import { ipKey } from "../../../../middleware/ipLockout"
import * as userSdk from "../../../../sdk/users"

function getAuthCookie(response: Response) {
  const cookies = response.headers["set-cookie"]
  if (!cookies) throw new Error("No cookies found")
  const cookieArray = Array.isArray(cookies) ? cookies : [cookies]
  const authCookie = cookieArray.find((s: string) => s.startsWith(`${constants.Cookie.Auth}=`))
  if (!authCookie) throw new Error("No auth cookie found")
  return authCookie.split("=")[1].split(";")[0]
}

const expectSetAuthCookie = (response: Response) => {
  expect(getAuthCookie(response).length > 1).toBe(true)
}

describe("/api/global/auth", () => {
  const config = new TestConfiguration()

  beforeAll(async () => {
    await config.beforeAll()
  })

  afterAll(async () => {
    await config.afterAll()
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  async function createSSOUser() {
    return config.doInTenant(async () => {
      return userSdk.db.save(structures.users.ssoUser(), {
        requirePassword: false,
      })
    })
  }

  describe("password", () => {
    describe("POST /api/global/auth/:tenantId/login", () => {
      const flushIpCounters = async () => {
        const client = await redis.clients.getCacheClient()
        for (const ip of ["127.0.0.1", "::1", "::ffff:127.0.0.1"]) {
          await client.delete(ipKey(ip))
        }
      }

      beforeEach(flushIpCounters)
      afterEach(flushIpCounters)

      it("logs in with correct credentials", async () => {
        const tenantId = config.tenantId!
        const email = config.user!.email!
        const password = config.userPassword

        const response = await config.api.auth.login(tenantId, email, password)

        expectSetAuthCookie(response)
      })

      it("should return 403 with incorrect credentials", async () => {
        const tenantId = config.tenantId!
        const email = config.user!.email!
        const password = "incorrect123"

        const response = await config.api.auth.login(tenantId, email, password, { status: 403 })
        expect(response.body).toEqual({
          message: "Invalid credentials",
          status: 403,
        })
      })

      it("should return 403 when user doesn't exist", async () => {
        const tenantId = config.tenantId!
        const email = "invaliduser@example.com"
        const password = "password123!"

        const response = await config.api.auth.login(tenantId, email, password, { status: 403 })
        expect(response.body).toEqual({
          message: "Invalid credentials",
          status: 403,
        })
      })

      describe("sso user", () => {
        let user: User

        async function testSSOUser() {
          const tenantId = user.tenantId!
          const email = user.email
          const password = "test"

          const response = await config.api.auth.login(tenantId, email, password, { status: 403 })

          expect(response.body).toEqual({
            message: "Invalid credentials",
            status: 403,
          })
        }

        describe("budibase sso user", () => {
          it("should prevent user from logging in", async () => {
            user = await createSSOUser()
            await testSSOUser()
          })
        })
      })

      describe("lockout", () => {
        it("locks the account after 5 failed attempts and unlocks after TTL", async () => {
          const tenantId = config.tenantId!
          const email = config.user!.email!
          const correctPassword = config.userPassword
          const wrongPassword = "incorrect123"

          await withEnv(
            {
              LOGIN_MAX_FAILED_ATTEMPTS: 5,
              LOGIN_LOCKOUT_SECONDS: 2,
            },
            async () => {
              // 5 consecutive wrong attempts
              for (let i = 0; i < 5; i++) {
                await config.api.auth.login(tenantId, email, wrongPassword, {
                  status: 403,
                })
              }

              // lock should be active now - further attempts (wrong or right) return 403
              await config.api.auth.login(tenantId, email, wrongPassword, {
                status: 403,
              })

              await config.api.auth.login(tenantId, email, correctPassword, {
                status: 403,
              })

              // wait for TTL to expire (add buffer for redis expiration granularity)
              await new Promise((r) => setTimeout(r, 3000))

              // Clear any remaining lockout state to ensure clean test
              await config.doInTenant(async () => {
                const normalizeEmail = (e: string) => (e || "").toLowerCase()
                const lockKey = (email: string) => `auth:login:lock:${normalizeEmail(email)}`
                await cache.destroy(lockKey(email))
              })

              const response = await config.api.auth.login(tenantId, email, correctPassword)
              expectSetAuthCookie(response)
            }
          )
        })

        it("locks unknown emails after the same failed attempt threshold", async () => {
          const tenantId = config.tenantId!
          const email = "missing@example.com"
          const password = "incorrect123"

          await withEnv(
            {
              LOGIN_MAX_FAILED_ATTEMPTS: 5,
              LOGIN_LOCKOUT_SECONDS: 900,
            },
            async () => {
              for (let i = 0; i < 4; i++) {
                await config.api.auth.login(tenantId, email, password, {
                  status: 403,
                })
              }

              const response = await config.api.auth.login(tenantId, email, password, {
                status: 403,
              })

              expect(response.headers["x-account-locked"]).toBe("1")
              expect(response.headers["retry-after"]).toBe("900")
              expect(response.body).toEqual({
                message: "Account temporarily locked. Try again later.",
                status: 403,
              })
            }
          )
        })
      })

      describe("IP lockout", () => {
        it("allows repeated successful logins from the same IP", async () => {
          await withEnv({ LOGIN_IP_LOCKOUT_LIMIT: 1 }, async () => {
            const tenantId = config.tenantId!
            const email = config.user!.email!
            await config.api.auth.login(tenantId, email, config.userPassword)
            const response = await config.api.auth.login(tenantId, email, config.userPassword)

            expectSetAuthCookie(response)
          })
        })

        it("counts failures across accounts even with a successful login in between", async () => {
          await withEnv({ LOGIN_IP_LOCKOUT_LIMIT: 2, LOGIN_LOCKOUT_SECONDS: 900 }, async () => {
            const tenantId = config.tenantId!
            const email = config.user!.email!
            await config.api.auth.login(tenantId, email, "incorrect123", { status: 403 })
            await config.api.auth.login(tenantId, email, config.userPassword)
            await config.api.auth.login(tenantId, "another@example.com", "incorrect123", {
              status: 403,
            })

            const response = await config.api.auth.login(tenantId, email, config.userPassword, {
              status: 429,
            })
            expect(response.headers["retry-after"]).toBe("900")
            expect(response.body.message).toBe("Too many login attempts. Try again later.")
          })
        })

        it("does not count requests rejected by an existing account lock", async () => {
          await withEnv({ LOGIN_IP_LOCKOUT_LIMIT: 2, LOGIN_MAX_FAILED_ATTEMPTS: 1 }, async () => {
            const tenantId = config.tenantId!
            for (let i = 0; i < 2; i++) {
              await config.api.auth.login(tenantId, "locked@example.com", "incorrect123", {
                status: 403,
              })
            }
            const response = await config.api.auth.login(
              tenantId,
              config.user!.email!,
              config.userPassword
            )
            expectSetAuthCookie(response)
          })
        })
      })
    })

    describe("POST /api/global/auth/logout", () => {
      it("should logout", async () => {
        const response = await config.api.auth.logout()

        const authCookie = getAuthCookie(response)
        expect(authCookie).toBe("")
      })
    })

    describe("POST /api/global/auth/:tenantId/reset", () => {
      it("should generate password reset email", async () => {
        const user = await config.createUser()

        const { res, code } = await config.api.auth.requestPasswordReset(sendMailMock, user.email)

        expect(res.body).toEqual({
          message: "Please check your email for a reset link.",
        })
        expect(sendMailMock).toHaveBeenCalled()
        expect(code).toBeDefined()
      })

      describe("sso user", () => {
        let user: User

        async function testSSOUser() {
          await config.api.auth.requestPasswordReset(sendMailMock, user.email)
          expect(sendMailMock).not.toHaveBeenCalled()
        }

        describe("budibase sso user", () => {
          it("should prevent user from generating password reset email", async () => {
            user = await createSSOUser()
            await testSSOUser()
          })
        })
      })
    })

    describe("POST /api/global/auth/:tenantId/reset/update", () => {
      it("should reset password", async () => {
        let user = await config.createUser()
        const { code } = await config.api.auth.requestPasswordReset(sendMailMock, user.email)
        delete user.password

        const newPassword = "newpassword1"
        const res = await config.api.auth.updatePassword(code!, newPassword)

        user = (await config.getUser(user.email))!
        delete user.password

        expect(res.body).toEqual({ message: "password reset successfully." })

        // login using new password
        await config.api.auth.login(user.tenantId, user.email, newPassword)
      })

      describe("sso user", () => {
        let user: User | SSOUser

        async function testSSOUser(code: string) {
          const res = await config.api.auth.updatePassword(code!, generator.string(), {
            status: 400,
          })

          expect(res.body).toEqual({
            message: "Password change is disabled for this user",
            status: 400,
          })
        }

        describe("budibase sso user", () => {
          it("should prevent user from generating password reset email", async () => {
            user = await config.createUser()
            const { code } = await config.api.auth.requestPasswordReset(sendMailMock, user.email)

            // convert to sso now that password reset has been requested
            const ssoUser = user as SSOUser
            ssoUser.providerType = structures.sso.providerType()
            delete ssoUser.password
            await config.doInTenant(() => userSdk.db.save(ssoUser))

            await testSSOUser(code!)
          })
        })
      })
    })
  })

  describe("POST /api/global/auth/init", () => {
    it("does not sign attacker-controlled authentication claims", async () => {
      const response = await config.request
        .post("/api/global/auth/init")
        .set(config.tenantIdHeaders())
        .send({ userId: "us_attacker", sessionId: "attacker-session", exp: 9999999999 })
        .expect(200)
      const cookies = response.headers["set-cookie"]
      const initCookie = (Array.isArray(cookies) ? cookies : [cookies]).find((cookie: string) =>
        cookie.startsWith(`${constants.Cookie.Init}=`)
      )
      expect(initCookie).toBeDefined()

      const encodedToken = decodeURIComponent(initCookie!.split(";")[0].split("=")[1])
      const payload = JSON.parse(Buffer.from(encodedToken.split(".")[1], "base64url").toString())
      expect(payload).toEqual({ iat: expect.any(Number) })
    })
  })

  describe("datasource authentication", () => {
    const startAuth = (provider: string) =>
      config.request
        .get(`/api/global/auth/${config.tenantId}/datasource/${provider}`)
        .query({ appId: "app_test" })
        .set(config.tenantIdHeaders())

    it("rejects an unsupported provider", async () => {
      const response = await startAuth("unknown").expect(400)

      expect(response.body.message).toBe("Unsupported datasource provider")
    })

    it("redirects to Google for a registered provider", async () => {
      await config.saveGoogleConfig()

      await startAuth("google").expect(302)
    })

    it("rejects a callback when the provider differs from the authentication cookie", async () => {
      await config.saveGoogleConfig()
      const start = await startAuth("google")

      const response = await config.request
        .get(`/api/global/auth/${config.tenantId}/datasource/other/callback`)
        .set(config.tenantIdHeaders())
        .set(config.cookieHeader(start.headers["set-cookie"]))
        .expect(400)

      expect(response.body.message).toBe(
        "Datasource provider does not match the authentication cookie"
      )
    })
  })

  describe("oidc", () => {
    afterEach(() => {
      nock.cleanAll()
    })

    const generateOidcConfig = async () => {
      const oidcConf = await config.saveOIDCConfig()
      const chosenConfig = oidcConf.config.configs[0]
      return chosenConfig.uuid
    }

    describe("GET /api/global/auth/:tenantId/oidc/configs/:configId", () => {
      it("redirects to auth provider", async () => {
        nock("http://someconfigurl").get("/").times(1).reply(200, {
          issuer: "test",
          authorization_endpoint: "http://example.com/auth",
          token_endpoint: "http://example.com/token",
          userinfo_endpoint: "http://example.com/userinfo",
        })

        const configId = await generateOidcConfig()

        const res = await config.api.configs.getOIDCConfig(configId)

        expect(res.status).toBe(302)
        const location = res.get("location")
        expect(location).toBeDefined()
        expect(
          location!.startsWith(
            `http://example.com/auth?response_type=code&client_id=clientId&redirect_uri=http%3A%2F%2Flocalhost%3A10000%2Fapi%2Fglobal%2Fauth%2Foidc%2Fcallback&scope=openid%20profile%20email%20offline_access`
          )
        ).toBe(true)
      })
    })
  })
})
