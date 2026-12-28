#!/usr/bin/env node

import fs from "node:fs"
import { readdir, copyFile, mkdir } from "node:fs/promises"
import path from "node:path"
import { TsconfigPathsPlugin } from "@esbuild-plugins/tsconfig-paths"
import { build } from "esbuild"
import { nodeExternalsPlugin } from "esbuild-node-externals"
import { loadTsConfig } from "load-tsconfig"
import { compile, preprocess } from "svelte/compiler"
import sveltePreprocess from "svelte-preprocess"
import yargs from "yargs"
import { hideBin } from "yargs/helpers"

const svelteCompilePlugin = {
  name: "svelteCompile",
  setup(build) {
    // Compiles `.svelte` files into JS classes so that they can be directly imported into our
    // Typescript packages
    build.onLoad({ filter: /\.svelte$/ }, async args => {
      const source = await fs.promises.readFile(args.path, "utf8")
      const dir = path.dirname(args.path)

      try {
        const preprocessed = await preprocess(
          source,
          sveltePreprocess({ filename: args.path })
        )
        const { js } = compile(preprocessed.code, {
          css: "injected",
          generate: "server",
        })

        return {
          // The code placed in the generated file
          contents: js.code,
          // The loader this is passed to, basically how the above provided content is "treated",
          // the contents provided above will be transpiled and bundled like any other JS file.
          loader: "js",
          // Where to resolve any imports present in the loaded file
          resolveDir: dir,
        }
      } catch (e) {
        return {
          errors: [
            {
              text: e && e.message ? e.message : String(e),
              detail: e,
            },
          ],
        }
      }
    })
  },
}

const argv = yargs(hideBin(process.argv)).parseSync()

export default async function runBuild({ entry, outfile, copyAssets = true }) {
  const start = Date.now()
  const isDev = !process.env.CI

  console.log(`Building in mode dev mode: ${isDev}`)

  const tsconfig = argv["p"] || `tsconfig.build.json`

  const { data: tsconfigPathPluginContent } = loadTsConfig(
    process.cwd(),
    tsconfig
  )

  const sharedConfig = {
    entryPoints: [entry],
    bundle: true,
    minify: !isDev,
    keepNames: true,
    sourcemap: tsconfigPathPluginContent.compilerOptions.sourceMap,
    sourcesContent: false,
    tsconfig,
    plugins: [
      svelteCompilePlugin,
      TsconfigPathsPlugin({ tsconfig: tsconfigPathPluginContent }),
      nodeExternalsPlugin({
        allowList: ["@supertoolmake/frontend-core", "svelte"],
      }),
    ],
    preserveSymlinks: true,
    metafile: true,
    external: [
      "nock",
      "bull",
      "bcrypt",
      "bcryptjs",
      "graphql/*",
      "better-sqlite3",
      "sqlite3",
      "mysql",
      "mysql2",
      "pg",
      "pg-query-stream",
      "pg-native",
    ],
  }

  await mkdir("dist", { recursive: true })

  const hbsFiles = (async () => {
    if (!copyAssets) return
    const dir = await readdir("src", { recursive: true })
    const files = dir.filter(
      entry => entry.endsWith(".hbs") || entry.endsWith("ivm.bundle.js")
    )
    const fileCopyPromises = files.map(file =>
      copyFile(path.join("src", file), `dist/${path.basename(file)}`)
    )

    await Promise.all(fileCopyPromises)
  })()

  const mainBuild = build({
    ...sharedConfig,
    platform: "node",
    format: "esm",
    // Bundled CommonJS dependencies still load Node built-ins at runtime.
    banner: argv.shared
      ? undefined
      : {
          js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url)',
        },
    outfile,
  })

  await Promise.all([hbsFiles, mainBuild])

  if (isDev) {
    fs.writeFileSync(
      `${outfile}.meta.json`,
      JSON.stringify((await mainBuild).metafile)
    )
  }

  console.log(
    "\x1b[32m%s\x1b[0m",
    `Build successfully in ${(Date.now() - start) / 1000} seconds`
  )
}

if (import.meta.main) {
  const entry = argv["e"] || "./src/index.ts"
  const outfile = `dist/${entry.split("/").pop().replace(".ts", ".js")}`
  await runBuild({ entry, outfile })
}
