import type {
  Chain,
  DB,
  EventData,
  Incident,
  Profile,
  Reading,
  Ship,
} from "./core";

export type AwsStatus = {
  configured: boolean;
  connected: boolean;
  mode: "aws" | "demo";
  message: string;
};

type ApiResponse<T> = { data: T } | { error: string };

/**
 * Browser-safe AWS API adapter.
 * Routes all requests exclusively through the Next.js server-side proxy (/api/aws/*).
 * Never embeds AWS credentials, IAM keys, or API Gateway URLs in the client bundle.
 */
export async function checkAwsStatus(token?: string): Promise<AwsStatus> {
  try {
    const headers: Record<string, string> = {};
    if (token?.trim()) headers.authorization = `Bearer ${token.trim()}`;
    const res = await fetch("/api/aws/status", {
      method: "GET",
      headers,
      cache: "no-store",
    });
    if (!res.ok) {
      return {
        configured: false,
        connected: false,
        mode: "demo",
        message: `Status check failed (HTTP ${res.status}). Staying in Demo Mode.`,
      };
    }
    return (await res.json()) as AwsStatus;
  } catch {
    return {
      configured: false,
      connected: false,
      mode: "demo",
      message: "Unable to reach server AWS status endpoint. Staying in Demo Mode.",
    };
  }
}

async function awsRequest<T>(
  path: string,
  token: string,
  method: "GET" | "POST" = "GET",
  body?: unknown,
): Promise<T> {
  const res = await fetch(`/api/aws/${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token.trim()}`,
      ...(method === "POST" ? { "content-type": "application/json" } : {}),
    },
    body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
    cache: "no-store",
  });
  const payload = (await res.json()) as ApiResponse<T>;
  if (!res.ok || "error" in payload) {
    throw new Error("error" in payload ? payload.error : `HTTP ${res.status}`);
  }
  return payload.data;
}

export function createAwsClient(token: string) {
  return {
    health: () => awsRequest<{ ok: true }>("health", token),
    workspace: () => awsRequest<DB>("workspace", token),
    listShipments: () => awsRequest<Ship[]>("shipments", token),
    getShipment: (id: string) => awsRequest<Ship>(`shipments/${id}`, token),
    createShipment: (record: Ship) =>
      awsRequest<Ship>("shipments", token, "POST", record),
    listAssets: () =>
      awsRequest<{ id: string; type: string }[]>("assets", token),
    createAsset: (asset: { id: string; type: string }) =>
      awsRequest<{ id: string; type: string }>("assets", token, "POST", asset),
    saveProfile: (record: Profile) =>
      awsRequest<Profile>("profiles", token, "POST", record),
    addAssignment: (ship: string, record: Ship["assignments"][number]) =>
      awsRequest<Ship>("assignments", token, "POST", { ship, record }),
    getReadings: (shipId: string) =>
      awsRequest<Reading[]>(`shipments/${shipId}/readings`, token),
    importReadings: (ship: string, device: string, rows: Reading[]) =>
      awsRequest<Ship>("readings/import", token, "POST", {
        ship,
        device,
        rows,
      }),
    runSensorTrust: (ship: string) =>
      awsRequest<unknown[]>("sensortrust", token, "POST", { ship }),
    listIncidents: () => awsRequest<Incident[]>("incidents", token),
    createIncident: (record: Incident) =>
      awsRequest<Incident>("incidents", token, "POST", record),
    runCascade: (incidentId: string) =>
      awsRequest<unknown[]>(`incidents/${incidentId}/cascade`, token),
    getCustody: (shipId: string) =>
      awsRequest<Chain[]>(`shipments/${shipId}/custody`, token),
    recordCustodyEvent: (event: EventData) =>
      awsRequest<Chain>("custody-events", token, "POST", event),
    presignUpload: (
      size: number,
      mime: "text/csv" | "application/json",
      checksum: string,
    ) =>
      awsRequest<{ id: string; url: string }>(
        "evidence/presign",
        token,
        "POST",
        { operation: "put", size, mime, checksum },
      ),
    presignDownload: (id: string) =>
      awsRequest<{ id: string; url: string }>(
        "evidence/presign",
        token,
        "POST",
        { operation: "get", id },
      ),
    generateReport: (ship: string) =>
      awsRequest<{ url: string }>("reports", token, "POST", { ship }),
  };
}
