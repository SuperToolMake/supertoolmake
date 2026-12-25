import { auth, permissions } from "@supertoolmake/backend-core"
import { z } from "zod"
import { authorizedMiddleware as authorized } from "../../middleware/authorized"
import * as controller from "../controllers/workspaceApis"
import { builderRoutes } from "./endpointGroups"

const { PermissionType, PermissionLevel } = permissions

builderRoutes
  .get(
    "/api/workspace/apis",
    authorized(PermissionType.QUERY, PermissionLevel.READ),
    controller.fetch
  )
  .put(
    "/api/workspace/apis",
    authorized(PermissionType.QUERY, PermissionLevel.WRITE),
    controller.update
  )
  .put(
    "/api/workspace/apis/variables",
    authorized(PermissionType.QUERY, PermissionLevel.WRITE),
    auth.zodValidator.body(
      z.strictObject({
        queryId: z.string(),
        variables: z.record(z.string(), z.string()),
        originalVariables: z.record(z.string(), z.string()),
      })
    ),
    controller.updateQueryVariables
  )
