import { randomUUID as uuid } from "node:crypto"
import fs from "node:fs"
import fsp from "node:fs/promises"
import { join } from "node:path"
import { BadRequestError, db as dbCore, encryption, objectStore } from "@supertoolmake/backend-core"
import { utils } from "@supertoolmake/shared-core"
import type { Database } from "@supertoolmake/types"
import { ObjectStoreBuckets } from "../../../constants"
import { budibaseTempDir } from "../../../utilities/budibaseDir"
import { downloadTemplate, extractTarball } from "../../../utilities/fileSystem"
import { ATTACHMENT_DIRECTORY, DB_EXPORT_FILE, GLOBAL_DB_EXPORT_FILE } from "./constants"

type TemplateType = {
  file?: {
    type?: string
    path: string
    password?: string
  }
  key?: string
}

/**
 * This function manages temporary template files which are stored by Koa.
 * @param template The template object retrieved from the Koa context object.
 * @returns Returns a fs read stream which can be loaded into the database.
 */
async function getTemplateStream(template: TemplateType) {
  if (template.file && template.file.type !== "text/plain") {
    throw new Error("Cannot import a non-text based file.")
  }
  if (template.file) {
    return fs.createReadStream(template.file.path)
  } else if (template.key) {
    const [type, name] = template.key.split("/")
    const tmpPath = await downloadTemplate(type, name)
    return fs.createReadStream(join(tmpPath, name, "db", "dump.txt"))
  } else {
    throw new Error("Either file or key is required.")
  }
}

export async function untarFile(file: { path: string }) {
  const tmpPath = join(budibaseTempDir(), uuid())
  await fsp.mkdir(tmpPath)
  // extract the tarball
  await extractTarball(file.path, tmpPath)
  return tmpPath
}

async function decryptFiles(path: string, password: string) {
  try {
    const processDirectory = async (dirPath: string) => {
      for (const file of await fsp.readdir(dirPath)) {
        const inputPath = join(dirPath, file)
        if (!inputPath.endsWith(ATTACHMENT_DIRECTORY)) {
          const stats = await fsp.lstat(inputPath)
          if (stats.isFile() && inputPath.endsWith(".enc")) {
            const outputPath = inputPath.replace(/\.enc$/, "")
            await encryption.decryptFile(inputPath, outputPath, password)
            await fsp.rm(inputPath)
          } else if (stats.isDirectory()) {
            await processDirectory(inputPath)
          }
        }
      }
    }

    await processDirectory(path)
  } catch (err) {
    if (err && typeof err === "object" && "code" in err && err.code === "Z_DATA_ERROR") {
      throw new BadRequestError(
        "Workspace could not be decrypted. Check your password and try again."
      )
    }
    throw err
  }
}

export function getGlobalDBFile(tmpPath: string) {
  return fs.readFileSync(join(tmpPath, GLOBAL_DB_EXPORT_FILE), "utf8")
}

export function getListOfAppsInMulti(tmpPath: string) {
  return fs.readdirSync(tmpPath).filter((dir) => dir !== GLOBAL_DB_EXPORT_FILE)
}

export async function importWorkspace(workspaceId: string, db: Database, template: TemplateType) {
  const prodAppId = dbCore.getProdWorkspaceID(workspaceId)
  let dbStream: fs.ReadStream
  const isTar = template?.file?.type?.endsWith("gzip")
  const isDirectory = template.file && (await fsp.lstat(template.file.path)).isDirectory()
  let tmpPath: string | undefined
  if (template.file && (isTar || isDirectory)) {
    tmpPath = isTar ? await untarFile(template.file) : template.file.path
    if (isTar && template.file.password) {
      await decryptFiles(tmpPath, template.file.password)
    }
    const contents = await fsp.readdir(tmpPath)
    const stillEncrypted = Boolean(contents.find((name) => name.endsWith(".enc")))
    if (stillEncrypted) {
      throw new BadRequestError("Files are encrypted but no password has been supplied.")
    }
    const isInvalid = !contents.find((name) => name === DB_EXPORT_FILE)
    if (isInvalid) {
      throw new Error("App export does not appear to be valid - no DB file found.")
    }
    // have to handle object import
    {
      const promises = []
      const excludedFiles = [GLOBAL_DB_EXPORT_FILE, DB_EXPORT_FILE]

      for (let filename of contents) {
        const path = join(tmpPath, filename)
        if (excludedFiles.includes(filename)) {
          continue
        }
        filename = join(prodAppId, filename)
        if ((await fsp.lstat(path)).isDirectory()) {
          promises.push(objectStore.uploadDirectory(ObjectStoreBuckets.APPS, path, filename))
        } else {
          promises.push(
            objectStore.upload({
              bucket: ObjectStoreBuckets.APPS,
              path,
              filename,
            })
          )
        }
      }
      await Promise.all(promises)
      const uploadedFiles = await fsp.readdir(tmpPath, { recursive: true })

      const filesToDelete: string[] = []
      await utils.parallelForeach(
        objectStore.listAllObjects(objectStore.ObjectStoreBuckets.APPS, prodAppId),
        async (file) => {
          if (
            file.Key &&
            !uploadedFiles.includes(file.Key.replace(new RegExp(`^${prodAppId}/`), ""))
          ) {
            filesToDelete.push(file.Key)
          }
        },
        5
      )

      if (filesToDelete.length) {
        await objectStore.deleteFiles(objectStore.ObjectStoreBuckets.APPS, filesToDelete)
      }
    }
    dbStream = fs.createReadStream(join(tmpPath, DB_EXPORT_FILE))
  } else {
    dbStream = await getTemplateStream(template)
  }
  const { ok } = await db.load(dbStream)
  if (!ok) {
    throw "Error loading database dump from template."
  }
  // clear up afterward
  if (tmpPath) {
    await fsp.rm(tmpPath, { recursive: true, force: true })
  }
  return ok
}
