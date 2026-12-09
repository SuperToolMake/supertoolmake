import { UserDB } from "../db"

jest.mock("../users", () => ({
  getById: jest.fn().mockResolvedValue({
    _id: "config_smtp",
    tenantId: "default",
    email: "user@example.com",
    roles: {},
    password: "private-test-password",
  }),
}))

describe("UserDB.getUser", () => {
  it("rejects global documents that are not users", async () => {
    await expect(UserDB.getUser("config_smtp")).rejects.toMatchObject({ status: 404 })
  })
})
