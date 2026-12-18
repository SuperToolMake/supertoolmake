import { findHBSBlocks, processString } from "../src/index"

describe("findHBSBlocks", () => {
  it.each([
    "{{name\n}}",
    "{{name\r\n}}",
    "{{\nname\n}}",
    "{{{name\n}}}",
  ])("finds multiline binding %j", (input) => {
    expect(findHBSBlocks(input)).toEqual([input])
  })

  it("keeps adjacent multiline and single-line bindings separate", () => {
    expect(findHBSBlocks("{{first\n}} and {{second}}")).toEqual(["{{first\n}}", "{{second}}"])
  })

  it("renders a multiline binding", async () => {
    await expect(processString("Hello {{name\n}}", { name: "Ada" })).resolves.toBe("Hello Ada")
  })
})
