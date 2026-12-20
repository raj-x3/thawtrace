import { NextRequest } from "next/server";
const endpoints = {
  GET: /^(health|workspace|shipments(\/[A-Z0-9_-]+(\/(readings|custody))?)?|assets|incidents(\/[A-Z0-9_-]+\/cascade)?)$/,
  POST: /^(shipments|assets|assignments|incidents|readings\/import|custody-events|evidence\/presign|reports|sensortrust|profiles)$/,
};
async function proxy(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> },
) {
  const path = (await ctx.params).path.join("/"),
    method = req.method as keyof typeof endpoints,
    base = process.env.THAWTRACE_GATEWAY_URL,
    authorization = req.headers.get("authorization");
  const fail = (status: number, error: string) =>
    Response.json({ error }, { status });
  if (!endpoints[method].test(path)) return fail(404, "Unknown operation");
  if (!authorization?.match(/^Bearer [\w.\-]+$/))
    return fail(401, "Sign in required");
  if (
    !base ||
    !/^https:\/\/[a-z0-9]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com(\/[\w-]+)?$/.test(
      base,
    )
  )
    return fail(503, "Gateway unavailable");
  try {
    let body;
    if (method === "POST") {
      if (Number(req.headers.get("content-length") || Infinity) > 300000)
        return fail(413, "Use private upload for large files");
      body = JSON.stringify(await req.json());
    }
    const res = await fetch(`${base}/${path}`, {
      method,
      headers: { authorization, "Content-Type": "application/json" },
      body,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    const raw = await res.text();
    let payload: unknown;
    try {
      payload = raw ? JSON.parse(raw) : {};
    } catch {
      return fail(502, "Gateway returned non-JSON response");
    }
    return Response.json(payload, {
      status: res.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return fail(502, "Gateway request failed");
  }
}
export { proxy as GET, proxy as POST };
