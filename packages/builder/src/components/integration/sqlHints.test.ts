import { CompletionContext, type CompletionResult } from "@codemirror/autocomplete"
import { MSSQL, MySQL, PostgreSQL, type SQLDialect } from "@codemirror/lang-sql"
import { EditorState } from "@codemirror/state"
import { FieldType, RelationshipType, type Table } from "@supertoolmake/types"
import { describe, expect, it } from "vitest"
import { sqlHints } from "./sqlHints"

const entities: Record<string, Pick<Table, "name" | "schema">> = {
  gull: {
    name: "gull",
    schema: {
      species: { name: "species", type: FieldType.STRING },
      store: { name: "store", type: FieldType.JSON, externalType: "jsonb" },
      nested: { name: "nested", type: FieldType.STRING, nestedJSON: true },
      link: {
        name: "link",
        type: FieldType.LINK,
        fieldName: "birds",
        tableId: "region",
        relationshipType: RelationshipType.MANY_TO_ONE,
      },
    },
  },
  region: {
    name: "region",
    schema: { name: { name: "name", type: FieldType.STRING } },
  },
}

const at = ({
  sql,
  dialect = PostgreSQL,
  explicit = false,
}: {
  sql: string
  dialect?: SQLDialect
  explicit?: boolean
}) => {
  const state = EditorState.create({ doc: sql.replace("|", ""), extensions: [dialect.extension] })
  return new CompletionContext(state, sql.indexOf("|"), explicit)
}

const complete = sqlHints({
  dialect: PostgreSQL,
  entities,
  getParameters: () => [{ name: "species", default: "" }],
})
const suggestions = async (sql: string) =>
  (await complete(at({ sql })))?.options.map((option) => option.label)

const applyFirst = ({
  context,
  result,
}: {
  context: CompletionContext
  result: CompletionResult
}) => {
  const first = result.options[0]
  return context.state
    .update({
      changes: {
        from: result.from,
        to: result.to ?? context.pos,
        insert: typeof first.apply === "string" ? first.apply : first.label,
      },
    })
    .state.doc.toString()
}

describe("SQL suggestions", () => {
  it("shows the active datasource's tables after FROM and JOIN", async () => {
    expect(await suggestions("SELECT * FROM gu|")).toEqual(["gull"])
    expect(await suggestions("SELECT * FROM gull JOIN re|")).toEqual(["region"])
    const empty = sqlHints({ dialect: PostgreSQL })
    expect((await empty(at({ sql: "SELECT * FROM gu|" })))?.options).toEqual([])
  })

  it("resolves aliases and excludes link and nested fields", async () => {
    expect(await suggestions("SELECT g.| FROM gull AS g JOIN region r ON g.id = r.id")).toEqual([
      "species",
      "store",
    ])
    expect(await suggestions("SELECT r.n| FROM region r")).toEqual(["name"])
  })

  it("preserves the alias and database type when completing a column", async () => {
    const context = at({ sql: "SELECT g.st| FROM gull g" })
    const result = (await complete(context))!
    expect(result.options[0].detail).toBe("jsonb")
    expect(applyFirst({ context, result })).toBe("SELECT g.store FROM gull g")
  })

  it("suggests unqualified columns from the current statement", async () => {
    expect(await suggestions("SELECT * FROM region; SELECT sp| FROM gull")).toEqual(["species"])
    expect(await suggestions("SELECT sp|, '; FROM region' FROM gull")).toEqual(["species"])
  })

  it("excludes keywords even when invoked manually", async () => {
    expect(await suggestions("SEL|")).toEqual([])
    expect((await complete(at({ sql: "SEL|", explicit: true })))?.options).toEqual([])
  })

  it("replaces the auto-closed binding without duplicating braces", async () => {
    const context = at({ sql: "SELECT {{ sp| }}" })
    const result = (await complete(context))!
    expect(applyFirst({ context, result })).toBe("SELECT {{ species }}")
  })

  it.each([
    "SELECT 'gu|'",
    "SELECT 1 -- gu|",
    "/* comment\ngu| */",
    "SELECT 12|",
  ])("skips literals and comments in %s", async (sql) => {
    expect(await suggestions(sql)).toBeUndefined()
  })

  it("leaves Enter available after a complete table name", async () => {
    expect(await suggestions("SELECT * FROM gull|")).toBeUndefined()
  })

  it("replaces an existing name when completing in the middle of a word", async () => {
    const context = at({ sql: "SELECT * FROM gu|ll" })
    const result = (await complete(context))!
    expect(applyFirst({ context, result })).toBe("SELECT * FROM gull")
  })

  it.each([
    { dialect: PostgreSQL, name: "Bird List", expected: '"Bird List"' },
    { dialect: MySQL, name: "Bird List", expected: "`Bird List`" },
    { dialect: MSSQL, name: "Bird List", expected: "[Bird List]" },
    { dialect: PostgreSQL, name: 'Bird"List', expected: '"Bird""List"' },
    { dialect: MSSQL, name: "Bird]List", expected: "[Bird]]List]" },
  ])("quotes the table as $expected", async ({ dialect, name, expected }) => {
    const context = at({ sql: "SELECT * FROM bi|", dialect })
    const source = sqlHints({ dialect, entities: { birds: { name, schema: {} } } })
    const result = (await source(context))!
    expect(applyFirst({ context, result })).toBe(`SELECT * FROM ${expected}`)
  })

  it("triggers for two characters, a qualifier or a binding", async () => {
    expect(await suggestions("SELECT g|")).toBeUndefined()
    expect(await suggestions("SELECT gu|")).toEqual(["gull"])
    expect(await suggestions("SELECT gull.|")).toEqual(["species", "store"])
    expect(await suggestions("SELECT {{|}}")).toEqual(["species"])
  })
})
