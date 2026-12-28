import fs from "node:fs"

export function isDatasourceTest(path) {
  const content = fs.readFileSync(path, "utf8")
  return content.includes("datasourceDescribe(")
}
