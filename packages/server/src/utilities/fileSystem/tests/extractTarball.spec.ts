import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import * as tar from "tar"
import { extractTarball } from "../filesystem"

describe("extractTarball", () => {
  it("extracts regular files and skips archive links", async () => {
    const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "supertoolmake-archive-"))
    const source = path.join(fixture, "source")
    const archive = path.join(fixture, "archive.tar.gz")
    const destination = path.join(fixture, "destination")

    try {
      fs.mkdirSync(source)
      fs.mkdirSync(destination)
      fs.writeFileSync(path.join(source, "file.txt"), "safe content")
      fs.linkSync(path.join(source, "file.txt"), path.join(source, "hardlink.txt"))
      fs.symlinkSync("file.txt", path.join(source, "symlink.txt"))
      await tar.create({ cwd: source, file: archive, gzip: true, jobs: 1 }, [
        "file.txt",
        "hardlink.txt",
        "symlink.txt",
      ])

      await extractTarball(archive, destination)

      expect(fs.readdirSync(destination)).toEqual(["file.txt"])
      expect(fs.readFileSync(path.join(destination, "file.txt"), "utf8")).toBe("safe content")
    } finally {
      fs.rmSync(fixture, { recursive: true, force: true })
    }
  })
})
