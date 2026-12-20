import { NextRequest } from "next/server";

const GATEWAY_PATTERN =
  /^https:\/\/[a-z0-9]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com(\/[\w-]+)?$/;

/**
 * Server-side AWS connection check.
 * Never exposes THAWTRACE_GATEWAY_URL or any AWS credentials to the browser.
 * Only reports `connected: true` after a live configured AWS /health endpoint returns HTTP 200.
 */
export async function GET(req: NextRequest) {
  const base = process.env.THAWTRACE_GATEWAY_URL?.trim();
  const configured = !!base && GATEWAY_PATTERN.test(base);

  if (!configured) {
    return Response.json(
      {
        configured: false,
        connected: false,
        mode: "demo",
        message:
          "AWS gateway not configured. Set server-side THAWTRACE_GATEWAY_URL to enable AWS mode.",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const authorization = req.headers.get("authorization");
  if (!authorization?.match(/^Bearer [\w.\-]+$/)) {
    return Response.json(
      {
        configured: true,
        connected: false,
        mode: "demo",
        message:
          "AWS gateway configured on server. Provide a valid Bearer access token to verify connectivity.",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const res = await fetch(`${base}/health`, {
      method: "GET",
      headers: { authorization },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    if (res.ok) {
      return Response.json(
        {
          configured: true,
          connected: true,
          mode: "aws",
          message: "Connected to configured AWS API Gateway endpoint.",
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    return Response.json(
      {
        configured: true,
        connected: false,
        mode: "demo",
        message: `AWS gateway responded with HTTP ${res.status}. Remaining in Demo Mode.`,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json(
      {
        configured: true,
        connected: false,
        mode: "demo",
        message:
          "Unable to reach configured AWS gateway endpoint. Remaining in Demo Mode.",
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }
}
