#!/usr/bin/env node
import coreBuild from "../../../scripts/build.js"

await Promise.all([
  coreBuild({ entry: "./src/index.ts", outfile: "./dist/index.js" }),
  coreBuild({ entry: "./tests/index.ts", outfile: "./dist/tests/index.js", copyAssets: false }),
])
