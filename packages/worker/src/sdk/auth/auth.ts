import {
  auth as authCore,
  cache,
  env as coreEnv,
  utils as coreUtils,
  HTTPError,
  sessions,
  tenancy,
} from "@supertoolmake/backend-core"
import {
  EmailTemplatePurpose,
  type PlatformLogoutOpts,
  type User,
  UserStatus,
} from "@supertoolmake/types"
import jwt from "jsonwebtoken"
import * as emails from "../../utilities/email"
import * as userSdk from "../users"

// LOGIN / LOGOUT

export async function loginUser(user: User) {
  if (user.status === UserStatus.INACTIVE) {
    throw new HTTPError("Invalid credentials", 403)
  }

  const sessionId = coreUtils.newid()
  const tenantId = tenancy.getTenantId()
  const sessionResult = await sessions.createASession(user._id!, {
    sessionId,
    tenantId,
    email: user.email,
  })

  const token = jwt.sign(
    {
      userId: user._id,
      sessionId,
      tenantId,
      email: user.email,
    },
    coreEnv.JWT_SECRET!
  )

  return {
    token,
    invalidatedSessionCount: sessionResult.invalidatedSessionCount,
  }
}

export async function logout(opts: PlatformLogoutOpts) {
  return authCore.platformLogout(opts)
}

// PASSWORD MANAGEMENT

/**
 * Reset the user password, used as part of a forgotten password flow.
 */
export const reset = async (email: string) => {
  const configured = await emails.isEmailConfigured()
  if (!configured) {
    throw new HTTPError("Please contact your platform administrator, SMTP is not configured.", 400)
  }

  const user = await userSdk.core.getGlobalUserByEmail(email)
  // exit if user doesn't exist
  if (!user) {
    return
  }

  // exit if user has sso
  if (await userSdk.db.isPreventPasswordActions(user)) {
    return
  }

  // send password reset
  await emails.sendEmail(email, EmailTemplatePurpose.PASSWORD_RECOVERY, {
    user,
    subject: "{{ company }} platform password reset",
  })
}

/**
 * Perform the user password update if the provided reset code is valid.
 */
export const resetUpdate = async (resetCode: string, password: string) => {
  const { userId } = await cache.passwordReset.getCode(resetCode)

  let user = await userSdk.db.getUser(userId)
  user.password = password
  user = await userSdk.db.save(user)

  await cache.passwordReset.invalidateCode(resetCode)
  await sessions.invalidateSessions(userId)

  // remove password from the user before sending events
  delete user.password
}
