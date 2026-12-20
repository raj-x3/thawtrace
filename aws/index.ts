import type { APIGatewayProxyEventV2WithJWTAuthorizer as Event } from "aws-lambda";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  QueryCommand,
  PutCommand,
} from "@aws-sdk/lib-dynamodb";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { z } from "zod";
import {
  DB,
  analyze,
  cascade as reconstruct,
  assignment,
  shipment,
  reading,
  incident,
  profile,
  digest,
  link,
  now,
  verify,
} from "../lib/core";
const db = DynamoDBDocumentClient.from(new DynamoDBClient({})),
  store = new S3Client({}),
  sns = new SNSClient({}),
  TableName = process.env.TABLE,
  Bucket = process.env.BUCKET;
const code = z.string().regex(/^[A-Z0-9_-]{1,40}$/),
  text = z.string().trim().min(1).max(150);
function respond(statusCode: number, data: unknown) {
  return {
    statusCode,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
    body: JSON.stringify(statusCode === 200 ? { data } : { error: data }),
  };
}
const wrap =
  (run: (pk: string, e: Event, body: unknown) => Promise<unknown>) =>
  async (e: Event) => {
    const jwt = e.requestContext.authorizer?.jwt,
      sub = jwt?.claims.sub,
      scopes =
        jwt?.scopes ??
        (typeof jwt?.claims.scope === "string"
          ? jwt.claims.scope.split(/\s+/)
          : []);
    if (
      !sub ||
      !scopes.some(
        (s) => s === "thawtrace/workspace" || s === "thawtrace:workspace",
      )
    )
      return respond(403, "Workspace scope required");
    if ((e.body?.length || 0) > 300000 || e.isBase64Encoded)
      return respond(413, "Request too large");
    try {
      const data = await run(
        digest(JSON.stringify([jwt.claims.iss, sub])),
        e,
        JSON.parse(e.body || "{}"),
      );
      console.info({ route: e.routeKey, request: e.requestContext.requestId });
      return data === undefined
        ? respond(404, "Record not found")
        : respond(200, data);
    } catch (error) {
      if (error instanceof SyntaxError || error instanceof z.ZodError)
        return respond(400, "Invalid record");
      if (
        error instanceof Error &&
        error.name === "ConditionalCheckFailedException"
      )
        return respond(409, "Concurrent change or duplicate");
      console.error({
        route: e.routeKey,
        request: e.requestContext.requestId,
        errorName: error instanceof Error ? error.name : "Unknown",
      });
      return respond(500, "Operation failed");
    }
  };
async function load(pk: string) {
  const d: DB = {
    ships: [],
    assets: [],
    incidents: [],
    activity: [],
    profiles: [],
    events: [],
    snapshots: [],
    files: [],
  };
  let start: Record<string, unknown> | undefined;
  do {
    const res = await db.send(
      new QueryCommand({
        TableName,
        KeyConditionExpression: "pk = :pk",
        ExpressionAttributeValues: { ":pk": pk },
        ConsistentRead: true,
        ExclusiveStartKey: start,
      }),
    );
    for (const item of res.Items || []) {
      const { kind, value } = item;
      if (kind === "ship") d.ships.push(value);
      if (kind === "asset") d.assets.push(value);
      if (kind === "profile") d.profiles.push(value);
      if (kind === "event") d.events.push(value);
      if (kind === "incident") d.incidents.push(value);
    }
    start = res.LastEvaluatedKey;
  } while (start);
  return d;
}
async function put(
  pk: string,
  kind: string,
  id: string,
  value: unknown,
  prior?: unknown,
) {
  const sk = kind + "#" + id;
  if (Buffer.byteLength(JSON.stringify(value)) > 360000)
    throw new SyntaxError();
  await db.send(
    new PutCommand({
      TableName,
      Item: { pk, sk, kind, value },
      ConditionExpression: prior ? "#v = :prior" : "attribute_not_exists(pk)",
      ExpressionAttributeNames: prior ? { "#v": "value" } : undefined,
      ExpressionAttributeValues: prior ? { ":prior": prior } : undefined,
    }),
  );
  return value;
}
export const registry = wrap(async (pk, e, b) => {
  if (e.routeKey === "GET /health") return { ok: true };
  const d = await load(pk);
  switch (e.routeKey) {
    case "GET /workspace":
      return d;
    case "GET /shipments":
      return d.ships;
    case "GET /shipments/{id}":
      return d.ships.find((s) => s.id === e.pathParameters?.id);
    case "GET /assets":
      return d.assets;
    case "POST /assets": {
      const a = z.object({ id: code, type: text }).parse(b);
      return put(pk, "asset", a.id, a);
    }
    case "POST /profiles": {
      const x = profile.parse(b);
      return put(pk, "profile", x.id, { ...x, actor: pk, effective: now() });
    }
    case "POST /shipments": {
      const s = shipment.parse(b);
      if (
        !d.profiles.some((x) => x.id === s.product) ||
        s.assignments.some((a) => !d.assets.some((y) => y.id === a.asset))
      )
        throw new SyntaxError();
      return put(pk, "ship", s.id, {
        ...s,
        review: "Pending QA",
        assignments: s.assignments.map((a) => ({ ...a, verified: false })),
      });
    }
    case "POST /assignments": {
      const { ship, record } = z
          .object({ ship: code, record: assignment })
          .parse(b),
        s = d.ships.find((x) => x.id === ship);
      if (!s || !d.assets.some((y) => y.id === record.asset)) return;
      return put(
        pk,
        "ship",
        ship,
        {
          ...s,
          assignments: [...s.assignments, { ...record, verified: false }],
        },
        s,
      );
    }
  }
});
export const readings = wrap(async (pk, e, b) => {
  const d = await load(pk);
  if (e.requestContext.http.method === "GET")
    return d.ships.find((s) => s.id === e.pathParameters?.id)?.readings;
  const x = z
      .object({
        ship: code,
        device: code,
        rows: z.array(reading).min(1).max(2000),
      })
      .parse(b),
    s = d.ships.find((y) => y.id === x.ship && y.device === x.device);
  if (s)
    return put(
      pk,
      "ship",
      s.id,
      { ...s, readings: [...s.readings, ...x.rows] },
      s,
    );
});
export const incidents = wrap(async (pk, e, b) => {
  const d = await load(pk);
  if (e.requestContext.http.method === "GET") return d.incidents;
  const x = incident.parse(b);
  if (!d.assets.some((a) => a.id === x.asset)) throw new SyntaxError();
  await put(pk, "incident", x.id, x);
  if (process.env.TOPIC) {
    await sns
      .send(
        new PublishCommand({
          TopicArn: process.env.TOPIC,
          Subject: `THAWTRACE Incident ${x.id} (${x.severity})`,
          Message: JSON.stringify({
            event: "incident_created",
            incidentId: x.id,
            asset: x.asset,
            category: x.category,
            severity: x.severity,
            start: x.start,
            end: x.end || null,
          }),
        }),
      )
      .catch(() => console.error({ event: "notification_failed", incidentId: x.id }));
  }
  return x;
});
export const cascade = wrap(async (pk, e) => {
  const d = await load(pk),
    x = d.incidents.find((y) => y.id === e.pathParameters?.id);
  if (x)
    return d.ships.map((s) => {
      const { s: ship, ...r } = reconstruct(analyze(s, d), x);
      return { ...r, shipment: s.id };
    });
});
export const sensortrust = wrap(async (pk, e, b) => {
  const { ship } = z.object({ ship: code }).parse(b),
    d = await load(pk),
    s = d.ships.find((y) => y.id === ship);
  if (s) return analyze(s, d).findings;
});
export const custody = wrap(async (pk, e, b) => {
  const d = await load(pk);
  if (e.requestContext.http.method === "GET")
    return d.events.filter((y) => y.ship === e.pathParameters?.id);
  const v = z
    .object({
      ship: code,
      asset: code,
      from: text,
      to: text,
      time: z.iso.datetime(),
      location: text,
      reference: text,
      type: text,
    })
    .parse(b);
  if (
    !d.ships.some((y) => y.id === v.ship) ||
    !d.assets.some((y) => y.id === v.asset)
  )
    return;
  const shipEvents = d.events
    .filter((y) => y.ship === v.ship)
    .sort((a, b) => a.index - b.index);
  const prev = shipEvents.at(-1);
  if (prev && Date.parse(v.time) < Date.parse(prev.time))
    throw new SyntaxError();
  const x = link(v, prev);
  return put(pk, "event", v.ship + "#" + String(x.index).padStart(10, "0"), x);
});
export const evidence = wrap(async (pk, e, b) => {
  const input = z
      .discriminatedUnion("operation", [
        z.object({
          operation: z.literal("put"),
          size: z.number().int().positive().max(10485760),
          mime: z.enum(["text/csv", "application/json"]),
          checksum: z.string().regex(/^[A-Za-z0-9+/]{43}=$/),
        }),
        z.object({ operation: z.literal("get"), id: z.uuid() }),
      ])
      .parse(b),
    id = input.operation === "put" ? crypto.randomUUID() : input.id,
    Key = `originals/${pk}/${id}`;
  const cmd =
    input.operation === "put"
      ? new PutObjectCommand({
          Bucket,
          Key,
          ContentLength: input.size,
          ContentType: input.mime,
          ChecksumSHA256: input.checksum,
          IfNoneMatch: "*",
        })
      : new GetObjectCommand({
          Bucket,
          Key,
          ResponseContentDisposition: "attachment",
        });
  return {
    id,
    url: await getSignedUrl(store, cmd, {
      expiresIn: 120,
      ...(input.operation === "put"
        ? {
            unhoistableHeaders: new Set([
              "x-amz-checksum-sha256",
              "if-none-match",
            ]),
          }
        : {}),
    }),
  };
});
export const reports = wrap(async (pk, e, b) => {
  const { ship } = z.object({ ship: code }).parse(b),
    d = await load(pk),
    s = d.ships.find((y) => y.id === ship);
  if (!s) return;
  const events = d.events
      .filter((y) => y.ship === ship)
      .sort((a, b) => a.index - b.index),
    result = analyze(s, d),
    linkedIncidents = d.incidents
      .map((x) => {
        const { s: _s, ...calc } = reconstruct(result, x);
        return { incident: x, cascade: calc };
      })
      .filter((entry) => entry.cascade.kind < 2),
    Key = `reports/${pk}/${crypto.randomUUID()}.json`;
  await store.send(
    new PutObjectCommand({
      Bucket,
      Key,
      ContentType: "application/json",
      Body: JSON.stringify({
        generated: now(),
        result,
        events,
        verification: verify(events),
        incidents: linkedIncidents,
        limitations: "Evidence only; qualified QA review required.",
      }),
    }),
  );
  return {
    url: await getSignedUrl(store, new GetObjectCommand({ Bucket, Key }), {
      expiresIn: 120,
    }),
  };
});
