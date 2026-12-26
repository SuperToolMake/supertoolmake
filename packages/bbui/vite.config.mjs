import { svelte } from "@sveltejs/vite-plugin-svelte"
import { defineConfig } from "vite"
import path from "path"
import cssInjectedByJsPlugin from "vite-plugin-css-injected-by-js"

export default defineConfig(({ mode }) => {
  const isProduction = mode === "production"
  return {
    build: {
      sourcemap: !isProduction,
      lib: {
        entry: "src/index.ts",
        formats: ["es"],
      },
    },
    plugins: [
      svelte({
        emitCss: true,
      }),
      cssInjectedByJsPlugin(),
    ],
    resolve: {
      alias: {
        "@supertoolmake/shared-core": path.resolve(
          import.meta.dirname,
          "../shared-core/src"
        ),
        "@supertoolmake/types": path.resolve(import.meta.dirname, "../types/src"),
      },
    },
  }
})
