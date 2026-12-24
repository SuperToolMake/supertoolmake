import CodeMirror from "codemirror"
import "codemirror/addon/hint/sql-hint"
import { FieldType, type QueryParameter, type Table } from "@supertoolmake/types"

const icons = {
  Table: "table",
  Column: "columns",
  Binding: "brackets-curly",
}

interface SqlTable {
  text: string
  columns: CodeMirror.Hint[]
}

// The SQL addon also accepts rich column hints and preserves them through alias resolution.
interface SqlHintFunction extends CodeMirror.HintFunction {
  (
    editor: CodeMirror.Editor,
    options: { tables: SqlTable[]; defaultTable?: string; disableKeywords: boolean }
  ): CodeMirror.Hints
}

const completeSql = CodeMirror.hint.sql as SqlHintFunction

const renderHint =
  ({ kind, label, detail = kind }: { kind: keyof typeof icons; label: string; detail?: string }) =>
  (element: HTMLLIElement) => {
    element.parentElement?.classList.add("sql-hints")
    const icon = document.createElement("i")
    icon.className = `ph ph-regular ph-${icons[kind]}`
    icon.setAttribute("aria-hidden", "true")
    const name = document.createElement("span")
    name.textContent = label
    const info = document.createElement("small")
    info.textContent = detail
    element.append(icon, name, info)
  }

export const buildSqlTables = (
  entities: Record<string, Pick<Table, "name" | "schema">> = {}
): SqlTable[] =>
  Object.values(entities).map(({ name, schema }) => ({
    text: name,
    columns: Object.values(schema)
      .filter((field) => field.type !== FieldType.LINK && !field.nestedJSON)
      .map((field) => ({
        text: field.name,
        displayText: field.name,
        render: renderHint({
          kind: "Column",
          label: field.name,
          detail: field.externalType || field.type,
        }),
      })),
  }))

interface SqlContext {
  editor: CodeMirror.Editor
  tables: SqlTable[]
  parameters?: QueryParameter[]
  manual?: boolean
}

const quoteIdentifier = ({
  name,
  mode,
}: {
  name: string
  mode: CodeMirror.EditorConfiguration["mode"]
}) => {
  if (/^[a-z_][\w$]*$/i.test(name) && !(mode === "text/x-pgsql" && /[A-Z]/.test(name))) {
    return name
  }
  if (mode === "text/x-mysql") return `\`${name.replaceAll("`", "``")}\``
  if (mode === "text/x-mssql") return `[${name.replaceAll("]", "]]")}]`
  return `"${name.replaceAll('"', '""')}"`
}

export const sqlHints = ({
  editor,
  tables,
  parameters = [],
  manual = false,
}: SqlContext): CodeMirror.Hints | null => {
  const cursor = editor.getCursor()
  const token = editor.getTokenAt(cursor, true)
  if (token.type === "string" || token.type === "comment" || token.type === "number") return null

  const line = editor.getLine(cursor.line)
  const before = line.slice(0, cursor.ch)
  const binding = before.match(/\{\{\s*([^{}]*)$/)
  if (binding) {
    const suffix = line.slice(cursor.ch).match(/^[\w.-]*\s*\}\}/)?.[0] || ""
    return {
      from: CodeMirror.Pos(cursor.line, binding.index!),
      to: CodeMirror.Pos(cursor.line, cursor.ch + suffix.length),
      list: parameters
        .filter(
          ({ name }) => name.trim() && name.toLowerCase().startsWith(binding[1].toLowerCase())
        )
        .map(({ name }) => ({
          text: `{{ ${name} }}`,
          render: renderHint({ kind: "Binding", label: name }),
        })),
    }
  }

  const sql = editor.getValue()
  const offset = editor.indexFromPos(cursor)
  const start = sql.lastIndexOf(";", offset - 1) + 1
  const tableOnly = /\b(?:from|join|into|update)\s+[\w$]*$/i.test(sql.slice(start, offset))
  const statement = sql.slice(start).split(";", 1)[0]
  const defaultTable = tableOnly
    ? undefined
    : statement.match(/\b(?:from|update|into)\s+([\w$]+)/i)?.[1]
  const hints = completeSql(editor, {
    tables,
    defaultTable,
    disableKeywords: true,
  })

  const prefix = before.slice(hints.from.ch).toLowerCase()
  const mode = editor.getOption("mode")
  const list: CodeMirror.Hint[] = []
  for (const item of hints.list) {
    const hint = typeof item === "string" ? { text: item } : item
    // Leave Enter and Tab alone once the user has typed a complete name.
    if (!manual && hint.text.toLowerCase() === prefix) return null
    const label = hint.displayText || hint.text
    const qualifier = hint.text.slice(0, hint.text.length - label.length)
    const text = qualifier + quoteIdentifier({ name: label, mode })
    const render = hint.render || renderHint({ kind: "Table", label })
    list.push({ text, render })
    if (list.length === 100) break
  }
  const suffix = line.slice(cursor.ch).match(/^[\w$]+/)?.[0] || ""
  return { from: hints.from, to: CodeMirror.Pos(cursor.line, cursor.ch + suffix.length), list }
}

export const showSqlHints = (context: SqlContext) => {
  context.editor.showHint({
    hint: () => sqlHints(context),
    completeSingle: false,
    paddingForScrollbar: false,
    closeCharacters: /[^\w$.]/,
  })
}

export const shouldSuggest = (editor: CodeMirror.Editor) => {
  const { line, ch } = editor.getCursor()
  const before = editor.getLine(line).slice(0, ch)
  return /(?:[\w$]{2}|[\w$]\.|\{\{\s*)$/.test(before)
}
