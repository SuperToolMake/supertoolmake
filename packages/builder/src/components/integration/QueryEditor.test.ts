import { render } from "@testing-library/svelte"
import CodeMirror from "codemirror"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import QueryEditor from "./QueryEditor.svelte"

vi.mock("@/stores/portal", async () => {
  const { readable } = await import("svelte/store")
  return { themeStore: readable({ theme: "light" }) }
})

describe("SQL binding editing", () => {
  beforeEach(() => {
    // jsdom does not implement the range measurements CodeMirror uses.
    vi.spyOn(document, "createRange").mockImplementation(() =>
      Object.assign(new Range(), {
        getBoundingClientRect: () => new DOMRect(),
        getClientRects: () => [],
      })
    )
  })

  afterEach(() => vi.restoreAllMocks())

  it.each([
    { key: "Backspace", command: "delCharBefore", cursor: "SELECT {{ name }}|" },
    { key: "Delete", command: "delCharAfter", cursor: "SELECT {{ name |}}" },
  ])("removes one closing brace per $key press", ({ command, cursor }) => {
    const createEditor = vi.spyOn(CodeMirror, "fromTextArea")
    const onChange = vi.fn()
    render(QueryEditor, {
      props: { mode: "text/x-pgsql", value: cursor.replace("|", ""), onChange },
    })
    const editor = createEditor.mock.results[0].value
    editor.setCursor(editor.posFromIndex(cursor.indexOf("|")))
    editor.execCommand(command)
    editor.execCommand(command)

    expect(onChange.mock.calls).toEqual([["SELECT {{ name }"], ["SELECT {{ name "]])
  })
})
