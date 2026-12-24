import type { JSONValue } from "@supertoolmake/types"

const maxRows = 100
const maxBytes = 1_000_000
const chunkSize = 32 * 1024

// Escape long strings in pieces so a single field cannot exhaust the preview budget
// before we get a chance to stop. JSON.stringify also escapes lone surrogates.
function* quoted(text: string) {
  if (text.length <= chunkSize) {
    yield JSON.stringify(text)
    return
  }
  yield '"'
  for (let i = 0; i < text.length; ) {
    let end = Math.min(i + chunkSize, text.length)
    const last = text.charCodeAt(end - 1)
    if (end < text.length && last >= 0xd800 && last <= 0xdbff) end--
    yield JSON.stringify(text.slice(i, end)).slice(1, -1)
    i = end
  }
  yield '"'
}

// Input is parsed JSON. Indent previews, and keep downloads compact.
interface JsonOptions {
  value: JSONValue
  indent?: string
}

function* jsonParts({ value, indent }: JsonOptions): Generator<string> {
  if (typeof value === "string") {
    yield* quoted(value)
    return
  }
  if (value === null || typeof value !== "object") {
    yield JSON.stringify(value)
    return
  }

  const childIndent = indent === undefined ? undefined : `${indent}  `
  const line = childIndent ? `\n${childIndent}` : ""
  let separator = line
  if (Array.isArray(value)) {
    yield "["
    for (const item of value) {
      yield separator
      yield* jsonParts({ value: item, indent: childIndent })
      separator = `,${line}`
    }
  } else {
    yield "{"
    for (const key in value) {
      if (!Object.hasOwn(value, key)) continue
      yield separator
      yield* quoted(key)
      yield line ? ": " : ":"
      yield* jsonParts({ value: value[key], indent: childIndent })
      separator = `,${line}`
    }
  }
  if (separator !== line && indent !== undefined) yield `\n${indent}`
  yield Array.isArray(value) ? "]" : "}"
}

export const previewJSON = (rows: JSONValue[]) => {
  const single = rows.length === 1
  const encoder = new TextEncoder()
  const complete: string[] = []
  // Reserve the opening and closing brackets and newlines for an array.
  let remaining = maxBytes - (single ? 0 : 4)
  let sizeLimited = false
  for (let i = 0; i < Math.min(rows.length, maxRows); i++) {
    const indent = single ? "" : "  "
    let row = indent
    remaining -= indent.length + (i ? 2 : 0)
    for (const part of jsonParts({ value: rows[i], indent })) {
      remaining -= encoder.encode(part).length
      if (remaining < 0) break
      row += part
    }
    if (remaining < 0) {
      sizeLimited = true
      break
    }
    complete.push(row)
  }

  let text = complete[0] ?? ""
  if (!single && complete.length) text = `[\n${complete.join(",\n")}\n]`
  return { text, count: complete.length, sizeLimited }
}

export const jsonFile = async (rows: JSONValue[]) => {
  const parts: Blob[] = []
  let start = performance.now()
  let buffer = ""
  for (const part of jsonParts({ value: rows.length === 1 ? rows[0] : rows })) {
    buffer += part
    if (buffer.length < chunkSize) continue
    parts.push(new Blob([buffer]))
    buffer = ""
    if (performance.now() - start > 16) {
      await new Promise((resolve) => setTimeout(resolve, 0))
      start = performance.now()
    }
  }
  return new Blob([...parts, buffer], { type: "application/json" })
}
