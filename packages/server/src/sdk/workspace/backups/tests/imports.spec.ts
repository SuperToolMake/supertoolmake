import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { encryption } from "@supertoolmake/backend-core"
import type { Database } from "@supertoolmake/types"
import * as tar from "tar"
import { budibaseTempDir } from "../../../../utilities/budibaseDir"
import { importWorkspace } from "../imports"

describe("workspace import password errors", () => {
  let fixtureDir: string
  let archivePath: string
  let tempEntriesBeforeImport: Set<string>

  beforeEach(async () => {
    fixtureDir = await fs.mkdtemp(path.join(os.tmpdir(), "supertoolmake-import-"))
    archivePath = path.join(fixtureDir, "export.tar.gz")
    const sourcePath = path.join(fixtureDir, "attachment.txt")
    await fs.writeFile(sourcePath, "encrypted attachment")
    await encryption.encryptFile(
      { dir: fixtureDir, filename: "attachment.txt" },
      "correct-password"
    )
    await tar.create({ gzip: true, file: archivePath, cwd: fixtureDir }, ["attachment.txt.enc"])

    const tempDir = budibaseTempDir()
    await fs.mkdir(tempDir, { recursive: true })
    tempEntriesBeforeImport = new Set(await fs.readdir(tempDir))
  })

  afterEach(async () => {
    const tempDir = budibaseTempDir()
    const newEntries = (await fs.readdir(tempDir)).filter(
      (entry) => !tempEntriesBeforeImport.has(entry)
    )
    await Promise.all(
      newEntries.map((entry) => fs.rm(path.join(tempDir, entry), { recursive: true, force: true }))
    )
    await fs.rm(fixtureDir, { recursive: true, force: true })
  })

  const importArchive = (password?: string) =>
    importWorkspace("app_password_test", {} as Database, {
      file: {
        type: "application/gzip",
        path: archivePath,
        password,
      },
    })

  it("returns a bad request when the encrypted archive has no password", async () => {
    await expect(importArchive()).rejects.toMatchObject({
      status: 400,
      message: "Files are encrypted but no password has been supplied.",
    })
  })

  it("returns a bad request when the archive password is incorrect", async () => {
    await expect(importArchive("incorrect-password")).rejects.toMatchObject({
      status: 400,
      message: "Workspace could not be decrypted. Check your password and try again.",
    })
  })
})
