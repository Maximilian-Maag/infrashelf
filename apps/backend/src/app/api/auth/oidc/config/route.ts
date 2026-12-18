import { type NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { oidcSettings, createAuthorizationUrl, createFlowState, fetchMetadata } from "@/lib/auth/oidc"
import { loadBackendConfig } from "@scriptoria/config"

const ConfigSchema = z.object({
  enabled: z.boolean().default(false),
  label: z.string().default("SSO"),
  issuer: z.string().url().optional(),
})

/** GET /api/auth/oidc/config: tells the UI whether SSO is enabled and its label. */
export async function GET(request: NextRequest) {
  const settings = oidcSettings(loadBackendConfig());
  if (!settings) {
    return NextResponse.json({ enabled: false, label: "SSO" })
  }
  const { issuer, clientId, label } = settings;
  return NextResponse.json({
    enabled: !!issuer,
    label: label ?? "SSO",
    issuer,
    clientId,
  })
}

/** GET /api/auth/oidc/start: initiates the OIDC flow. */
export async function GET_start(request: NextRequest) {
  const settings = oidcSettings(loadBackendConfig());
  if (!settings) {
    return NextResponse.redirect(new URL("/login?oidc=disabled", request.url))
  }
  const state = createFlowState();
  const authUrl = createAuthorizationUrl(settings, state);
  const cookie = createOidcStateCookie(state);
  const res = NextResponse.redirect(authUrl);
  res.cookies.set(cookie);
  return res;
}

/** GET /api/auth/oidc/callback: receives the provider's code and exchanges it. */
export async function GET_callback(request: NextRequest) {
  const settings = oidcSettings(loadBackendConfig());
  if (!settings) {
    return NextResponse.redirect(new URL("/login?oidc=disabled", request.url))
  }
  const url = new URL(request.url);
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";
  const verifier = verifyFlowState(state, request.cookies.get("oidc_state")?.value ?? "");
  if (!verifier) {
    return NextResponse.redirect(new URL("/login?oidc=invalid", request.url))
  }
  try {
    const token = await fetchMetadata(settings, code, verifier, url.origin + "/api/auth/oidc/callback");
    // The callback will be a redirect back to the front‑end, carrying the JWT
    // in a cookie. The front‑end will then redirect to the original
    // target.
    const cookie = createSessionCookie(token.idToken, token.refreshToken);
    const res = NextResponse.redirect(new URL("/login?oidc=success", request.url));
    res.cookies.set(cookie);
    return res;
  } catch (err) {
    return NextResponse.redirect(new URL("/login?oidc=error", request.url))
  }
}

function createOidcStateCookie(state: string) {
  return {
    name: "oidc_state",
    value: state,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/oidc",
  }
}

function createSessionCookie(idToken: string, refreshToken: string) {
  return {
    name: "session",
    value: idToken,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    // 8h default.
    maxAge: 8 * 60 * 60,
  }
}
