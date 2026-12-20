import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { z } from "zod";
export const now = () => new Date().toISOString(),
  dt = (s: string) =>
    s ? s.slice(0, 16).replace("T", " ") + " UTC" : "Unknown";
export const digest = (v: string | Uint8Array) =>
  bytesToHex(sha256(typeof v === "string" ? new TextEncoder().encode(v) : v));
const code = z.string().regex(/^[A-Z0-9][A-Z0-9_-]{0,39}$/),
  text = z.string().trim().min(1).max(150),
  date = z.iso.datetime(),
  range = (x: { start: string; end: string }) =>
    !x.end || Date.parse(x.end) > Date.parse(x.start);
export const assignment = z
  .object({
    asset: code,
    start: date,
    end: z.union([date, z.literal("")]),
    verified: z.boolean(),
    source: text,
  })
  .refine(range);
export const incident = z
  .object({
    id: code,
    asset: code,
    category: text,
    start: date,
    end: z.union([date, z.literal("")]),
    severity: text,
    source: text,
    notes: z.string().max(1500),
  })
  .refine(range);
export const profile = z
  .object({
    id: code,
    name: text,
    category: text,
    min: z.number().gte(-273).lte(500),
    max: z.number().lte(500),
    interval: z.number().positive().max(1440),
    jump: z.number().positive(),
    clock: z.number().positive(),
    version: z.number().int().positive(),
    source: text,
    notes: z.string(),
    effective: date,
    actor: text,
    limit: z.number().nonnegative().nullable(),
  })
  .refine((x) => x.max > x.min);
export const reading = z.object({
  time: date,
  temp: z.number().gte(-273.15).lte(1000),
  seq: z.string().optional(),
  received: date.optional(),
  source: text,
});
export const shipment = z
  .object({
    id: code,
    product: code,
    batch: text,
    quantity: z.number().positive(),
    unit: text,
    origin: text,
    destination: text,
    start: date,
    end: date,
    device: code,
    notes: z.string().max(1500),
    calibration: z.string(),
    assignments: z.array(assignment),
    readings: z.array(reading),
    review: text,
  })
  .refine(range);
export type Ship = z.infer<typeof shipment>;
export type Incident = z.infer<typeof incident>;
export type Reading = z.infer<typeof reading>;
export type Profile = z.infer<typeof profile>;
export type EventData = {
  ship: string;
  from: string;
  to: string;
  asset: string;
  time: string;
  location: string;
  reference: string;
  type: string;
};
export type Chain = EventData & {
  hash: string;
  previous: string;
  index: number;
};
export function link(e: EventData, prev?: Chain): Chain {
  const previous = prev?.hash || "ROOT",
    index = (prev?.index ?? 0) + 1;
  return {
    ...e,
    index,
    previous,
    hash: digest(
      JSON.stringify([
        index,
        previous,
        e.ship,
        e.from,
        e.to,
        e.asset,
        e.time,
        e.location,
        e.reference,
        e.type,
      ]),
    ),
  };
}
export function verify(events: Chain[]) {
  if (!events.length) return "Incomplete history";
  for (const [j, e] of events.entries()) {
    const v = link(e, events[j - 1]);
    if (e.index !== j + 1) return "Incomplete history";
    if (e.previous !== v.previous) return "Missing predecessor";
    if (e.hash !== v.hash) return "Chain verification failed";
  }
  return "Chain verification passed";
}
export type DB = {
  ships: Ship[];
  profiles: Profile[];
  assets: { id: string; type: string }[];
  incidents: Incident[];
  events: Chain[];
  files: {
    id: string;
    name: string;
    hash: string;
    ship: string;
    device: string;
    file: File;
    actor: string;
    time: string;
    summary: string;
  }[];
  activity: {
    text: string;
    n: number;
    i: string;
    time: string;
    actor: string;
  }[];
  snapshots: number[][];
};
export const statuses = [
  "Within recorded profile",
  "Potential excursion",
  "Evidence incomplete",
  "Review required",
];
export function analyze(s: Ship, d: DB) {
  const profile = d.profiles.find((p) => p.id === s.product)!,
    { min, max, interval, jump, clock } = profile;
  const findings: {
      id: string;
      rule: string;
      detail: string;
      time: string;
      severity: string;
      action: string;
      blocks: boolean;
    }[] = [],
    seen = new Set<string>(),
    seq = new Set<string>(),
    data: Reading[] = [];
  const flag = (
    rule: string,
    detail: string,
    time: string,
    action = "Compare with original logger export",
    severity = "Warning",
  ) =>
    findings.push({
      id: s.id + "-F" + (findings.length + 1),
      rule,
      detail,
      time,
      action,
      severity,
      blocks: severity !== "Informational",
    });
  let previous = "";
  for (const r of s.readings) {
    if (r.time < previous) flag("Out of order", `Follows ${previous}`, r.time);
    previous = r.time;
    if (r.seq && seq.has(r.seq)) flag("Duplicate sequence", r.seq, r.time);
    if (r.seq) seq.add(r.seq);
    if (seen.has(r.time)) {
      flag(
        "Duplicate timestamp",
        `${r.temp}°C · first retained for plot`,
        r.time,
      );
      continue;
    }
    seen.add(r.time);
    data.push(r);
  }
  data.sort((a, b) => a.time.localeCompare(b.time));
  let run = 1,
    missing = 0;
  const gap = (a: string, b: string) => {
    const minutes = (Date.parse(b) - Date.parse(a)) / 60000;
    if (minutes > interval * 1.5) {
      const count = Math.max(1, Math.round(minutes / interval) - 1);
      missing += count;
      flag(
        "Missing interval",
        `${dt(a)} to ${dt(b)} · ${minutes} min · ~${count} absent`,
        a,
        "Recover logger history",
        "Critical",
      );
    }
  };
  if (!data.length)
    flag(
      "Missing interval",
      "No readings",
      s.start,
      "Import evidence",
      "Critical",
    );
  else {
    gap(s.start, data[0].time);
    gap(data.at(-1)!.time, s.end);
  }
  for (const [i, r] of data.entries()) {
    const a = data[i - 1];
    if (a) {
      gap(a.time, r.time);
      run = r.temp === a.temp ? run + 1 : 1;
      if (run === 8)
        flag(
          "Constant readings",
          `8 identical readings at ${r.temp}°C · heuristic only`,
          r.time,
        );
      if (Math.abs(r.temp - a.temp) > jump)
        flag(
          "Abrupt change",
          `${a.temp} → ${r.temp}°C exceeds ${jump}°C step`,
          r.time,
        );
    }
    if (
      r.received &&
      Math.abs(Date.parse(r.received) - Date.parse(r.time)) > clock * 60000
    )
      flag(
        "Clock discrepancy",
        `Received ${dt(r.received)} · tolerance ${clock} min`,
        r.time,
        "Check logger clock and transfer latency",
        "Informational",
      );
    if (!r.source || !s.device)
      flag("Unknown provenance", "Missing source or device", r.time);
    if (r.temp < min || r.temp > max)
      flag(
        "Temperature excursion",
        `${r.temp}°C outside ${min}–${max}°C · v${profile.version} · ${r.source}`,
        r.time,
        "Review exposure with QA",
        "Critical",
      );
  }
  if (
    !s.calibration ||
    s.calibration < (data.at(-1)?.time || s.end).slice(0, 10)
  )
    flag(
      "Calibration " + (s.calibration ? "expired" : "unknown"),
      s.calibration || "No metadata",
      s.start,
      "Request calibration certificate",
    );
  if (s.assignments.some((a) => !a.verified || !a.end) || !s.assignments.length)
    flag(
      "Unverified assignment",
      "Incomplete asset history",
      s.start,
      "Verify custody handoff",
    );
  const incomplete = !!missing || !data.length,
    status = incomplete
      ? 2
      : findings.some((f) => f.rule === "Temperature excursion")
        ? 1
        : findings.length
          ? 3
          : 0;
  return {
    ...s,
    data,
    missing,
    profile,
    findings,
    incomplete,
    status,
    asset: s.assignments.at(-1)?.asset || "Unknown",
  };
}
export type Result = ReturnType<typeof analyze>;
export type OverlapType =
  | "full"
  | "partial"
  | "none"
  | "open-ended"
  | "unknown";
export type CascadeMatch = {
  kind: 0 | 1 | 2 | 3;
  start: string;
  end: string;
  a: z.infer<typeof assignment>;
  evidence: string;
  reason: string;
  overlapType: OverlapType;
  overlapMinutes: number | null;
  overlapStartMs: number | null;
  overlapEndMs: number | null;
  inWindowCount: number;
  outOfProfileCount: number;
  coverageComplete: boolean;
  gapReason: string | null;
  formula: string;
  incidentStartMs: number | null;
  incidentEndMs: number | null;
  assignmentStartMs: number | null;
  assignmentEndMs: number | null;
};
const parseUtcMs = (iso: string): number | null => {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
};
const isoUtc = (ms: number | null) =>
  ms === null ? "OPEN" : new Date(ms).toISOString();
const fmtMin = (ms: number) =>
  String(Math.round((ms / 60000) * 100) / 100);
const cascadeLabels = [
  "Direct Overlap",
  "Possible Association",
  "No Recorded Overlap",
  "Unknown",
] as const;
const cascadeOrder = [0, 1, 3, 2];
export function cascade(s: Result, x: Incident) {
  const xStart = parseUtcMs(x.start),
    xEnd = x.end ? parseUtcMs(x.end) : null,
    xInvalid =
      xStart === null ||
      (x.end !== "" && xEnd === null) ||
      (xEnd !== null && xEnd <= xStart),
    matches = s.assignments.filter((a) => a.asset === x.asset),
    rows: CascadeMatch[] = matches
      .map((a): CascadeMatch => {
        const aStart = parseUtcMs(a.start),
          aEnd = a.end ? parseUtcMs(a.end) : null,
          aInvalid =
            aStart === null ||
            (a.end !== "" && aEnd === null) ||
            (aEnd !== null && aEnd <= aStart);
        if (xInvalid || aInvalid || xStart === null || aStart === null) {
          return {
            kind: 3,
            start: "",
            end: "",
            a,
            overlapType: "unknown",
            overlapMinutes: null,
            overlapStartMs: null,
            overlapEndMs: null,
            inWindowCount: 0,
            outOfProfileCount: 0,
            coverageComplete: false,
            gapReason: "Invalid or unparseable UTC timestamp",
            formula: "Invalid timestamp bounds — cannot evaluate intersection",
            incidentStartMs: xStart,
            incidentEndMs: xEnd,
            assignmentStartMs: aStart,
            assignmentEndMs: aEnd,
            evidence: "Unknown — invalid timestamp",
            reason: `${dt(a.start)} → ${dt(a.end)} · invalid timestamp · ${a.source}`,
          };
        }
        const overlapStartMs = Math.max(aStart, xStart),
          overlapEndMs =
            aEnd === null
              ? xEnd
              : xEnd === null
                ? aEnd
                : Math.min(aEnd, xEnd),
          start = new Date(overlapStartMs).toISOString(),
          end = overlapEndMs === null ? "" : new Date(overlapEndMs).toISOString(),
          hasPositiveOverlap =
            overlapEndMs === null || overlapStartMs < overlapEndMs,
          incompleteRecord = !a.verified || aEnd === null || xEnd === null;
        const kind: 0 | 1 | 2 | 3 = incompleteRecord
          ? hasPositiveOverlap
            ? 1
            : 3
          : hasPositiveOverlap
            ? 0
            : 2;
        const overlapMinutes =
          overlapEndMs === null || !hasPositiveOverlap
            ? null
            : Math.round(((overlapEndMs - overlapStartMs) / 60000) * 100) / 100;
        let overlapType: OverlapType = "unknown";
        if (!hasPositiveOverlap) {
          overlapType = incompleteRecord ? "unknown" : "none";
        } else if (overlapEndMs === null || incompleteRecord) {
          overlapType = "open-ended";
        } else {
          const coversIncident =
            overlapStartMs === xStart && overlapEndMs === xEnd;
          const coversAssignment =
            overlapStartMs === aStart && overlapEndMs === aEnd;
          overlapType = coversIncident || coversAssignment ? "full" : "partial";
        }
        const formula = `max(${isoUtc(aStart)}, ${isoUtc(xStart)}) → min(${isoUtc(aEnd)}, ${isoUtc(xEnd)})`;
        const data = !hasPositiveOverlap
          ? []
          : s.data.filter((r) => {
              const t = parseUtcMs(r.time);
              return (
                t !== null &&
                t >= overlapStartMs &&
                (overlapEndMs === null || t < overlapEndMs)
              );
            });
        const outside = data.filter(
            (r) => r.temp < s.profile.min || r.temp > s.profile.max,
          ),
          step = s.profile.interval * 90000;
        let gapReason: string | null = null;
        if (hasPositiveOverlap) {
          if (overlapEndMs === null) {
            gapReason = "Open-ended overlap window (missing end timestamp)";
          } else if (!data.length) {
            gapReason = "No logger readings recorded during overlap window";
          } else if (
            (parseUtcMs(data[0].time) ?? overlapStartMs) - overlapStartMs >
            step
          ) {
            gapReason = "Missing readings at start of overlap window";
          } else if (
            overlapEndMs - (parseUtcMs(data.at(-1)!.time) ?? overlapEndMs) >
            step
          ) {
            gapReason = "Missing readings at end of overlap window";
          } else if (
            data.some((r, i) => {
              if (!i) return false;
              const prev = parseUtcMs(data[i - 1].time),
                curr = parseUtcMs(r.time);
              return prev !== null && curr !== null && curr - prev > step;
            })
          ) {
            gapReason = "Internal gap exceeds 1.5× sampling interval";
          }
        }
        const coverageComplete = hasPositiveOverlap && gapReason === null;
        const durationLabel =
          kind === 0 && overlapEndMs !== null
            ? ` · intersection ${fmtMin(overlapEndMs - overlapStartMs)} min (${overlapType})`
            : kind === 1 && !aEnd
              ? " · missing release timestamp"
              : kind === 1 && !xEnd
                ? " · open incident window"
                : kind === 1 && !a.verified
                  ? " · unverified assignment"
                  : kind === 3 && !hasPositiveOverlap
                    ? " · incomplete record cannot prove no overlap"
                    : kind === 2 &&
                        overlapEndMs !== null &&
                        overlapStartMs === overlapEndMs
                      ? " · endpoints touch only (half-open interval)"
                      : "";
        return {
          kind,
          start,
          end,
          a,
          overlapType,
          overlapMinutes,
          overlapStartMs,
          overlapEndMs,
          inWindowCount: data.length,
          outOfProfileCount: outside.length,
          coverageComplete,
          gapReason,
          formula,
          incidentStartMs: xStart,
          incidentEndMs: xEnd,
          assignmentStartMs: aStart,
          assignmentEndMs: aEnd,
          evidence: !hasPositiveOverlap
            ? kind === 3
              ? "Unknown — incomplete assignment"
              : "Not applicable"
            : `${outside.length} outside profile · ${!coverageComplete ? "coverage incomplete" : data.length + " readings"}`,
          reason: `${dt(a.start)} → ${dt(a.end)} · ${a.verified ? "verified" : "unverified"} · ${a.source}${durationLabel}`,
        };
      })
      .sort((a, b) => cascadeOrder[a.kind] - cascadeOrder[b.kind]);
  const best: CascadeMatch | {
    kind: 3;
    reason: string;
    evidence: string;
    start: string;
    end: string;
    overlapType: OverlapType;
    overlapMinutes: null;
    overlapStartMs: null;
    overlapEndMs: null;
    inWindowCount: number;
    outOfProfileCount: number;
    coverageComplete: boolean;
    gapReason: string | null;
    formula: string;
    incidentStartMs: number | null;
    incidentEndMs: number | null;
    assignmentStartMs: null;
    assignmentEndMs: null;
    a: null;
  } = rows[0] ?? {
    kind: 3,
    a: null,
    reason: `No matching assignment record for ${x.asset} (proximity never inferred)`,
    evidence: "Unknown",
    start: "",
    end: "",
    overlapType: "unknown",
    overlapMinutes: null,
    overlapStartMs: null,
    overlapEndMs: null,
    inWindowCount: 0,
    outOfProfileCount: 0,
    coverageComplete: false,
    gapReason: "No asset assignment record exists for this incident asset",
    formula: "No assignment interval for " + x.asset,
    incidentStartMs: xStart,
    incidentEndMs: xEnd,
    assignmentStartMs: null,
    assignmentEndMs: null,
  };
  return {
    ...best,
    matches: rows,
    label: cascadeLabels[best.kind],
    s,
  };
}
export type CascadeResult = ReturnType<typeof cascade>;
export function alerts(d: DB, list: Result[]) {
  return [
    ...d.incidents.map((x) => ({
      id: x.id,
      text: x.category + " · " + x.asset,
      severity: x.severity,
      n: 3,
      time: x.start,
    })),
    ...list
      .filter((s) => s.status)
      .map((s) => {
        const f =
          s.findings.find((x) => x.rule === "Temperature excursion") ||
          s.findings[0];
        return {
          id: s.id,
          text: f.rule,
          severity: f.severity,
          n: 1,
          time: f.time,
        };
      }),
  ].sort(
    (a, b) =>
      Number(b.severity === "Critical") - Number(a.severity === "Critical"),
  );
}
export type SaveOptions = {
  message?: string;
  tab?: string;
  navigate?: boolean;
};
export type Context = {
  d: DB;
  list: Result[];
  go: (n: number, id?: string, tab?: string) => void;
  id: string;
  p: number;
  tab: string;
  role: number;
  notify: (v: string) => void;
  save: (
    change: Partial<DB>,
    text: string,
    n: number,
    i: string,
    options?: SaveOptions,
  ) => Promise<boolean>;
};
export const at = (minute: number) =>
  new Date(Date.UTC(2026, 5, 18, 8, minute)).toISOString();
export function seed(): DB {
  const profiles = [
    "Vaccine Sample A",
    "Insulin Shipment B",
    "Laboratory Reagent C",
  ].map((name, i) => ({
    name,
    id: "PR-0" + (i + 1),
    category: ["Vaccine", "Insulin", "Reagent"][i],
    min: [2, 3, 15][i],
    max: [8, 7, 25][i],
    interval: 5,
    jump: 4,
    clock: 10,
    version: 1,
    source: "Synthetic protocol " + (i + 1),
    effective: at(-600),
    actor: "QA Manager",
    notes: "Illustrative only",
    limit: null,
  }));
  const ships = Array.from({ length: 24 }, (_, j) => {
    const p = profiles[j % 3],
      id = "TH-" + (1001 + j),
      asset = j < 4 ? "R-17" : j % 2 ? "R-21" : "W-04",
      start = at(j === 2 ? 210 : 0),
      end = at(360),
      device = "TL-" + (11 + j);
    const readings = Array.from({ length: j === 2 ? 31 : 73 }, (_, i) => ({
      time: at((j === 2 ? 210 : 0) + 5 * i),
      temp: +(
        (p.max + p.min) / 2 +
        (j === 4 && i < 14
          ? 0
          : 0.53 * Math.sin(i * 0.43 + j) + 0.34 * Math.cos(i * 1.67)) +
        (j === 0 ? 6 * Math.exp(-(((i - 33) / 5) ** 2)) : 0)
      ).toFixed(2),
      source: "Demo · " + device,
      seq: String(i),
      received: at(
        (j === 2 ? 210 : 0) + 5 * i + (j === 6 && i === 20 ? 14 : 0),
      ),
    })).filter((_, i) => j !== 1 || i < 27 || i > 40);
    if (j === 5) readings.splice(21, 0, readings[20]);
    return {
      id,
      product: p.id,
      batch: "BT-" + (721 + Math.floor(j / 2)),
      quantity: 120,
      unit: "vials",
      origin: "Boston",
      destination: ["New York", "Newark", "Albany", "Providence"][j % 4],
      start,
      end,
      device,
      calibration: j === 7 ? "2026-05-31" : "2027-06-30",
      notes: "",
      assignments: [
        {
          asset,
          start,
          end: j === 3 ? "" : end,
          source: "Dispatch register",
          verified: j !== 3,
        },
      ],
      review: "Pending QA",
      readings,
    };
  });
  const assets = [
    "M-01",
    "W-04",
    "R-17",
    "DC-02",
    "H-09",
    "R-21",
    ...ships.map((s) => s.device),
  ].map((id, i) => ({
    id,
    type:
      [
        "Manufacturer",
        "Cold storage warehouse",
        "Refrigerated vehicle",
        "Distribution centre",
        "Recipient",
        "Refrigerated vehicle",
      ][i] || "Temperature logger",
  }));
  const incidents = [
    {
      id: "INC-024",
      category: "Refrigeration failure",
      asset: "R-17",
      severity: "Critical",
      start: at(135),
      end: at(205),
      source: "Fleet telemetry",
      notes: "Cooling unit interrupted during transit.",
    },
    {
      id: "INC-023",
      category: "Door-open event",
      asset: "W-04",
      severity: "Warning",
      start: at(65),
      end: at(80),
      source: "Warehouse log",
      notes: "Dock access",
    },
  ];
  const events = ships.flatMap((s) => {
    const first = link({
      ship: s.id,
      asset: "M-01",
      from: "Northstar",
      to: "Dispatch",
      time: at(-20),
      location: s.origin,
      reference: s.batch,
      type: "Released",
    });
    return [
      first,
      link(
        {
          ...first,
          asset: s.assignments[0].asset,
          from: "Dispatch",
          to: "Operations",
          time: s.start,
          type: "Handoff",
        },
        first,
      ),
    ];
  });
  return {
    profiles,
    assets,
    ships,
    incidents,
    events,
    files: [],
    snapshots: [
      [15, 16, 15, 19, 18, 21, 18, 20, 21, 19, 23, 21, 22],
      [2, 3, 2, 4, 4, 2, 3, 5, 4, 6, 4, 5, 5],
      [0, 1, 0, 0, 1, 1, 0, 2, 1, 1, 0, 1, 1],
      [88, 91, 89, 93, 92, 90, 94, 95, 91, 93, 92, 96, 94],
      [21, 23, 22, 25, 24, 26, 25, 27, 27, 26, 29, 28, 29],
    ],
    activity: [
      "Evidence uploaded",
      "Investigation opened",
      "Custody handoff recorded",
      "Review assigned",
      "Related shipments identified",
      "Incident opened",
    ].map((text, j) => ({
      text,
      n: [1, 3, 4, 1, 3, 3][j],
      i: ["TH-1001", "INC-024", "R-21", "TH-1002", "INC-024", "INC-023"][j],
      time: at([360, 328, 294, 251, 155, 65][j]),
      actor: [
        "Alex Morgan",
        "QA team",
        "Operations",
        "QA team",
        "CASCADE",
        "Operations",
      ][j],
    })),
  };
}
