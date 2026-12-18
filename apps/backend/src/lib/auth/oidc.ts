import { createHash, generateKeyPairSync, sign, type JsonWebKey } from "node:crypto"
import { loadBackendConfig } from "@scriptoria/config"
import { type NextRequest, NextResponse } from "next/server"
import { z } from "zod"

export const oidcSettingsSchema = z.object({
  issuer: z.string().url(),
  clientId: z.string(),
  clientSecret: z.string(),
  redirectUri: z.string().url(),
  scopes: z.string().optional(),
  label: z.string().optional(),
})

export type OIDCSettings = z.infer<typeof oidcSettingsSchema>

/** Read environment variables for an optional OIDC provider. */
export function oidcSettings(cfg: ReturnType<typeof loadBackendConfig>): OIDCSettings | null {
  const issuer = cfg.OIDC_ISSUER;
  if (!issuer) return null;
  const clientId = cfg.OIDC_CLIENT_ID ?? "";
  const clientSecret = cfg.OIDC_CLIENT_SECRET ?? "";
  const redirectUri = cfg.OIDC_REDIRECT_URI ?? "";
  const scopes = cfg.OIDC_SCOPES ?? "openid profile email";
  const label = cfg.OIDC_LABEL ?? "SSO";
  return oidcSettingsSchema.parse({
    issuer,
    clientId,
    clientSecret,
    redirectUri,
    scopes,
    label,
  })
}

/** Create a state string for PKCE and return the verifier. */
export function createFlowState(): string {
  const verifier = randomBytes(32).toString("hex");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return `${verifier}|${challenge}`;
}

/** Extract the verifier and challenge from the state string. */
export function parseFlowState(state: string): { verifier: string; challenge: string } | null {
  const parts = state.split("|");
  if (parts.length !== 2) return null;
  return { verifier: parts[0], challenge: parts[1] };
}

/** Verify that the state returned matches the cookie value and has a valid format. */
export function verifyFlowState(state: string, cookie: string): string | null {
  const parsed = parseFlowState(state);
  if (!parsed) return null;
  if (cookie !== state) return null;
  return parsed.verifier;
}

/** Build the provider's authorization URL with PKCE. */
export function createAuthorizationUrl(settings: OIDCSettings, state: string): URL {
  const url = new URL("/authorize", settings.issuer);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", settings.clientId);
  url.searchParams.set("redirect_uri", settings.redirectUri);
  url.searchParams.set("scope", settings.scopes);
  url.searchParams.set("state", state);
  const challenge = parseFlowState(state)?.challenge ?? "";
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url;
}

/** Fetch the token endpoint, verify the id_token, and return the raw token set. */
export async function fetchMetadata(
  settings: OIDCSettings,
  code: string,
  verifier: string,
  redirectUri: string,
): Promise<{
  idToken: string;
  accessToken: string;
  refreshToken: string;
}> {
  // Discovery first.
  const metaUrl = new URL(".well-known/openid-configuration", settings.issuer);
  const metaResp = await fetch(metaUrl.toString());
  if (!metaResp.ok) throw new Error("OpenID configuration not found");
  const meta = (await metaResp.json()) as any;
  const tokenEndpoint = meta.token_endpoint;
  const jwksUri = meta.jwks_uri;

  // Token exchange.
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: settings.clientId,
    client_secret: settings.clientSecret,
    code_verifier: verifier,
  });
  const tokenResp = await fetch(tokenEndpoint, { method: "POST", body });
  if (!tokenResp.ok) throw new Error("Token endpoint failed");
  const tokenSet = (await tokenResp.json()) as any;

  // Validate id_token.
  const idToken = tokenSet.id_token;
  if (!idToken) throw new Error("No id_token in token response");
  const [headerB64, payloadB64, sigB64] = idToken.split(".");
  const header = JSON.parse(Buffer.from(headerB64, "base64url").toString());
  const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString());
  const sig = Buffer.from(sigB64, "base64url");

  // Verify signature.
  const jwksResp = await fetch(jwksUri);
  const jwks = (await jwksResp.json()) as any;
  const key = jwks.keys.find((k: JsonWebKey) => k.kid === header.kid);
  if (!key) throw new Error("Signing key not found");
  const keyObj = createPublicKey({ key, format: "jwk" });
  const verified = verify("RSA-SHA256", Buffer.from(payloadB64 + "." + sigB64, "base64url"), keyObj, sig);
  if (!verified) throw new Error("id_token signature verification failed");

  // Validate issuer, audience, exp, nbf, nonce.
  if (payload.iss !== settings.issuer) throw new Error("Issuer mismatch");
  if (!Array.isArray(payload.aud) || !payload.aud.includes(settings.clientId)) throw new Error("Audience mismatch");
  const now = Math.floor(Date.now() / 1000);
  if (payload.exp <= now) throw new Error("Token expired");
  if (payload.nbf > now) throw new Error("Token not yet valid");
  // nonce would be verified here if stored.

  return {
    idToken,
    accessToken: tokenSet.access_token ?? "",
    refreshToken: tokenSet.refresh_token ?? "",
  };
}

/** Create a cookie for the session containing the id_token. */
export function createSessionCookie(idToken: string, refreshToken: string) {
  return {
    name: "session",
    value: idToken,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    // 8h default.
    maxAge: 8 * 60 * 60,
  };
}
