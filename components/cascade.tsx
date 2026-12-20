import {
  ReactFlow,
  Background,
  Controls,
  Position,
  type Node,
  type Edge,
} from "@xyflow/react";
import { useMemo, useState } from "react";
import {
  Context,
  Incident,
  CascadeResult,
  cascade,
  dt,
} from "@/lib/core";
import {
  Truck,
  Package,
  Siren,
  Radio,
  FileText,
  Waypoints,
  ShieldCheck,
  AlertTriangle,
  HelpCircle,
  Clock3,
  ExternalLink,
} from "lucide-react";

type NodeKind =
  | "incident"
  | "asset"
  | "shipment"
  | "sensor"
  | "evidence"
  | "investigation";

type Selected = {
  nodeId: string;
  kind: NodeKind;
  ship?: string;
  incidentId?: string;
  fileId?: string;
};

const TONE = [
  "var(--blue)",
  "var(--accent)",
  "var(--muted)",
  "#64748b",
] as const;

function OverlapBar({
  r,
  x,
}: {
  r: CascadeResult;
  x: Incident;
}) {
  const times = [
    r.incidentStartMs,
    r.incidentEndMs,
    ...r.matches.flatMap((m) => [m.assignmentStartMs, m.assignmentEndMs]),
  ].filter((t): t is number => t !== null);
  if (!times.length) return null;
  const minT = Math.min(...times);
  const maxT = Math.max(...times);
  const span = Math.max(maxT - minT, 60000);
  const pct = (ms: number | null, fallback: number) =>
    `${Math.max(0, Math.min(100, (((ms ?? fallback) - minT) / span) * 100))}%`;
  const width = (a: number | null, b: number | null) => {
    const start = Math.max(minT, a ?? minT);
    const end = Math.min(maxT, b ?? maxT);
    return `${Math.max(2, ((end - start) / span) * 100)}%`;
  };
  return (
    <div
      className="rounded-lg border p-2.5 text-xs"
      style={{ borderColor: "var(--line)", background: "var(--bg)" }}
    >
      <div className="mb-1 flex justify-between font-mono text-[11px] opacity-75">
        <span>{new Date(minT).toISOString().slice(11, 16)} UTC</span>
        <span>UTC Interval Alignment</span>
        <span>{new Date(maxT).toISOString().slice(11, 16)} UTC</span>
      </div>
      <div className="relative mb-1.5 h-3.5 w-full rounded bg-slate-200/70">
        <div
          title={`Incident ${x.id}: ${dt(x.start)} → ${dt(x.end)}`}
          className="absolute top-0 h-full rounded"
          style={{
            left: pct(r.incidentStartMs, minT),
            width: width(r.incidentStartMs, r.incidentEndMs),
            background: "var(--accent)",
            opacity: 0.78,
          }}
        />
      </div>
      {r.matches.length ? (
        r.matches.map((m, idx) => (
          <div
            key={idx}
            className="relative mb-1.5 h-3.5 w-full rounded bg-slate-200/70"
          >
            <div
              title={`Assignment #${idx + 1}: ${dt(m.a.start)} → ${dt(m.a.end)} (${m.a.verified ? "verified" : "unverified"})`}
              className="absolute top-0 h-full rounded"
              style={{
                left: pct(m.assignmentStartMs, minT),
                width: width(m.assignmentStartMs, m.assignmentEndMs),
                background: TONE[m.kind],
                opacity: m.a.verified ? 0.5 : 0.3,
                border: m.a.verified ? "none" : "1px dashed var(--accent)",
              }}
            />
            {m.overlapStartMs !== null &&
              (m.overlapEndMs === null || m.overlapStartMs < m.overlapEndMs) && (
                <div
                  title={`Overlap: ${dt(m.start)} → ${dt(m.end)}`}
                  className="absolute top-0 h-full rounded"
                  style={{
                    left: pct(m.overlapStartMs, minT),
                    width: width(m.overlapStartMs, m.overlapEndMs),
                    background: "var(--blue)",
                    opacity: 0.95,
                  }}
                />
              )}
          </div>
        ))
      ) : (
        <div className="py-1 text-[11px] opacity-70">
          No assignment interval recorded for {x.asset}.
        </div>
      )}
      <div className="mt-1 flex flex-wrap gap-3 text-[10px] opacity-80">
        <span className="flex items-center gap-1">
          <i
            className="inline-block h-2 w-2 rounded-sm"
            style={{ background: "var(--accent)" }}
          />
          Incident window
        </span>
        <span className="flex items-center gap-1">
          <i
            className="inline-block h-2 w-2 rounded-sm"
            style={{ background: "var(--blue)", opacity: 0.45 }}
          />
          Assignment interval
        </span>
        <span className="flex items-center gap-1">
          <i
            className="inline-block h-2 w-2 rounded-sm"
            style={{ background: "var(--blue)" }}
          />
          Direct overlap
        </span>
      </div>
    </div>
  );
}

export function Cascade({ c, x }: { c: Context; x: Incident }) {
  const [q, setQ] = useState("");
  const [classFilter, setClassFilter] = useState<number | null>(null);
  const [showUnknown, setShowUnknown] = useState(false);
  const [selected, setSelected] = useState<Selected>({
    nodeId: "incident",
    kind: "incident",
    incidentId: x.id,
  });

  const allEvaluated = useMemo(
    () =>
      c.list
        .map((s) => cascade(s, x))
        .sort((a, b) => [0, 1, 3, 2][a.kind] - [0, 1, 3, 2][b.kind]),
    [c.list, x],
  );

  const counts = useMemo(
    () => [0, 1, 2, 3].map((k) => allEvaluated.filter((r) => r.kind === k).length),
    [allEvaluated],
  );

  const linkedRows = useMemo(
    () =>
      allEvaluated.filter((r) => {
        const hasAssetMatch = r.s.assignments.some((a) => a.asset === x.asset);
        if (!showUnknown && !hasAssetMatch && classFilter !== 3) return false;
        if (classFilter !== null && r.kind !== classFilter) return false;
        const files = c.d.files.filter((f) => f.ship === r.s.id);
        const haystack = [
          r.s.id,
          r.s.device,
          r.s.batch,
          r.s.profile.name,
          r.label,
          r.reason,
          r.evidence,
          ...files.map((f) => `${f.name} ${f.hash}`),
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(q.toLowerCase());
      }),
    [allEvaluated, x.asset, showUnknown, classFilter, q, c.d.files],
  );

  // Graph stays crisp by capping unlinked Unknown rows at 12 when explicitly enabled
  const graphRows = linkedRows.slice(0, 16);

  const { nodes, edges } = useMemo(() => {
    const nodes: Node[] = [];
    const edges: Edge[] = [];
    const focusedShip = selected.ship || "";
    const isNodeSelected = (id: string) => selected.nodeId === id;

    function addNode(
      id: string,
      col: number,
      y: number,
      label: string,
      sub: string,
      tone: string,
      from: string,
      nodeKind: NodeKind,
      meta: Partial<Selected> = {},
    ) {
      const Icon = [Siren, Truck, Package, Radio, FileText, Waypoints][col];
      const active =
        !focusedShip ||
        focusedShip === meta.ship ||
        col < 2 ||
        (selected.kind === "investigation" &&
          meta.incidentId === selected.incidentId);
      const isPicked = isNodeSelected(id);
      nodes.push({
        id,
        position: { x: col * 204, y },
        data: {
          label: (
            <span title={sub} className="flex flex-col items-center gap-0.5 text-center">
              <Icon size={16} style={{ color: tone }} />
              <b className="max-w-[144px] truncate text-[12.5px] leading-tight">
                {label}
              </b>
              <span className="max-w-[144px] truncate text-[11px] opacity-75">
                {sub}
              </span>
            </span>
          ),
          nodeKind,
          ...meta,
        },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        type: col === 0 ? "input" : col === 5 ? "output" : "default",
        style: {
          border: `${isPicked ? 2.5 : 1.5}px solid ${tone}`,
          borderRadius: [12, 6, 8, 28, 6, 10][col],
          width: 162,
          padding: "9px 6px",
          fontSize: 13,
          cursor: "pointer",
          background: "var(--paper)",
          color: "var(--ink)",
          opacity: active ? 1 : 0.32,
          boxShadow: isPicked
            ? `0 0 0 4px color-mix(in srgb, ${tone} 24%, transparent)`
            : "none",
          transition: "opacity .18s, box-shadow .18s",
        },
      });
      if (from) {
        edges.push({
          id: `${from}->${id}`,
          source: from,
          target: id,
          animated: active && !!meta.ship && (meta.ship === focusedShip || col === 2),
          style: {
            stroke: tone,
            strokeWidth: isPicked || (focusedShip && meta.ship === focusedShip) ? 2.4 : 1.4,
            opacity: active ? 0.92 : 0.22,
          },
        });
      }
    }

    const centerY = Math.max(0, (graphRows.length - 1) * 55);
    addNode(
      "incident",
      0,
      centerY,
      x.id,
      `${x.severity} · Incident`,
      "var(--red)",
      "",
      "incident",
      { incidentId: x.id },
    );
    addNode(
      "asset",
      1,
      centerY,
      x.asset,
      "Affected asset",
      "var(--accent)",
      "incident",
      "asset",
      { incidentId: x.id },
    );

    const otherIncidentsOnAsset = c.d.incidents.filter((i) => i.asset === x.asset);

    graphRows.forEach((r, idx) => {
      const y = idx * 110;
      const tone = TONE[r.kind];
      const files = c.d.files.filter((f) => f.ship === r.s.id);
      const latestFile = files.at(-1);
      const linkedInc = otherIncidentsOnAsset.filter(
        (inc) => inc.id !== x.id && cascade(r.s, inc).kind < 2,
      );
      const shipNodeId = `ship:${r.s.id}`;
      const sensorNodeId = `sensor:${r.s.id}`;
      const evNodeId = `evidence:${r.s.id}`;
      const invNodeId = `inv:${r.s.id}`;

      addNode(
        shipNodeId,
        2,
        y,
        r.s.id,
        r.label,
        tone,
        "asset",
        "shipment",
        { ship: r.s.id },
      );

      const sensorSub =
        r.kind >= 2
          ? `${r.s.data.length} readings`
          : !r.coverageComplete
            ? "Coverage gap"
            : `${r.outOfProfileCount} outside profile`;
      const sensorTone =
        r.kind >= 2
          ? "var(--muted)"
          : !r.coverageComplete
            ? "var(--accent)"
            : r.outOfProfileCount > 0
              ? "var(--red)"
              : "var(--green)";
      addNode(
        sensorNodeId,
        3,
        y,
        r.s.device,
        sensorSub,
        sensorTone,
        shipNodeId,
        "sensor",
        { ship: r.s.id },
      );

      addNode(
        evNodeId,
        4,
        y,
        latestFile ? latestFile.name : "Logger stream",
        latestFile
          ? `SHA-256 ${latestFile.hash.slice(0, 8)}…`
          : files.length === 0
            ? "No uploaded file"
            : `${files.length} files`,
        latestFile ? "var(--blue)" : "var(--muted)",
        sensorNodeId,
        "evidence",
        { ship: r.s.id, fileId: latestFile?.id },
      );

      const invTarget = linkedInc[0] || x;
      addNode(
        invNodeId,
        5,
        y,
        linkedInc.length ? linkedInc[0].id : x.id,
        linkedInc.length
          ? `${linkedInc.length + 1} linked cases`
          : "Current case",
        linkedInc.length ? "var(--red)" : "var(--muted)",
        evNodeId,
        "investigation",
        { ship: r.s.id, incidentId: invTarget.id },
      );
    });

    return { nodes, edges };
  }, [graphRows, selected, x, c.d.files, c.d.incidents]);

  const activeResult = useMemo(
    () =>
      selected.ship
        ? allEvaluated.find((r) => r.s.id === selected.ship) || null
        : null,
    [selected.ship, allEvaluated],
  );

  const activeFiles = activeResult
    ? c.d.files.filter((f) => f.ship === activeResult.s.id)
    : [];
  const activeCustody = activeResult
    ? c.d.events.filter((e) => e.ship === activeResult.s.id)
    : [];
  const activeLinkedIncidents = activeResult
    ? c.d.incidents.filter((inc) => cascade(activeResult.s, inc).kind < 2)
    : [];

  const unlinkedCount = allEvaluated.filter(
    (r) => !r.s.assignments.some((a) => a.asset === x.asset),
  ).length;

  const selectShipment = (shipId: string) =>
    setSelected({ nodeId: `ship:${shipId}`, kind: "shipment", ship: shipId });

  return (
    <section className="pad">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex flex-wrap items-center gap-2">
            CASCADE · {x.id}
            <span
              className={
                "badge " + (x.severity === "Critical" ? "critical" : "")
              }
            >
              {x.severity} · Open investigation
            </span>
          </h2>
          <p>
            {x.category} · Asset <b>{x.asset}</b> · {dt(x.start)} → {dt(x.end)}{" "}
            · Source: {x.source}
          </p>
          {x.notes && <p className="opacity-80">{x.notes}</p>}
        </div>
      </div>

      {/* Deterministic Classification KPI Strip */}
      <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-4">
        {(
          [
            [0, "Direct Overlap", "var(--blue)", ShieldCheck],
            [1, "Possible Association", "var(--accent)", AlertTriangle],
            [2, "No Recorded Overlap", "var(--muted)", Clock3],
            [3, "Unknown", "#64748b", HelpCircle],
          ] as const
        ).map(([k, title, tone, Icon]) => {
          const active = classFilter === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => {
                setClassFilter(active ? null : k);
                if (k === 3 && !active) setShowUnknown(true);
              }}
              className="flex items-center justify-between rounded-lg border px-3 py-2 text-left transition"
              style={{
                borderColor: active ? tone : "var(--line)",
                background: active
                  ? `color-mix(in srgb, ${tone} 10%, var(--paper))`
                  : "var(--paper)",
              }}
            >
              <span className="flex items-center gap-2 text-xs font-medium">
                <Icon size={15} style={{ color: tone }} />
                {title}
              </span>
              <b className="font-mono text-base" style={{ color: tone }}>
                {counts[k]}
              </b>
            </button>
          );
        })}
      </div>

      {/* Filter & Search Toolbar */}
      <div className="tools mb-3">
        <input
          placeholder="Search shipments, sensors, evidence, batch…"
          aria-label="Search relationships"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button
          type="button"
          className={showUnknown ? "primary" : "btn"}
          onClick={() => setShowUnknown((v) => !v)}
        >
          {showUnknown ? "Showing Unknown" : `Show Unknown (${unlinkedCount})`}
        </button>
        {(classFilter !== null || selected.ship || q) && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              setClassFilter(null);
              setQ("");
              setSelected({
                nodeId: "incident",
                kind: "incident",
                incidentId: x.id,
              });
            }}
          >
            Reset view
          </button>
        )}
      </div>

      {/* Interactive React Flow Graph + Synchronised Detail Panel */}
      <div className="mb-4 grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_350px]">
        <div
          style={{
            height: Math.min(580, Math.max(390, graphRows.length * 108)),
            border: "1px solid var(--line)",
            borderRadius: 10,
            background: "var(--paper)",
          }}
        >
          <ReactFlow
            key={`${x.id}:${classFilter ?? "all"}:${showUnknown ? "u" : "l"}:${graphRows.map((r) => r.s.id).join(",")}`}
            nodes={nodes}
            edges={edges}
            nodesDraggable={false}
            nodesConnectable={false}
            fitView
            fitViewOptions={{ padding: 0.1 }}
            minZoom={0.2}
            onNodeClick={(_, node) => {
              const data = node.data as {
                nodeKind: NodeKind;
                ship?: string;
                incidentId?: string;
                fileId?: string;
              };
              setSelected({
                nodeId: node.id,
                kind: data.nodeKind,
                ship: data.ship,
                incidentId: data.incidentId,
                fileId: data.fileId,
              });
            }}
          >
            <Background />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>

        {/* Synchronised Forensic Detail Panel */}
        <div
          role="region"
          aria-label="Selected entity forensic details"
          className="flex min-w-0 flex-col gap-3 rounded-lg border p-3.5 text-sm"
          style={{ borderColor: "var(--line)", background: "var(--paper)" }}
        >
          {activeResult ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wide opacity-60">
                    Selected · {selected.kind}
                  </div>
                  <h3 className="text-base font-semibold leading-snug">
                    {activeResult.s.id} · {activeResult.s.profile.name}
                  </h3>
                  <small className="opacity-75">
                    {activeResult.s.batch} · Logger {activeResult.s.device}
                  </small>
                </div>
                <span
                  className="badge shrink-0 whitespace-nowrap"
                  style={{
                    color: TONE[activeResult.kind],
                    borderColor: TONE[activeResult.kind],
                  }}
                >
                  {activeResult.label}
                </span>
              </div>

              <OverlapBar r={activeResult} x={x} />

              <div className="space-y-1.5 text-xs">
                <div className="font-semibold">Exact Interval Calculation</div>
                <code className="block break-all rounded border p-2 text-[11px]">
                  {activeResult.formula}
                </code>
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <div>
                    <span className="opacity-65">Overlap type: </span>
                    <b className="uppercase">{activeResult.overlapType}</b>
                  </div>
                  <div>
                    <span className="opacity-65">Duration: </span>
                    <b className="font-mono">
                      {activeResult.overlapMinutes !== null
                        ? `${activeResult.overlapMinutes} min`
                        : activeResult.kind === 1
                          ? "Open-ended"
                          : "—"}
                    </b>
                  </div>
                  <div>
                    <span className="opacity-65">In-window readings: </span>
                    <b className="font-mono">{activeResult.inWindowCount}</b>
                  </div>
                  <div>
                    <span className="opacity-65">Out of profile: </span>
                    <b
                      className="font-mono"
                      style={{
                        color:
                          activeResult.outOfProfileCount > 0
                            ? "var(--red)"
                            : "inherit",
                      }}
                    >
                      {activeResult.outOfProfileCount}
                    </b>
                  </div>
                </div>
                {activeResult.gapReason && (
                  <p className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] text-amber-900">
                    {activeResult.gapReason}
                  </p>
                )}
              </div>

              <div className="space-y-1.5 border-t pt-2.5 text-xs" style={{ borderColor: "var(--line)" }}>
                <div className="font-semibold">Underlying Source Records</div>
                <div>
                  <span className="opacity-65">Incident source: </span>
                  {x.id} · {x.source}
                </div>
                {activeResult.matches.length ? (
                  activeResult.matches.map((m, idx) => (
                    <div
                      key={idx}
                      className="rounded border p-2 text-[11px]"
                      style={{ borderColor: "var(--line)" }}
                    >
                      <b>
                        Assignment #{idx + 1} · {m.a.verified ? "Verified" : "Unverified"}
                      </b>
                      <div>
                        {dt(m.a.start)} → {dt(m.a.end)}
                      </div>
                      <div className="opacity-75">Source: {m.a.source}</div>
                    </div>
                  ))
                ) : (
                  <div className="opacity-75">
                    No assignment record for {x.asset}. Geographical proximity
                    is never inferred.
                  </div>
                )}
                <div>
                  <span className="opacity-65">Custody events: </span>
                  {activeCustody.length} linked
                </div>
                <div>
                  <span className="opacity-65">Evidence files: </span>
                  {activeFiles.length
                    ? activeFiles
                        .map((f) => `${f.name} (${f.hash.slice(0, 10)}…)`)
                        .join(", ")
                    : "None uploaded (logger stream only)"}
                </div>
                {activeLinkedIncidents.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 pt-1">
                    <span className="opacity-65">Investigations:</span>
                    {activeLinkedIncidents.map((inc) => (
                      <button
                        key={inc.id}
                        type="button"
                        className="link text-[11px]"
                        onClick={() => c.go(3, inc.id)}
                      >
                        {inc.id}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
                <button
                  type="button"
                  className="btn"
                  onClick={() => c.go(1, activeResult.s.id, "Overview")}
                >
                  Shipment
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    c.go(1, activeResult.s.id, "Temperature Timeline")
                  }
                >
                  Timeline
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => c.go(1, activeResult.s.id, "Evidence")}
                >
                  Evidence
                </button>
                <button
                  type="button"
                  className="primary"
                  onClick={() => c.go(5, activeResult.s.id)}
                >
                  Report
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="text-[11px] font-semibold uppercase tracking-wide opacity-60">
                Forensic Summary · {selected.kind === "asset" ? x.asset : x.id}
              </div>
              <h3 className="text-base font-semibold">
                {selected.kind === "asset"
                  ? `Asset ${x.asset}`
                  : `${x.id} · ${x.category}`}
              </h3>
              <p className="text-xs opacity-80">
                Interval reconstruction uses strict UTC half-open intervals{" "}
                <code>[start, end)</code>. Endpoints that merely touch produce
                no overlap. Incomplete or unverified records never prove no
                overlap.
              </p>
              <div className="space-y-1 text-xs">
                <div>
                  <span className="opacity-65">Incident start: </span>
                  <code className="text-[11px]">{dt(x.start)}</code>
                </div>
                <div>
                  <span className="opacity-65">Incident end: </span>
                  <code className="text-[11px]">
                    {x.end ? dt(x.end) : "Open-ended (missing end timestamp)"}
                  </code>
                </div>
                <div>
                  <span className="opacity-65">Source: </span>
                  {x.source}
                </div>
                <div>
                  <span className="opacity-65">Shipments evaluated: </span>
                  {allEvaluated.length} total ({counts[0]} direct, {counts[1]}{" "}
                  possible, {counts[2]} no overlap, {counts[3]} unknown)
                </div>
              </div>
              <p className="rounded border p-2 text-[11px] opacity-80" style={{ borderColor: "var(--line)" }}>
                Select any node in the graph or row in the table below to inspect
                its exact overlap calculation and underlying source records.
              </p>
              <div className="mt-auto flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn"
                  onClick={() => c.go(4, x.asset)}
                >
                  Open Asset {x.asset} <ExternalLink size={13} />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Synchronised Exposure Reconstruction Table */}
      <h2>Exposure reconstruction</h2>
      <p>
        Later start to earlier end in UTC milliseconds, excluding endpoints that
        only touch. An assignment is not proof of exposure.
      </p>
      {!linkedRows.length ? (
        <p>No matching shipment records for the current filter.</p>
      ) : (
        <div className="scroll">
          <table className="w-full table-auto">
            <thead>
              <tr>
                <th>Shipment</th>
                <th>Classification</th>
                <th>Interval Calculation (UTC)</th>
                <th>Sensor Evidence</th>
                <th>Source Record</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {linkedRows.map((r) => {
                const isSelected = selected.ship === r.s.id;
                return (
                  <tr
                    key={r.s.id}
                    onClick={() => selectShipment(r.s.id)}
                    className="cursor-pointer transition"
                    style={{
                      background: isSelected
                        ? `color-mix(in srgb, ${TONE[r.kind]} 10%, var(--paper))`
                        : undefined,
                    }}
                  >
                    <td className="whitespace-nowrap align-top">
                      <button
                        type="button"
                        className="link font-mono"
                        onClick={(e) => {
                          e.stopPropagation();
                          c.go(1, r.s.id);
                        }}
                      >
                        {r.s.id}
                      </button>
                      <div className="text-[11px] opacity-70">{r.s.device}</div>
                    </td>
                    <td className="whitespace-nowrap align-top">
                      <span
                        className="badge whitespace-nowrap"
                        style={{
                          color: TONE[r.kind],
                          borderColor: TONE[r.kind],
                        }}
                      >
                        {r.label}
                      </span>
                      <div className="mt-0.5 font-mono text-[10px] uppercase opacity-75">
                        {r.overlapMinutes !== null
                          ? `${r.overlapMinutes} min · ${r.overlapType}`
                          : r.overlapType}
                      </div>
                    </td>
                    <td className="min-w-[200px] max-w-[280px] whitespace-normal break-words align-top text-xs">
                      <div className="font-medium">
                        {r.kind < 2
                          ? `${dt(r.start)} → ${dt(r.end)}`
                          : r.overlapType === "none"
                            ? "Disjoint / touching"
                            : "Cannot evaluate"}
                      </div>
                      <small className="block whitespace-normal break-words opacity-70">
                        {r.reason}
                      </small>
                    </td>
                    <td className="max-w-[160px] whitespace-normal break-words align-top text-xs">
                      {r.evidence}
                    </td>
                    <td className="max-w-[130px] whitespace-normal break-words align-top text-xs">
                      {r.a ? (
                        <>
                          <div>{r.a.source}</div>
                          <small className="opacity-70">
                            {r.a.verified ? "Verified" : "Unverified"}
                          </small>
                        </>
                      ) : (
                        <span className="opacity-65">No record</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap align-top">
                      <button
                        type="button"
                        className="btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          c.go(1, r.s.id, "Temperature Timeline");
                        }}
                      >
                        Timeline
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <small className="mt-2 block opacity-75">
        {unlinkedCount} shipments have no matching assignment record for{" "}
        {x.asset}. Their exposure is classified as <b>Unknown</b> and is never
        inferred from geographical proximity.
      </small>
    </section>
  );
}
