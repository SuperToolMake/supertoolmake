import {
  type Completion,
  type CompletionContext,
  type CompletionSource,
  ifNotIn,
} from "@codemirror/autocomplete"
import { MSSQL, PostgreSQL, type SQLDialect, schemaCompletionSource } from "@codemirror/lang-sql"
import { syntaxTree } from "@codemirror/language"
import { FieldType, type QueryParameter, type Table } from "@supertoolmake/types"

interface SqlOptions {
  dialect: SQLDialect
  entities?: Record<string, Pick<Table, "name" | "schema">>
  getParameters?: () => QueryParameter[]
}

// CodeMirror skips identifier quoting for completions with type details.
const identifier = ({ name, dialect }: { name: string; dialect: SQLDialect }) => {
  if (/^[a-z_][\w$]*$/i.test(name) && !(dialect === PostgreSQL && /[A-Z]/.test(name))) {
    return name
  }
  const open = dialect === MSSQL ? "[" : dialect.spec.identifierQuotes?.[0] || '"'
  const close = open === "[" ? "]" : open
  return open + name.replaceAll(close, close + close) + close
}

const buildSchema = ({ entities = {}, dialect }: SqlOptions) =>
  Object.fromEntries(
    Object.values(entities).map(({ name, schema }) => [
      name,
      {
        self: { label: name, type: "class", detail: "Table", apply: identifier({ name, dialect }) },
        children: Object.values(schema)
          .filter((field) => field.type !== FieldType.LINK && !field.nestedJSON)
          .map(
            (field): Completion => ({
              label: field.name,
              type: "property",
              detail: field.externalType || field.type,
              apply: identifier({ name: field.name, dialect }),
            })
          ),
      },
    ])
  )

const defaultTable = ({ state, pos }: CompletionContext) => {
  const token = syntaxTree(state).resolveInner(pos, -1)
  const statement = token.parent
  if (statement?.name !== "Statement") return
  const text = (node: { from: number; to: number }) => state.sliceDoc(node.from, node.to)
  if (token.prevSibling && /^(from|join|into|update)$/i.test(text(token.prevSibling))) return
  const table = statement
    .getChildren("Keyword")
    .find((node) => /^(from|update|into)$/i.test(text(node)))?.nextSibling
  if (table?.name === "Identifier") return text(table)
}

export const sqlHints = ({
  dialect,
  entities,
  getParameters = () => [],
}: SqlOptions): CompletionSource => {
  const schema = buildSchema({ dialect, entities })
  let table: string | undefined
  let complete = schemaCompletionSource({ schema, dialect })

  return ifNotIn(["String", "LineComment", "BlockComment", "Number"], async (context) => {
    const { state, pos, explicit } = context
    const binding = context.matchBefore(/\{\{\s*[^{}]*$/)
    const after = state.sliceDoc(pos, state.doc.lineAt(pos).to)
    if (binding) {
      const prefix = binding.text.slice(2).trimStart().toLowerCase()
      const suffix = after.match(/^[\w.-]*\s*\}\}/)?.[0] || ""
      return {
        from: binding.from,
        to: pos + suffix.length,
        filter: false,
        options: getParameters()
          .filter(({ name }) => name.trim() && name.toLowerCase().startsWith(prefix))
          .map(({ name }) => ({
            label: name,
            type: "variable",
            detail: "Binding",
            apply: `{{ ${name} }}`,
          })),
      }
    }

    if (!explicit && !context.matchBefore(/(?:[\w$]{2}|[\w$]\.[\w$]?)$/)) return null
    const name = defaultTable(context)
    const current = name && Object.hasOwn(schema, name) ? name : undefined
    if (current !== table) {
      table = current
      complete = schemaCompletionSource({ schema, dialect, defaultTable: table })
    }
    const result = await complete(context)
    if (!result) return null

    const prefix = state.sliceDoc(result.from, pos).toLowerCase()
    const options = result.options.filter((option) => option.label.toLowerCase().startsWith(prefix))
    if (!explicit && options.some((option) => option.label.toLowerCase() === prefix)) return null
    const to = result.to ?? pos + (after.match(/^[\w$]+/)?.[0].length || 0)
    return { from: result.from, to, options: options.slice(0, 100), filter: false }
  })
}
