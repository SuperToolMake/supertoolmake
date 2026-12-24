import { FieldType } from "@supertoolmake/types"
import CodeMirror from "codemirror"
import { beforeAll, describe, expect, it, vi } from "vitest"
import { buildSqlTables, shouldSuggest, sqlHints } from "./sqlHints"

const tables = buildSqlTables({
  gull: {
    name: "gull",
    schema: {
      species: { name: "species", type: FieldType.STRING },
      store: { name: "store", type: FieldType.JSON, externalType: "jsonb" },
      nested: { name: "nested", type: FieldType.STRING, nestedJSON: true },
    },
  },
  region: {
    name: "region",
    schema: { name: { name: "name", type: FieldType.STRING } },
  },
})

let editor: CodeMirror.Editor

const at = (sql: string) => {
  editor.setValue(sql.replace("|", ""))
  editor.setCursor(editor.posFromIndex(sql.indexOf("|")))
  return editor
}

const suggestions = (sql: string) =>
  sqlHints({ editor: at(sql), tables })?.list.map((hint) =>
    typeof hint === "string" ? hint : hint.text
  )

describe("SQL suggestions", () => {
  beforeAll(() => {
    // jsdom does not implement the range measurements CodeMirror uses.
    const ranges = vi.spyOn(document, "createRange").mockImplementation(() =>
      Object.assign(new Range(), {
        getBoundingClientRect: () => new DOMRect(),
        getClientRects: () => [],
      })
    )
    editor = CodeMirror(document.createElement("div"), { mode: "text/x-pgsql" })
    return () => ranges.mockRestore()
  })

  it("shows only the active datasource's tables after FROM and JOIN", () => {
    expect(suggestions("SELECT * FROM gu|")).toEqual(["gull"])
    expect(suggestions("SELECT * FROM gull JOIN re|")).toEqual(["region"])
    expect(sqlHints({ editor: at("SELECT * FROM gu|"), tables: [] })?.list).toEqual([])
  })

  it("resolves aliases and excludes nested JSON fields", () => {
    expect(suggestions("SELECT g.| FROM gull AS g JOIN region r ON g.id = r.id")).toEqual([
      "g.species",
      "g.store",
    ])
    expect(suggestions("SELECT r.n| FROM region r")).toEqual(["r.name"])
  })

  it("renders the database type for a column reached through an alias", () => {
    const hints = sqlHints({ editor: at("SELECT g.st| FROM gull g"), tables })!
    const item = hints.list[0]
    const element = document.createElement("li")
    if (typeof item !== "string") item.render?.(element, hints, item)
    expect(element.querySelector("small")?.textContent).toBe("jsonb")
  })

  it("suggests unqualified columns from the current statement", () => {
    expect(suggestions("SELECT * FROM region; SELECT sp| FROM gull")).toContain("species")
  })

  it("excludes keywords from automatic and manual suggestions", () => {
    expect(suggestions("SEL|")).toEqual([])
    expect(sqlHints({ editor: at("SEL|"), tables: [], manual: true })?.list).toEqual([])
  })

  it("keeps SQL keyword highlighting", () => {
    const cm = at("SELECT| * FROM gull")
    expect(cm.getTokenAt(cm.getCursor()).type).toBe("keyword")
  })

  it("replaces the auto-closed binding without duplicating braces", () => {
    const hints = sqlHints({
      editor: at("SELECT {{ sp| }}"),
      tables,
      parameters: [{ name: "species", default: "" }],
    })!
    const first = hints.list[0]
    editor.replaceRange(typeof first === "string" ? first : first.text, hints.from, hints.to)
    expect(editor.getValue()).toBe("SELECT {{ species }}")
  })

  it.each([
    "SELECT 'gu|'",
    "SELECT 1 -- gu|",
    "/* comment\ngu| */",
  ])("skips strings and comments in %s", (sql) => {
    expect(suggestions(sql)).toBeUndefined()
  })

  it("leaves Enter available after a complete table name", () => {
    expect(suggestions("SELECT * FROM gull|")).toBeUndefined()
  })

  it("replaces an existing name when completing in the middle of a word", () => {
    const hints = sqlHints({ editor: at("SELECT * FROM gu|ll"), tables })!
    const first = hints.list[0]
    editor.replaceRange(typeof first === "string" ? first : first.text, hints.from, hints.to)
    expect(editor.getValue()).toBe("SELECT * FROM gull")
  })

  it.each([
    ["text/x-pgsql", '"Bird List"'],
    ["text/x-mysql", "`Bird List`"],
    ["text/x-mssql", "[Bird List]"],
  ])("quotes names containing spaces in %s", (mode, expected) => {
    const cm = CodeMirror(document.createElement("div"), { mode, value: "SELECT * FROM bi" })
    cm.setCursor(CodeMirror.Pos(0, 16))
    const hints = sqlHints({
      editor: cm,
      tables: buildSqlTables({ birds: { name: "Bird List", schema: {} } }),
    })
    expect(hints?.list).toContainEqual(expect.objectContaining({ text: expected }))
  })

  it("triggers for two characters, a qualifier or a binding", () => {
    expect(shouldSuggest(at("SELECT g|"))).toBe(false)
    expect(shouldSuggest(at("SELECT gu|"))).toBe(true)
    expect(shouldSuggest(at("SELECT g.|"))).toBe(true)
    expect(shouldSuggest(at("SELECT {{|}}"))).toBe(true)
  })
})
