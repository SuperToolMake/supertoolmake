import { DocumentType } from "@supertoolmake/types"
import { assertDocumentIdType, assertTableId } from "../documentId"

describe("document ID validation", () => {
  describe("assertDocumentIdType", () => {
    it("accepts IDs in the expected namespace", () => {
      expect(() => assertDocumentIdType("query_example", DocumentType.QUERY)).not.toThrow()
    })

    it.each([
      "table_example",
      "unknown_example",
      undefined,
    ])("rejects an ID outside the expected namespace: %s", (id) => {
      expect(() => assertDocumentIdType(id, DocumentType.QUERY)).toThrow("Invalid document ID")
    })
  })

  describe("assertTableId", () => {
    it.each([
      "ta_example",
      "datasource_source__table",
      "datasource_plus_source__table",
    ])("accepts a valid table ID: %s", (id) => {
      expect(() => assertTableId(id)).not.toThrow()
    })

    it.each([
      "ro_example",
      "datasource_plus_source",
      "datasource_plus_source__",
    ])("rejects an invalid table ID: %s", (id) => {
      expect(() => assertTableId(id)).toThrow("Invalid table ID")
    })
  })
})
