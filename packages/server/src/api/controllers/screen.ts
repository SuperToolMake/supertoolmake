import { context, roles } from "@supertoolmake/backend-core"
import { sdk as sharedSdk } from "@supertoolmake/shared-core"
import type {
  DeleteScreenResponse,
  FetchScreenResponse,
  SaveScreenRequest,
  SaveScreenResponse,
  Screen,
  ScreenUsage,
  UsageInScreensResponse,
  UserCtx,
} from "@supertoolmake/types"
import { DocumentType } from "@supertoolmake/types"
import sdk from "../../sdk"
import { assertDocumentIdType } from "../../utilities/documentId"

export async function fetch(ctx: UserCtx<void, FetchScreenResponse>) {
  const screens = await sdk.screens.fetch()

  const roleId = ctx.user?.role?._id as string
  if (!roleId) {
    ctx.throw("Unable to retrieve users role ID.")
  }
  ctx.body = await new roles.AccessController().checkScreensAccess(screens, roleId)
}

export async function save(ctx: UserCtx<SaveScreenRequest, SaveScreenResponse>) {
  const { navigationLinkLabel, ...screen } = ctx.request.body

  if (screen._id) {
    assertDocumentIdType(screen._id, DocumentType.SCREEN)
  }

  if (!(await sdk.workspaceApps.get(screen.workspaceAppId))) {
    ctx.throw(400, "Workspace app id not valid")
  }

  const isCreation = !screen._id

  const savedScreen = isCreation
    ? await sdk.screens.create(screen)
    : await sdk.screens.update(screen)

  if (screen.routing.homeScreen) {
    await sdk.screens.ensureHomepageUniqueness(screen)
  }

  if (navigationLinkLabel && isCreation) {
    await sdk.navigation.addLink({
      label: navigationLinkLabel,
      url: screen.routing.route,
      roleId: screen.routing.roleId,
      workspaceAppId: screen.workspaceAppId,
    })
  }

  ctx.message = `Screen ${screen.name} saved.`
  ctx.body = {
    ...savedScreen,
  }
}

export async function destroy(ctx: UserCtx<void, DeleteScreenResponse>) {
  const db = context.getWorkspaceDB()
  const id = ctx.params.screenId
  assertDocumentIdType(id, DocumentType.SCREEN)
  const screen = await db.get<Screen>(id)

  await db.remove(id, ctx.params.screenRev)

  await sdk.navigation.deleteLink(screen.routing.route, screen.workspaceAppId)
  ctx.body = {
    message: "Screen deleted successfully",
  }
}

export async function usage(ctx: UserCtx<void, UsageInScreensResponse>) {
  const sourceId = ctx.params.sourceId
  const sourceType = sdk.common.getSourceType(sourceId)
  const allScreens = await sdk.screens.fetch()
  const response: ScreenUsage[] = []
  for (const screen of allScreens) {
    const found = sharedSdk.screens.findInSettings(screen, sourceId)
    if (found.length !== 0) {
      response.push({
        url: screen.routing.route,
        _id: screen._id!,
        workspaceAppId: screen.workspaceAppId,
      })
    }
  }
  ctx.body = {
    sourceType,
    screens: response,
  }
}
