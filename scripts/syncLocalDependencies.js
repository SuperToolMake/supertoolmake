import fs from "node:fs"
import path from "node:path"
import semver from "semver"

// Get the version argument from the command line
const version = process.argv[2]
if (!version) {
  console.error("Usage: node syncLocalDependencies.js <version>")
  process.exit(1)
}

const packagesDir = path.join(import.meta.dirname, "..", "packages")

// Enumerate the workspaces locally instead of relying on `yarn workspaces info`,
// which was removed in Yarn 4
const workspaces = fs
  .readdirSync(packagesDir)
  .map(dir => path.join(packagesDir, dir))
  .filter(dir => fs.existsSync(path.join(dir, "package.json")))
  .map(dir => ({
    dir,
    manifest: JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf-8")),
  }))

const workspaceVersions = new Map(
  workspaces.map(({ manifest }) => [manifest.name, manifest.version])
)

workspaces.forEach(({ dir, manifest }) => {
  let hasChanges = false
  const sections = ["dependencies", "devDependencies", "peerDependencies"]

  sections.forEach(section => {
    const dependencies = manifest[section]
    if (!dependencies) {
      return
    }

    Object.entries(dependencies).forEach(([dependency, range]) => {
      const workspaceVersion = workspaceVersions.get(dependency)
      if (!workspaceVersion) {
        return
      }

      let satisfied = false
      try {
        satisfied = semver.satisfies(workspaceVersion, range)
      } catch {
        // An unparseable range counts as mismatched
      }

      if (!satisfied) {
        dependencies[dependency] = version
        hasChanges = true
      }
    })
  })

  if (hasChanges) {
    fs.writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify(manifest, null, 2) + "\n"
    )
  }
})
