import { createSecretKey } from "node:crypto"
import { getSessionCookieKey } from "./sessionCookieKey"

describe("worker session cookie key", () => {
  it("derives a stable key from the deployment secret", () => {
    const secret = createSecretKey("deployment-secret", "utf8")

    expect(getSessionCookieKey(secret)).toBe(getSessionCookieKey(secret))
    expect(getSessionCookieKey(secret)).not.toBe(
      getSessionCookieKey(createSecretKey("other-deployment-secret", "utf8"))
    )
  })

  it("requires the deployment secret", () => {
    expect(() => getSessionCookieKey()).toThrow("JWT_SECRET is required for worker session cookies")
  })
})
