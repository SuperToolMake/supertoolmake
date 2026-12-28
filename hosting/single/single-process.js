#!/usr/bin/env node

async function startService({ name, directory }) {
  console.log(`Starting ${name} in combined process mode...`)
  process.chdir(directory)
  await import(`${directory}/dist/index.js`)
}

await startService({ name: "app", directory: "/app" })
await startService({ name: "worker", directory: "/worker" })
process.chdir("/app")
