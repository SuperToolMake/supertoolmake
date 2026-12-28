#!/usr/bin/env node
import fs from "node:fs"
import { join } from "node:path"
import { db, env } from "@supertoolmake/backend-core"
import { DocumentType } from "@supertoolmake/types"
import yargs from "yargs"
import { hideBin } from "yargs/helpers"

const userMetadataPrefix = `${DocumentType.ROW}${db.SEPARATOR}${db.InternalTable.USER_METADATA}${db.SEPARATOR}`
const linkMetadataPrefix = `${DocumentType.LINK}${db.SEPARATOR}${db.InternalTable.USER_METADATA}${db.SEPARATOR}`

// Script to export a chosen budibase app into a package
// Usage: ./scripts/exportAppTemplate.js export --name=Funky --appId=appId

await yargs(hideBin(process.argv))
  .command(
    "export",
    "Export an existing budibase application to the .budibase/templates directory",
    {
      name: {
        description: "The name of the newly exported template",
        alias: "n",
        type: "string",
      },
      appId: {
        description: "The appId of the application you want to export",
        alias: "app",
        type: "string",
      },
    },
    async (args) => {
      if (!env.isDev()) {
        throw "Only works in dev"
      }
      const name = args.name,
        appId = args.appId
      console.log("Exporting app..")
      if (name == null || appId == null) {
        console.error(
          "Unable to export without a name and app ID being specified, check help for more info."
        )
        return
      }
      const exportPath = join(process.cwd(), name, "db")
      db.CouchDatabase.init()
      fs.mkdirSync(exportPath, { recursive: true })
      const writeStream = fs.createWriteStream(join(exportPath, "dump.text"))
      // perform couch dump

      await db.doWithDB(appId, async (database) => {
        return database.dump(writeStream, {
          filter: (doc) =>
            !(doc._id.includes(userMetadataPrefix) || doc._id.includes(linkMetadataPrefix)),
        })
      })
      console.log(`Template ${name} exported to ${exportPath}`)
    }
  )
  .help()
  .alias("help", "h")
  .parseAsync()
