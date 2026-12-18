import { NextRequest, NextResponse } from "next/server"
import { oidcSettings, verifyFlowState, fetchMetadata, createSessionCookie } from "@/lib/auth/oidc"
import { loadBackendConfig } from "@scriptoria/config"

/**
 * GET /api/auth/oidc/callback – provider redirects here.
 */
export async function GET(request: NextRequest) {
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
    const cookie = createSessionCookie(token.idToken, token.refreshToken);
    const res = NextResponse.redirect(new URL("/login?oidc=success", request.url));
    res.cookies.set(cookie);
    return res;
  } catch {
    return NextResponse.redirect(new URL("/login?oidc=error", request.url))
  }
}
