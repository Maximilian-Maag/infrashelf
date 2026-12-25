import { NextRequest, NextResponse } from "next/server"
import { oidcSettings, createAuthorizationUrl, createFlowState } from "@/lib/auth/oidc"
import { loadBackendConfig } from "@scriptoria/config"

/**
 * GET /api/auth/oidc/start – forward to the provider.
 */
export async function GET(request: NextRequest) {
  const settings = oidcSettings(loadBackendConfig());
  if (!settings) {
    return NextResponse.redirect(new URL("/login?oidc=disabled", request.url))
  }
  const state = createFlowState();
  const authUrl = createAuthorizationUrl(settings, state);
  const res = NextResponse.redirect(authUrl);
  res.cookies.set({
    name: "oidc_state",
    value: state,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/oidc/start",
  });
  return res;
}
