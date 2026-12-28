import { jest } from "@jest/globals"
import * as utilities from "../src/utilities"

const mockedBackendService = jest.fn(() => true)
jest.unstable_mockModule("../src/utilities", () => ({
  ...utilities,
  isBackendService: mockedBackendService,
}))

const { defaultJSSetup, encodeJSBinding, processStringSync } = await import("../src")

const binding = encodeJSBinding("return 1")
describe("confirm VM is available when expected and when not", () => {
  it("shouldn't have JS available in a backend service by default", () => {
    defaultJSSetup()
    const result = processStringSync(binding, {})
    // shouldn't process at all
    expect(result).toBe(binding)
  })

  it("should have JS available in frontend environments", () => {
    mockedBackendService.mockReturnValue(false)
    defaultJSSetup()
    const result = processStringSync(binding, {})
    expect(result).toBe(1)
  })
})
