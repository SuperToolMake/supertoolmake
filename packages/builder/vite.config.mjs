import { svelte } from "@sveltejs/vite-plugin-svelte"
import replace from "@rollup/plugin-replace"
import { defineConfig, loadEnv } from "vite"
import path from "path"
import { fileURLToPath } from "url"
import typescript from "@rollup/plugin-typescript"

const ignoredWarnings = [
  "unused-export-let",
  "css-unused-selector",
  "module-script-reactive-declaration",
  "a11y-no-onchange",
  "a11y-click-events-have-key-events",
  "element_invalid_self_closing_tag",
]

export default defineConfig(({ mode }) => {
  const isProduction = mode === "production"
  const env = loadEnv(mode, process.cwd())
  const __dirname = path.dirname(fileURLToPath(import.meta.url))

  // Plugins to only run in dev
  const devOnlyPlugins = []

  return {
    test: {
      setupFiles: ["./vitest.setup.js"],
      globals: true,
      environment: "jsdom",
      // Let jsdom provide storage instead of Node's file-backed globals.
      execArgv: ["--no-webstorage"],
      deps: {
        web: {
          transformCss: true,
        },
      },
      server: {
        deps: {
          inline: [/@budibase\/bbui/, /@spectrum-css/, /easymde/],
        },
      },
    },
    server: {
      fs: {
        strict: false,
      },
      hmr: {
        protocol: env.VITE_HMR_PROTOCOL || "ws",
        clientPort: env.VITE_HMR_CLIENT_PORT || 3000,
        path: env.VITE_HMR_PATH || "/",
      },
      port: 3000,
    },
    base: "/builder/",
    build: {
      minify: isProduction,
      outDir: "../server/builder",
      sourcemap: !isProduction,
    },
    plugins: [
      typescript({ outDir: "../server/builder/dist" }),
      svelte({
        // Ensure this package's Svelte config is used
        configFile: path.resolve(__dirname, "svelte.config.mjs"),
        emitCss: true,
        // HMR is enabled automatically in dev; prefer compilerOptions.hmr (see svelte.config.mjs)
        onwarn: (warning, handler) => {
          // Ignore some warnings
          if (!ignoredWarnings.includes(warning.code)) {
            handler(warning)
          }
        },
      }),
      replace({
        preventAssignment: true,
        "process.env.NODE_ENV": JSON.stringify(
          isProduction ? "production" : "development"
        ),
      }),
      ...(isProduction ? [] : devOnlyPlugins),
    ],
    optimizeDeps: {
      // Let vite-plugin-svelte manage Svelte library prebundling
      exclude: ["@roxi/routify", "fsevents"],
    },
    resolve: {
      conditions:
        mode === "test"
          ? ["browser"]
          : !isProduction
            ? ["svelte", "development", "browser", "default"]
            : ["svelte", "production", "browser", "default"],

      dedupe: ["@roxi/routify", "svelte"],
      alias: {
        "@supertoolmake/types": path.resolve(__dirname, "../types/src"),
        "@supertoolmake/shared-core": path.resolve(
          __dirname,
          "../shared-core/src"
        ),
        "@supertoolmake/bbui": path.resolve(__dirname, "../bbui/src"),
        "@": path.resolve(__dirname, "src"),
        assets: path.resolve(__dirname, "assets"),
      },
    },
  }
})
