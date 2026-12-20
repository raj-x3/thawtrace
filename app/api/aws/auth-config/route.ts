import { NextRequest } from "next/server";

export type PublicAuthConfig = {
  enabled: boolean;
  domain: string;
  clientId: string;
  redirectUri: string;
  logoutUri: string;
  scope: string;
};

function resolveOrigin(req: NextRequest): string {
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const host =
    req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    req.headers.get("host")?.trim();
  if (proto && host) return `${proto}://${host}`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return req.nextUrl.origin;
}

/**
 * Returns non-secret public Cognito OAuth PKCE parameters configured on the server.
 * Automatically derives redirect/logout URIs from the request origin (Vercel or localhost)
 * unless explicitly overridden by env vars. Never exposes THAWTRACE_GATEWAY_URL or IAM credentials.
 */
export async function GET(req: NextRequest) {
  const origin = resolveOrigin(req);
  const domain = process.env.THAWTRACE_COGNITO_DOMAIN?.trim() || "";
  const clientId = process.env.THAWTRACE_COGNITO_CLIENT_ID?.trim() || "";
  const redirectUri =
    process.env.THAWTRACE_COGNITO_REDIRECT_URI?.trim() ||
    `${origin}/auth/callback`;
  const logoutUri =
    process.env.THAWTRACE_COGNITO_LOGOUT_URI?.trim() || `${origin}/app`;
  const scope =
    process.env.THAWTRACE_COGNITO_SCOPE?.trim() ||
    "openid email profile thawtrace/workspace";

  const enabled =
    /^https:\/\/[a-z0-9-]+\.auth\.[a-z0-9-]+\.amazoncognito\.com$/.test(
      domain,
    ) && /^[a-z0-9]{15,64}$/.test(clientId);

  return Response.json(
    {
      enabled,
      domain: enabled ? domain : "",
      clientId: enabled ? clientId : "",
      redirectUri,
      logoutUri,
      scope,
    } satisfies PublicAuthConfig,
    { headers: { "Cache-Control": "no-store" } },
  );
}
