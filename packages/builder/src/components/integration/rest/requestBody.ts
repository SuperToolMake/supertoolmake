import { applyEdits, format, visit } from "jsonc-parser"
import type { BindingCompletion } from "@/types"

// Keep all offsets intact so whitespace edits can be applied to the original template.
const maskBindings = (text: string) => {
  let quoted = false
  return text.replace(/\\.|"|\{\{\{[^{}]+\}\}\}|\{\{[^{}]+\}\}/g, (token) => {
    if (token === '"') quoted = !quoted
    if (!token.startsWith("{{")) return token
    if (quoted) return "_".repeat(token.length)
    return `"${"_".repeat(token.length - 2)}"`
  })
}

export const jsonBodyError = (text: string) => {
  if (!text.trim()) return ""
  let message = ""
  visit(
    maskBindings(text),
    {
      onError: (_code, _offset, _length, line, column) => {
        if (!message) message = `Invalid JSON at line ${line + 1}, column ${column + 1}`
      },
    },
    { disallowComments: true, allowTrailingComma: false }
  )
  return message
}

export const formatJsonBody = (text: string) => {
  if (!text.trim() || jsonBodyError(text)) return text
  const edits = format(maskBindings(text), undefined, { insertSpaces: true, tabSize: 2 })
  return applyEdits(text, edits)
}

export const requestCompletions = (bindings: { readableBinding: string }[]): BindingCompletion => {
  const options = bindings.map(({ readableBinding }) => ({
    label: readableBinding,
    apply: `{{${readableBinding}}}`,
  }))
  return (context) => {
    const start = context.matchBefore(/\{\{\s*[^{}"]*/)
    if (!start || !options.length) return null
    const prefix = start.text.slice(2).trim().toLowerCase()
    const line = context.state.doc.lineAt(context.pos)
    const suffix = line.text.slice(context.pos - line.from).match(/^[\w.-]*\s*\}\}/)
    return {
      from: start.from,
      to: context.pos + (suffix?.[0].length ?? 0),
      filter: false,
      options: options.filter(({ label }) => label.toLowerCase().includes(prefix)),
    }
  }
}
