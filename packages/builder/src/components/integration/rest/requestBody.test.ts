import { CompletionContext } from "@codemirror/autocomplete"
import { EditorState } from "@codemirror/state"
import { describe, expect, it } from "vitest"
import { formatJsonBody, jsonBodyError, requestCompletions } from "./requestBody"

describe("REST request bodies", () => {
  it("formats bindings in strings and in place of entire JSON values", () => {
    const body = '{"id":"gull-{{Binding.id}}","limit":{{ Binding.limit }}}'
    expect(formatJsonBody(body)).toBe(`{
  "id": "gull-{{Binding.id}}",
  "limit": {{ Binding.limit }}
}`)
  })

  it("preserves number precision, escape sequences and helper arguments", () => {
    const body = String.raw`[9007199254740993,1.000,"a\u0020b","a\"{{Binding.id}}",{{ default Binding.limit "10" }}]`
    expect(formatJsonBody(body)).toBe(String.raw`[
  9007199254740993,
  1.000,
  "a\u0020b",
  "a\"{{Binding.id}}",
  {{ default Binding.limit "10" }}
]`)
  })

  it.each([
    '{"id":{{Binding.id}},}',
    '{"foo":/* comment */true}',
    '{"id":{{Binding.id}',
    "[1 2]",
  ])("reports invalid JSON without reformatting %s", (body) => {
    expect(jsonBodyError(body)).toContain("Invalid JSON at line 1, column")
    expect(formatJsonBody(body)).toBe(body)
  })

  it("leaves an empty editor quiet", () => {
    expect(jsonBodyError("")).toBe("")
  })

  it("completes a partial binding without repeating closing braces", () => {
    const doc = '"{{Binding.ob}}"'
    const complete = requestCompletions([
      { readableBinding: "Binding.observationId" },
      { readableBinding: "Binding.limit" },
    ])
    const context = new CompletionContext(EditorState.create({ doc }), doc.indexOf("}"), false)
    expect(complete(context)).toMatchObject({
      from: 1,
      to: doc.length - 1,
      options: [{ apply: "{{Binding.observationId}}" }],
    })
  })
})
