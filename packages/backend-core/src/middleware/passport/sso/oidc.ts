import {
  ConfigType,
  type JwtClaims,
  type OIDCInnerConfig,
  type OIDCStrategyConfiguration,
  type SaveSSOUserFunction,
  type SSOAuthDetails,
  type SSOProfile,
  type SSOProfileJson,
  SSOProviderType,
} from "@supertoolmake/types"
import OIDCStrategy from "@techpass/passport-openidconnect"
import jwt from "jsonwebtoken"
import fetch from "node-fetch"
import { validEmail } from "../../../utils"
import { ssoCallbackUrl } from "../utils"
import * as sso from "./sso"

interface OIDCUserInfoProfile extends OIDCStrategy.MergedProfile {
  _json?: SSOProfileJson
  provider?: string
}

export function buildVerifyFn(
  saveUserFn: SaveSSOUserFunction,
  allowUnverifiedEmailLinking = false
) {
  // Passport selects the callback arguments by the verifier's declared arity.
  return async (
    issuer: string,
    uiProfile: OIDCUserInfoProfile | undefined,
    idProfile: OIDCStrategy.Profile,
    _context: OIDCStrategy.AuthContext,
    idToken: string,
    accessToken: string,
    refreshToken: string | undefined,
    _params: unknown,
    done: OIDCStrategy.VerifyCallback
  ): Promise<void> => {
    if (uiProfile && uiProfile.id !== idProfile.id) {
      return done(new Error("OIDC UserInfo subject does not match the ID token"))
    }

    const jwtClaims = buildJwtClaims({ idProfile, idToken })
    const profile = normalizeProfile({ uiProfile, idProfile, jwtClaims })
    const email = getEmail({ profile, jwtClaims })
    if (!email) {
      return done(new Error("Could not determine user email from profile"))
    }

    const details: SSOAuthDetails = {
      provider: issuer,
      providerType: SSOProviderType.OIDC,
      userId: profile.id,
      profile,
      email,
      emailVerified: !!profile._json.email && profile._json.email_verified === true,
      oauth2: { accessToken, refreshToken },
    }

    return sso.authenticate(details, false, done, saveUserFn, allowUnverifiedEmailLinking)
  }
}

function normalizeProfile({
  uiProfile,
  idProfile,
  jwtClaims,
}: {
  uiProfile: OIDCUserInfoProfile | undefined
  idProfile: OIDCStrategy.Profile
  jwtClaims: JwtClaims
}): SSOProfile {
  const profileJson = { ...uiProfile?._json }

  if (!profileJson.email && jwtClaims.email) {
    profileJson.email = jwtClaims.email
    profileJson.email_verified = jwtClaims.email_verified
  }

  const displayName = uiProfile?.displayName || idProfile.displayName

  return {
    id: idProfile.id,
    name:
      uiProfile?.name ||
      idProfile.name ||
      (displayName ? { givenName: displayName, familyName: "" } : undefined),
    _json: profileJson,
    provider: uiProfile?.provider,
  }
}

function buildJwtClaims({
  idProfile,
  idToken,
}: {
  idProfile: OIDCStrategy.Profile
  idToken: string
}): JwtClaims {
  const email = idProfile.emails?.[0]?.value
  // Passport omits email_verified from the profile it builds from this ID token.
  const claims = jwt.decode(idToken, { json: true })
  return {
    email,
    email_verified: claims?.email === email && claims?.email_verified === true,
    preferred_username: idProfile.username,
  }
}

function getEmail({ profile, jwtClaims }: { profile: SSOProfile; jwtClaims: JwtClaims }) {
  if (profile._json.email) {
    return profile._json.email.toLowerCase()
  }

  const username = jwtClaims.preferred_username
  if (username && validEmail(username)) {
    return username.toLowerCase()
  }
}

/**
 * Create an instance of the oidc passport strategy. This wrapper fetches the configuration
 * from couchDB rather than environment variables, using this factory is necessary for dynamically configuring passport.
 * @returns Dynamically configured Passport OIDC Strategy
 */
export async function strategyFactory(
  config: OIDCStrategyConfiguration,
  saveUserFn: SaveSSOUserFunction
) {
  try {
    const verify = buildVerifyFn(saveUserFn, config.allowUnverifiedEmailLinking)
    const strategy = new OIDCStrategy(config, verify)
    strategy.name = "oidc"
    return strategy
  } catch (err: any) {
    throw new Error(`Error constructing OIDC authentication strategy - ${err}`)
  }
}

export async function fetchStrategyConfig(
  oidcConfig: OIDCInnerConfig,
  callbackUrl?: string
): Promise<OIDCStrategyConfiguration> {
  try {
    const { clientID, clientSecret, configUrl, pkce, allowUnverifiedEmailLinking } = oidcConfig

    if (!(clientID && clientSecret && callbackUrl && configUrl)) {
      // check for remote config and all required elements
      throw new Error(
        "Configuration invalid. Must contain clientID, clientSecret, callbackUrl and configUrl"
      )
    }

    const response = await fetch(configUrl)

    if (!response.ok) {
      throw new Error(
        `Unexpected response when fetching openid-configuration: ${response.statusText}`
      )
    }

    const body = await response.json()

    return {
      issuer: body.issuer,
      authorizationURL: body.authorization_endpoint,
      tokenURL: body.token_endpoint,
      userInfoURL: body.userinfo_endpoint,
      clientID: clientID,
      clientSecret: clientSecret,
      callbackURL: callbackUrl,
      pkce: pkce,
      allowUnverifiedEmailLinking: allowUnverifiedEmailLinking,
    }
  } catch (err) {
    throw new Error(`Error constructing OIDC authentication configuration - ${err}`)
  }
}

export async function getCallbackUrl() {
  return ssoCallbackUrl(ConfigType.OIDC)
}
