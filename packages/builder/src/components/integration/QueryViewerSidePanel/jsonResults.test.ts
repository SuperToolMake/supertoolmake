import type { JSONValue } from "@supertoolmake/types"
import { describe, expect, it } from "vitest"
import { jsonFile, previewJSON } from "./jsonResults"

const readFile = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(blob)
  })

describe("Query JSON results", () => {
  it("keeps the single-row shape and formats nested values as JSON", () => {
    const row: JSONValue = { 'a"b': [1, null, true, {}, [], { name: "Gull\nIsland" }] }
    expect(previewJSON([row]).text).toBe(JSON.stringify(row, null, 2))
    expect(previewJSON([row, row]).text).toBe(JSON.stringify([row, row], null, 2))
  })

  it("stops at 100 rows without accessing the rest", () => {
    const rows = Array.from({ length: 100 }, (_, id) => ({ id }))
    const expected = JSON.stringify(rows, null, 2)
    Object.defineProperty(rows, 100, {
      get() {
        throw new Error("Read beyond the preview")
      },
    })
    expect(previewJSON(rows)).toEqual({ text: expected, count: 100, sizeLimited: false })
  })

  it("counts UTF-8 bytes, including JSON punctuation, escaping and indentation", () => {
    const rows = [{ name: "é🌊\n" }, { name: "" }]
    const overhead = new TextEncoder().encode(JSON.stringify(rows, null, 2)).length
    rows[1].name = "a".repeat(1_000_000 - overhead)
    expect(previewJSON(rows).text).toBe(JSON.stringify(rows, null, 2))
    rows[1].name += "b"
    expect(previewJSON(rows)).toEqual({
      text: JSON.stringify(rows.slice(0, 1), null, 2),
      count: 1,
      sizeLimited: true,
    })
  })

  it("stops within a large nested row and leaves out partial JSON", () => {
    const row = {
      values: ["🌊".repeat(250_000)],
      get unread(): never {
        throw new Error("Read beyond the byte limit")
      },
    }
    expect(previewJSON([row])).toEqual({ text: "", count: 0, sizeLimited: true })
  })

  it("stops at a small field that exceeds the remaining budget", () => {
    const first = { text: "a".repeat(999_950) }
    const next = {
      text: "🌊".repeat(5),
      get unread(): never {
        throw new Error("Read beyond the byte limit")
      },
    }
    expect(previewJSON([first, next])).toEqual({
      text: JSON.stringify([first], null, 2),
      count: 1,
      sizeLimited: true,
    })
  })

  it("propagates errors unrelated to the preview limit", () => {
    const row = {
      get text(): never {
        throw new Error("Cannot read field")
      },
    }
    expect(() => previewJSON([row])).toThrow("Cannot read field")
  })

  it("downloads all rows and preserves escaped characters across chunk boundaries", async () => {
    const rows = Array.from({ length: 101 }, (_, id) => ({ id, text: "" }))
    rows[100].text = `${"x".repeat(32_767)}🌊"\n${"z".repeat(1_000_000)}`
    const file = await jsonFile(rows)
    expect(file.type).toBe("application/json")
    expect(JSON.parse(await readFile(file))).toEqual(rows)
  })

  it("downloads an oversized single row in the same shape as a small one", async () => {
    const row = { text: "x".repeat(1_000_000) }
    expect(JSON.parse(await readFile(await jsonFile([row])))).toEqual(row)
  })
})
