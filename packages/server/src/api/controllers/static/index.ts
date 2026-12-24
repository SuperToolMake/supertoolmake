import { randomUUID as uuid } from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { PutObjectCommand, S3 } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { BadRequestError, configs, context, objectStore, utils } from "@supertoolmake/backend-core"
import { processString } from "@supertoolmake/string-templates"
import {
  type AppProps,
  type BBUploadedFile,
  type Ctx,
  DocumentType,
  type GetSignedUploadUrlRequest,
  type GetSignedUploadUrlResponse,
  type ProcessAttachmentResponse,
  type ServeAppResponse,
  type ServeBuilderPreviewResponse,
  type ServeClientLibraryResponse,
  SourceName,
  type UserCtx,
  type Workspace,
} from "@supertoolmake/types"
import send from "koa-send"
import sharp from "sharp"
import { render } from "svelte/server"
import { ObjectStoreBuckets } from "../../../constants"
import { getThemeVariables } from "../../../constants/themes"
import env from "../../../environment"
import sdk from "../../../sdk"
import { join } from "../../../utilities/centralPath"
import {
  loadHandlebarsFile,
  NODE_MODULES_PATH,
  shouldServeLocally,
} from "../../../utilities/fileSystem"
import { authorizeS3Upload } from "./s3Upload"
import AppComponent from "./templates/App.svelte"

const getUploadFilename = (file: unknown) => {
  if (!file || typeof file !== "object") {
    return
  }
  const upload = file as {
    originalFilename?: string | null
  }
  return upload.originalFilename || undefined
}

const getUploadPath = (file: unknown) => {
  if (!file || typeof file !== "object") {
    return
  }
  const upload = file as {
    filepath?: string
  }
  return upload.filepath
}

const getUploadMimeType = (file: unknown) => {
  if (!file || typeof file !== "object") {
    return
  }
  const upload = file as {
    mimetype?: string | null
  }
  return upload.mimetype || undefined
}

const PUBLIC_CLIENT_ASSETS = new Set(["manifest.json", "budibase-client.js"])
const PUBLIC_CLIENT_CHUNK = /^chunks\/[a-zA-Z0-9_.-]+\.js$/

export const uploadFile = async (ctx: Ctx<void, ProcessAttachmentResponse>) => {
  const file = ctx.request?.files?.file
  if (!file) {
    throw new BadRequestError("No file provided")
  }

  const files = file && Array.isArray(file) ? Array.from(file) : [file]

  ctx.body = await Promise.all(
    files.map(async (file) => {
      const fileName = getUploadFilename(file)
      const filePath = getUploadPath(file)
      const rawMimeType = getUploadMimeType(file)

      if (!fileName) {
        throw new BadRequestError("Attempted to upload a file without a filename")
      }

      const extension = [...fileName.split(".")].pop()
      if (!extension) {
        throw new BadRequestError(
          `File "${fileName}" has no extension, an extension is required to upload a file`
        )
      }

      // filenames converted to UUIDs so they are unique
      const processedFileName = `${uuid()}.${extension}`

      const s3Key = `${context.getProdWorkspaceId()}/attachments/${processedFileName}`

      const response = await objectStore.upload({
        bucket: ObjectStoreBuckets.APPS,
        filename: s3Key,
        path: filePath,
        type: rawMimeType,
      })

      return {
        size: file.size,
        name: fileName,
        url: await objectStore.getAppFileUrl(s3Key),
        extension,
        key: response.Key!,
      }
    })
  )
}

export const serveApp = async (ctx: UserCtx<void, ServeAppResponse>) => {
  // No app ID found, cannot serve - return message instead
  const workspaceId = context.getWorkspaceId()
  if (!workspaceId) {
    ctx.body = "No content found - requires app ID"
    return
  }

  const bbHeaderEmbed = ctx.request.get("x-budibase-embed")?.toLowerCase() === "true"
  const [settingsConfigDoc] = await Promise.all([configs.getSettingsConfigDoc()])
  // incase running direct from TS
  let appHbsPath = join(__dirname, "app.hbs")
  if (!fs.existsSync(appHbsPath)) {
    appHbsPath = join(__dirname, "templates", "app.hbs")
  }

  try {
    context.getWorkspaceDB({ skip_setup: true })

    const workspaceApp = await sdk.workspaceApps.getMatchedWorkspaceApp(ctx.url)

    const appInfo = await sdk.workspaces.metadata.get()
    const hideDevTools = Boolean(ctx.params.appUrl)
    const sideNav = workspaceApp?.navigation.navigation === "Left"
    const hideFooter = false
    const themeVariables = getThemeVariables(appInfo.theme)

    if (!env.isJest()) {
      /*
       * Server rendering in svelte sadly does not support type checking, the .render function
       * always will just expect "any" when typing - so it is pointless for us to type the
       * BudibaseApp.svelte file as we can never detect if the types are correct. To get around this
       * I've created a type which expects what the app will expect to receive.
       */
      const appName = workspaceApp?.name || `${appInfo.name}`
      const nonce = ctx.state.nonce || ""
      const branding = settingsConfigDoc?.config || {}

      const appTitle = branding.platformTitle || appName
      const metaTitle = branding.metaTitle || `${appName} - built with SuperToolMake`
      const metaDescription = branding.metaDescription || ""
      const metaImageRaw = branding.metaImageUrl || "/builder/url_preview.png"
      // OG images require absolute URLs for social media crawlers
      const metaImage = metaImageRaw.startsWith("http")
        ? metaImageRaw
        : `${ctx.origin}${metaImageRaw}`

      let favicon = ""
      if (branding.faviconUrl) {
        favicon = await objectStore.getGlobalFileUrl(
          "settings",
          "faviconUrl",
          branding.faviconUrlEtag
        )
      }

      const props: AppProps = {
        title: appTitle,
        showSkeletonLoader: appInfo.features?.skeletonLoader ?? false,
        hideDevTools,
        sideNav,
        hideFooter,
        metaImage,
        metaDescription,
        metaTitle,
        clientCacheKey: await objectStore.getClientCacheKey(appInfo.version),
        favicon,
        nonce,
        workspaceId,
      }

      const { head, body } = await render(AppComponent, { props: { props } })
      const appHbs = loadHandlebarsFile(appHbsPath)

      const extraHead = ""

      ctx.body = await processString(appHbs, {
        head: `${head}${extraHead}`,
        body: body,
        css: `:root{${themeVariables}}`,
        appId: workspaceId,
        embedded: bbHeaderEmbed,
        nonce: ctx.state.nonce,
      })
    } else {
      // just return the app info for jest to assert on
      ctx.body = {
        ...appInfo,
        clientLibPath: await objectStore.clientLibraryUrl(workspaceId, appInfo.version),
      }
    }
  } catch (error: any) {
    let msg = "An unknown error occurred"
    if (typeof error === "string") {
      msg = error
    } else if (error?.message) {
      msg = error.message
    }
    ctx.throw(500, msg)
  }
}

export const serveBuilderPreview = async (ctx: Ctx<void, ServeBuilderPreviewResponse>) => {
  const db = context.getWorkspaceDB({ skip_setup: true })
  const appInfo = await db.get<Workspace>(DocumentType.WORKSPACE_METADATA)

  if (!env.isJest()) {
    const appId = context.getWorkspaceId()
    const templateLoc = join(__dirname, "templates")
    const previewLoc = fs.existsSync(templateLoc) ? templateLoc : __dirname
    const previewHbs = loadHandlebarsFile(join(previewLoc, "preview.hbs"))
    const nonce = ctx.state.nonce || ""
    const props: any = {
      clientLibPath: await objectStore.clientLibraryUrl(appId!, appInfo.version),
      nonce,
    }

    ctx.body = await processString(previewHbs, props)
  } else {
    // just return the app info for jest to assert on
    ctx.body = { ...appInfo, builderPreview: true }
  }
}

function serveLocalFile(ctx: Ctx, fileName: string) {
  const pkgJsonPath = require.resolve("@supertoolmake/client/package.json")
  const pkgDir = path.dirname(pkgJsonPath)
  const distFromPkg = join(pkgDir, "dist")
  const fallbackDist = join(NODE_MODULES_PATH, "@supertoolmake", "client", "dist")
  const root = distFromPkg || fallbackDist
  return send(ctx, fileName, { root })
}

export const serveClientLibrary = async (ctx: Ctx<void, ServeClientLibraryResponse>) => {
  const workspaceId = context.getWorkspaceId()

  if (!workspaceId) {
    ctx.throw(400, "No workspace ID provided - cannot fetch client library.")
  }

  const serveLocally = await shouldServeLocally()
  if (!serveLocally) {
    const { stream } = await objectStore.getReadStream(
      ObjectStoreBuckets.APPS,
      objectStore.clientLibraryPath(workspaceId!)
    )
    ctx.body = stream
    ctx.set("Content-Type", "application/javascript")
  } else {
    return serveLocalFile(ctx, "budibase-client.js")
  }
}

export const serve3rdPartyFile = async (ctx: Ctx) => {
  const { file } = ctx.params

  const assetPath = objectStore.sanitizeKey(file)
  if ((!PUBLIC_CLIENT_ASSETS.has(file) && !PUBLIC_CLIENT_CHUNK.test(file)) || assetPath !== file) {
    ctx.throw(404)
  }

  const workspaceId = context.getWorkspaceId()
  if (!workspaceId) {
    ctx.throw(400, "No workspace ID provided - cannot fetch client library.")
  }

  const serveLocally = await shouldServeLocally()
  if (!serveLocally) {
    const { stream, contentType } = await objectStore.getReadStream(
      ObjectStoreBuckets.APPS,
      objectStore.client3rdPartyLibrary(workspaceId, file)
    )

    if (contentType) {
      ctx.set("Content-Type", contentType)
    }
    ctx.body = stream
  } else {
    return serveLocalFile(ctx, file)
  }
}

export const serveServiceWorker = async (ctx: Ctx) => {
  const serviceWorkerContent = `
    self.addEventListener('install', () => {
    self.skipWaiting();
  });`

  ctx.set("Content-Type", "application/javascript")
  ctx.body = serviceWorkerContent
}

export const getSignedUploadURL = async (
  ctx: UserCtx<GetSignedUploadUrlRequest, GetSignedUploadUrlResponse>
) => {
  // Ensure datasource is valid
  let datasource
  try {
    const { datasourceId } = ctx.params
    datasource = await sdk.datasources.get(datasourceId, { enriched: true })
    if (!datasource) {
      ctx.throw(400, "The specified datasource could not be found")
    }
  } catch (_error) {
    ctx.throw(400, "The specified datasource could not be found")
  }

  if (datasource.source !== SourceName.MINIO) {
    ctx.throw(400, "The specified datasource must be an object store")
  }
  await authorizeS3Upload({ ...ctx.request.body, ctx, datasourceId: ctx.params.datasourceId })

  // Determine type of datasource and generate signed URL
  let signedUrl
  let publicUrl
  const awsRegion = (datasource?.config?.region || "eu-west-1") as string
  const { bucket, key } = ctx.request.body || {}
  if (!bucket || !key) {
    ctx.throw(400, "bucket and key values are required")
  }
  try {
    let endpoint = datasource?.config?.endpoint
    const port = datasource?.config?.port
    const useSSL = datasource?.config?.useSSL ?? true
    if (endpoint && !utils.urlHasProtocol(endpoint)) {
      endpoint = `${useSSL ? "https" : "http"}://${endpoint}`
    }
    if (endpoint && port) {
      const url = new URL(endpoint)
      url.port = String(port)
      endpoint = url.toString()
    }
    const s3 = new S3({
      region: awsRegion,
      endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: datasource?.config?.accessKey as string,
        secretAccessKey: datasource?.config?.secretKey as string,
      },
    })
    const params = { Bucket: bucket, Key: key }
    signedUrl = await getSignedUrl(s3, new PutObjectCommand(params))
    if (endpoint) {
      publicUrl = `${endpoint.replace(/\/$/, "")}/${encodeURIComponent(bucket)}/${key.split("/").map(encodeURIComponent).join("/")}`
    } else {
      throw Error("You must provide an endpoint.")
    }
  } catch (error: any) {
    ctx.throw(400, error)
  }

  ctx.body = { signedUrl, publicUrl }
}

export const uploadExternalFile = async (ctx: UserCtx) => {
  const { datasourceId } = ctx.params
  await authorizeS3Upload({ ...ctx.request.body, ctx, datasourceId })
  const file = ctx.request?.files?.file
  let { bucket, key, compress } = ctx.request?.body || {}

  if (typeof compress === "string") {
    compress = JSON.parse(compress)
  }

  if (!file) {
    throw new BadRequestError("No file provided")
  }
  if (!bucket || !key) {
    throw new BadRequestError("bucket and key values are required")
  }

  const datasource = await sdk.datasources.get(datasourceId, { enriched: true })
  if (!datasource) {
    throw new BadRequestError("The specified datasource could not be found")
  }

  if (datasource.source !== SourceName.MINIO) {
    ctx.throw(400, "The specified datasource must be an object store")
  }
  const awsRegion = (datasource?.config?.region || "eu-west-1") as string
  let endpoint = datasource?.config?.endpoint
  const port = datasource?.config?.port
  const useSSL = datasource?.config?.useSSL ?? true
  if (endpoint && !utils.urlHasProtocol(endpoint)) {
    endpoint = `${useSSL ? "https" : "http"}://${endpoint}`
  }
  if (endpoint && port) {
    const url = new URL(endpoint)
    url.port = String(port)
    endpoint = url.toString()
  }

  const s3 = new S3({
    region: awsRegion,
    endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: datasource?.config?.accessKey as string,
      secretAccessKey: datasource?.config?.secretKey as string,
    },
  })

  const filePath = (file as BBUploadedFile).filepath
  let buffer: Buffer<ArrayBuffer> = await fs.promises.readFile(filePath)
  let uploadKey = key

  if (compress && (file as BBUploadedFile).mimetype?.startsWith("image/")) {
    const quality = compress.quality
    const image = sharp(buffer)
    const metadata = await image.metadata()
    if (!compress.maxWidth) {
      buffer = Buffer.from(await image.avif({ quality }).toBuffer())
    }
    if (metadata.width && metadata.width > compress.maxWidth) {
      buffer = Buffer.from(
        await image
          .resize(compress.maxWidth, null, { withoutEnlargement: true })
          .avif({ quality })
          .toBuffer()
      )
    }
    uploadKey = key.replace(/\.[^.]+$/, ".avif")
  }

  if (uploadKey !== key) {
    await authorizeS3Upload({ ...ctx.request.body, ctx, datasourceId, key: uploadKey })
  }
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: uploadKey,
      Body: buffer,
    })
  )

  await fs.promises.unlink(filePath)

  ctx.body = { success: true }
}
