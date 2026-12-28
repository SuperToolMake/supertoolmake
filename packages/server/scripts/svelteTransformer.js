import { transformSync } from "@babel/core"
import { compile } from "svelte/compiler"

export default {
  process(sourceText) {
    const { js } = compile(sourceText, {
      css: "injected",
      generate: "server",
    })
    const { code } = transformSync(js.code, {
      babelrc: true,
      presets: [["@babel/preset-env", { targets: { node: "current" }, modules: "commonjs" }]],
    })
    return { code }
  },
}
