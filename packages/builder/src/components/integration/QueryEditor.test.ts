import { currentCompletions, startCompletion } from "@codemirror/autocomplete"
import { PostgreSQL } from "@codemirror/lang-sql"
import { EditorView } from "@codemirror/view"
import { FieldType } from "@supertoolmake/types"
import { fireEvent, render, waitFor } from "@testing-library/svelte"
import { describe, expect, it, vi } from "vitest"
import QueryEditor from "./QueryEditor.svelte"

vi.mock("@/stores/portal", async () => {
  const { readable } = await import("svelte/store")
  return { themeStore: readable({ theme: "light" }) }
})

const renderEditor = (value: string) => {
  const onChange = vi.fn()
  const props = {
    mode: "sql" as const,
    dialect: PostgreSQL,
    value: value.replace("|", ""),
    onChange,
  }
  const rendered = render(QueryEditor, { props })
  const view = EditorView.findFromDOM(rendered.container.querySelector(".cm-content")!)!
  view.dispatch({ selection: { anchor: value.indexOf("|") } })
  return { ...rendered, view, onChange }
}

describe("SQL binding editing", () => {
  it.each([
    { key: "Backspace", cursor: "SELECT {{ name }}|" },
    { key: "Delete", cursor: "SELECT {{ name |}}" },
  ])("removes one closing brace per $key press", async ({ key, cursor }) => {
    const { view, onChange } = renderEditor(cursor)
    await fireEvent.keyDown(view.contentDOM, { key })
    await fireEvent.keyDown(view.contentDOM, { key })

    expect(onChange.mock.calls).toEqual([["SELECT {{ name }"], ["SELECT {{ name "]])
  })

  it("highlights SQL keywords and editable bindings", () => {
    const { container } = renderEditor("SELECT {{ name }}|")
    expect(container.querySelector(".tok-keyword")?.textContent).toBe("SELECT")
    expect(container.querySelector(".binding-wrap")?.textContent).toBe("{{ name }}")
  })

  it("uses updated parameters without recreating the editor", async () => {
    const { rerender, view } = renderEditor("SELECT {{ sp| }}")
    await rerender({ parameters: [{ name: "species", default: "" }] })
    startCompletion(view)
    await waitFor(() =>
      expect(currentCompletions(view.state).map((item) => item.label)).toEqual(["species"])
    )
  })
})

describe("SQL suggestion icons", () => {
  it.each([
    { sql: "SELECT * FROM gu|", icon: "table", detail: "Table" },
    { sql: "SELECT gull.sp| FROM gull", icon: "columns", detail: "varchar" },
    { sql: "SELECT {{ sp| }}", icon: "brackets-curly", detail: "Binding" },
  ])("shows the $icon icon and detail", async ({ sql, icon, detail }) => {
    const { rerender, view, container } = renderEditor(sql)
    await rerender({
      entities: {
        gull: {
          name: "gull",
          schema: {
            species: { name: "species", type: FieldType.STRING, externalType: "varchar" },
          },
        },
      },
      parameters: [{ name: "species", default: "" }],
    })
    startCompletion(view)
    await waitFor(() => {
      const option = container.querySelector('[role="option"][aria-selected="true"]')
      expect(option?.querySelector(`.ph-${icon}`)).toBeTruthy()
      expect(option?.querySelector(".cm-completionDetail")?.textContent).toBe(detail)
    })
  })
})
