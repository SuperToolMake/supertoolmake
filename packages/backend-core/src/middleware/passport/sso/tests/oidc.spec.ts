import { type OIDCInnerConfig, type SSOAuthDetails, SSOProviderType } from "@supertoolmake/types"
import mockStrategy from "@techpass/passport-openidconnect"
import jwt from "jsonwebtoken"
import nock from "nock"
import { generator, structures } from "../../../../../tests"
import * as oidc from "../oidc"
import * as _sso from "../sso"

jest.mock("@techpass/passport-openidconnect")

jest.mock("../sso")
const sso = jest.mocked(_sso)

const mockSaveUser = jest.fn()
const mockDone = jest.fn()

describe("oidc", () => {
  const callbackUrl = generator.url()
  const oidcConfig: OIDCInnerConfig = structures.sso.oidcConfig()
  const wellKnownConfig = structures.sso.oidcWellKnownConfig()

  beforeEach(() => {
    nock.cleanAll()
    nock(oidcConfig.configUrl).get("/").reply(200, wellKnownConfig)
  })

  describe("strategyFactory", () => {
    it("registers a nine-argument verifier to receive both profiles and all tokens", async () => {
      const strategyConfiguration = await oidc.fetchStrategyConfig(oidcConfig, callbackUrl)
      await oidc.strategyFactory(strategyConfiguration, mockSaveUser)

      const expectedOptions = {
        issuer: wellKnownConfig.issuer,
        authorizationURL: wellKnownConfig.authorization_endpoint,
        tokenURL: wellKnownConfig.token_endpoint,
        userInfoURL: wellKnownConfig.userinfo_endpoint,
        clientID: oidcConfig.clientID,
        clientSecret: oidcConfig.clientSecret,
        callbackURL: callbackUrl,
      }
      expect(mockStrategy).toHaveBeenCalledWith(expectedOptions, expect.any(Function))
      expect(jest.mocked(mockStrategy).mock.calls[0][1]).toHaveLength(9)
    })
  })

  describe("authenticate", () => {
    const details: SSOAuthDetails = structures.sso.authDetails()
    details.providerType = SSOProviderType.OIDC
    const profile = details.profile!
    let authenticateFn: ReturnType<typeof oidc.buildVerifyFn>
    let uiProfile: typeof profile
    let idProfile: mockStrategy.Profile
    let idTokenVerified: boolean | undefined

    beforeEach(() => {
      jest.clearAllMocks()
      authenticateFn = oidc.buildVerifyFn(mockSaveUser)
      uiProfile = { ...profile, _json: { ...profile._json } }
      idProfile = {
        id: profile.id,
        name: profile.name,
        emails: [{ value: details.email! }],
        username: details.email,
      }
      idTokenVerified = true
    })

    async function authenticate({ skipUserInfo = false } = {}) {
      const idToken = jwt.sign(
        {
          sub: idProfile.id,
          email: idProfile.emails?.[0]?.value,
          email_verified: idTokenVerified,
          preferred_username: idProfile.username,
        },
        "test-secret"
      )
      await authenticateFn(
        details.provider,
        skipUserInfo ? undefined : uiProfile,
        idProfile,
        {},
        idToken,
        details.oauth2.accessToken,
        details.oauth2.refreshToken,
        {},
        mockDone
      )
    }

    it("passes the access and refresh tokens to SSO in their correct positions", async () => {
      await authenticate()

      expect(sso.authenticate).toHaveBeenCalledWith(details, false, mockDone, mockSaveUser, false)
    })

    it("uses a verified ID token email when UserInfo is absent", async () => {
      await authenticate({ skipUserInfo: true })

      expect(sso.authenticate).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: profile.id,
          email: details.email,
          emailVerified: true,
        }),
        false,
        mockDone,
        mockSaveUser,
        false
      )
    })

    it("rejects UserInfo for a different subject", async () => {
      uiProfile.id = "different-subject"

      await authenticate()

      expect(mockDone).toHaveBeenCalledWith(
        new Error("OIDC UserInfo subject does not match the ID token")
      )
      expect(sso.authenticate).not.toHaveBeenCalled()
    })

    it("does not transfer ID token verification to a different UserInfo email", async () => {
      uiProfile._json.email = "userinfo@example.com"
      uiProfile._json.email_verified = false

      await authenticate()

      expect(sso.authenticate).toHaveBeenCalledWith(
        expect.objectContaining({
          email: "userinfo@example.com",
          emailVerified: false,
        }),
        false,
        mockDone,
        mockSaveUser,
        false
      )
    })

    it("marks email as unverified when no email_verified claim is present", async () => {
      delete uiProfile._json.email_verified
      idTokenVerified = undefined

      await authenticate()

      expect(sso.authenticate).toHaveBeenCalledWith(
        expect.objectContaining({ emailVerified: false }),
        false,
        mockDone,
        mockSaveUser,
        false
      )
    })

    it("uses id token email_verified when userinfo has no email", async () => {
      delete uiProfile._json.email
      idTokenVerified = false

      await authenticate()

      expect(sso.authenticate).toHaveBeenCalledWith(
        expect.objectContaining({ emailVerified: false }),
        false,
        mockDone,
        mockSaveUser,
        false
      )
    })

    it("passes the allowUnverifiedEmailLinking flag through to sso", async () => {
      authenticateFn = oidc.buildVerifyFn(mockSaveUser, true)

      await authenticate()

      expect(sso.authenticate).toHaveBeenCalledWith(details, false, mockDone, mockSaveUser, true)
    })

    it("uses id token username to get email", async () => {
      delete uiProfile._json.email
      delete idProfile.emails

      await authenticate()

      const expectedDetails = {
        ...details,
        // a preferred_username used as the email is never considered verified
        emailVerified: false,
        profile: {
          ...details.profile,
          _json: {
            ...details.profile?._json,
            email: undefined,
          },
        },
      }

      expect(sso.authenticate).toHaveBeenCalledWith(
        expectedDetails,
        false,
        mockDone,
        mockSaveUser,
        false
      )
    })

    it("normalizes uppercase emails before authenticating", async () => {
      const upperEmail = "MIKE.SEALEY@EXAMPLE.COM"
      uiProfile._json = { email: upperEmail }
      idProfile.emails = [{ value: upperEmail }]
      idProfile.username = upperEmail

      await authenticate()

      expect(sso.authenticate).toHaveBeenCalledWith(
        expect.objectContaining({ email: upperEmail.toLowerCase() }),
        false,
        mockDone,
        mockSaveUser,
        false
      )
    })

    it("populates first and last name from profile data", async () => {
      const givenName = "Ada"
      const familyName = "Lovelace"
      uiProfile.name = {
        givenName,
        familyName,
      }

      await authenticate()

      const expectedDetails = {
        ...details,
        profile: {
          ...details.profile,
          name: {
            givenName,
            familyName,
          },
        },
      }

      expect(sso.authenticate).toHaveBeenCalledWith(
        expectedDetails,
        false,
        mockDone,
        mockSaveUser,
        false
      )
    })

    it("uses the ID token verification flag when UserInfo has no email", async () => {
      delete uiProfile._json.email
      uiProfile._json.email_verified = false

      await authenticate()

      expect(sso.authenticate).toHaveBeenCalledWith(
        expect.objectContaining({ email: details.email, emailVerified: true }),
        false,
        mockDone,
        mockSaveUser,
        false
      )
    })

    it("reports an invalid preferred username to Passport when no email is available", async () => {
      delete uiProfile._json.email
      delete idProfile.emails
      idProfile.username = "invalidUsername"

      await authenticate()

      expect(mockDone).toHaveBeenCalledWith(
        new Error("Could not determine user email from profile")
      )
    })
  })
})
