#!/usr/bin/env node
import fs from "node:fs"
import { join } from "node:path"
import coreBuild from "../../../scripts/build.js"

const dir = join(import.meta.dirname, "..")
const entryPath = join(dir, "src")
const outfilePath = join(dir, "dist")

// worker-farm loads a separate entry point for each child process.
const ignoredFiles = new Set(["definitions.ts", "index.ts", "utils.ts"])
const threads = fs
  .readdirSync(join(entryPath, "threads"))
  .filter((file) => file.endsWith(".ts") && !ignoredFiles.has(file))

await Promise.all([
  coreBuild({ entry: join(entryPath, "index.ts"), outfile: join(outfilePath, "index.js") }),
  ...threads.map((file) =>
    coreBuild({
      entry: join(entryPath, "threads", file),
      outfile: join(outfilePath, file.replace(/\.ts$/, ".js")),
      copyAssets: false,
    })
  ),
])
