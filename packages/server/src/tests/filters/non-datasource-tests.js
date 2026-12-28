import { isDatasourceTest } from "./index.js"

const filter = (paths) => {
  return {
    filtered: paths.filter((path) => !isDatasourceTest(path)),
  }
}

// Jest 30 loads filters synchronously and calls the returned function directly.
export { filter as "module.exports" }
