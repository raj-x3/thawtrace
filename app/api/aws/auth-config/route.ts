export type PublicAuthConfig = {
  enabled: boolean;
  domain: string;
  clientId: string;
  redirectUri: string;
  logoutUri: string;
  scope: string;
};

/**
 * Returns non-secret public Cognito OAuth PKCE parameters configured on the server.
 * Never returns THAWTRACE_GATEWAY_URL or any AWS credentials.
 */
export async function GET() {
  const domain = process.env.THAWTRACE_COGNITO_DOMAIN?.trim() || "";
  const clientId = process.env.THAWTRACE_COGNITO_CLIENT_ID?.trim() || "";
  const redirectUri =
    process.env.THAWTRACE_COGNITO_REDIRECT_URI?.trim() ||
    "http://localhost:3100/auth/callback";
  const logoutUri =
    process.env.THAWTRACE_COGNITO_LOGOUT_URI?.trim() ||
    "http://localhost:3100/app";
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
