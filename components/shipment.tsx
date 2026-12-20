import { useState } from "react";
import {
  LineChart,
  Line,
  ReferenceLine,
  ReferenceArea,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Brush,
} from "recharts";
import { ChartContainer } from "./ui/chart";
import { Context, Result, cascade, dt, verify, statuses } from "@/lib/core";
import { csv, download } from "./documents";
import { Editor } from "./editor";
export function Ledger({
  c,
  ship,
  asset,
}: {
  c: Context;
  ship?: string;
  asset?: string;
}) {
  const [result, V] = useState(""),
    [adding, A] = useState(false),
    events = c.d.events
      .filter(
        (e) => (!ship || e.ship === ship) && (!asset || e.asset === asset),
      )
      .sort((a, b) => a.time.localeCompare(b.time)),
    ids = Array.from(new Set(events.map((e) => e.ship)));
  if (adding)
    return (
      <Editor
        c={c}
        kind="Record handoff"
        defaultShip={ship}
        stay
        close={() => A(false)}
      />
    );
  const runVerify = () => {
    const out =
      ids
        .map((id) => {
          const chain = c.d.events.filter((e) => e.ship === id);
          const status = verify(chain);
          const tip = chain.at(-1)?.hash.slice(0, 12) || "none";
          return `${id}: ${status} (${chain.length} event${chain.length === 1 ? "" : "s"}, tip ${tip}…)`;
        })
        .join(" · ") || "Incomplete history";
    V(out);
    c.notify(
      out.includes("failed") || out.includes("Missing")
        ? "Custody verification flagged an issue"
        : out === "Incomplete history"
          ? "No custody events to verify"
          : "SHA-256 custody chain verified",
    );
  };
  return (
    <>
      <h2>Custody ledger</h2>
      <div className="tools">
        <button className="btn" onClick={runVerify}>
          Verify history
        </button>
        {ship && (
          <button className="primary" onClick={() => A(true)}>
            Record handoff
          </button>
        )}
        <button
          className="btn"
          disabled={!events.length}
          onClick={() =>
            events.length &&
            csv("Custody", [
              Object.keys(events[0]),
              ...events.map((e) =>
                Object.keys(events[0]).map((k) =>
                  String(e[k as keyof typeof e]),
                ),
              ),
            ])
          }
        >
          Export custody
        </button>
      </div>
      {result && (
        <p role="status">
          <span
            className={
              "badge " +
              (result.includes("failed") || result.includes("Missing")
                ? "critical"
                : "")
            }
          >
            {result}
          </span>
        </p>
      )}
      <small>
        SHA-256 links provide tamper evidence only. Without external anchoring,
        a rewritten chain or untruthful source cannot be ruled out.
      </small>
      {!events.length && <p>No handoffs recorded.</p>}
      {events.map((e) => (
        <details key={e.hash}>
          <summary className="cursor-pointer">
            {e.ship} / {e.index} · {e.type} · {e.from} → {e.to} · {dt(e.time)}
          </summary>
          <p>
            {e.asset} · {e.location} · {e.reference}
          </p>
          <code>
            Previous: {e.previous}
            <br />
            Current: {e.hash}
          </code>
        </details>
      ))}
    </>
  );
}
export function Timeline({ s, c }: { s: Result; c: Context }) {
  const { min, max, interval } = s.profile,
    data = s.data.flatMap((r, i) => {
      const t = Date.parse(r.time),
        prev = Date.parse(s.data[i - 1]?.time);
      return [
        ...(t - prev > interval * 90000
          ? [{ t: (prev + t) / 2, temp: null, out: null }]
          : []),
        { ...r, t, out: r.temp < min || r.temp > max ? r.temp : null },
      ];
    });
  if (!data.length) return <p>No recorded readings</p>;
  return (
    <>
      <h2>Temperature timeline · °C</h2>
      <p>
        {s.device} · {dt(s.data[0].time)} · {min}–{max}°C · Orange: incident ·
        Red: outside profile · Break: missing interval
      </p>
      <ChartContainer
        className="h-80 w-full"
        config={{ temp: { color: "var(--chart-1)" } }}
      >
        <LineChart data={data}>
          <CartesianGrid vertical={false} />
          <XAxis
            type="number"
            domain={["dataMin", "dataMax"]}
            dataKey="t"
            tickFormatter={(t) => new Date(t).toISOString().slice(11, 16)}
          />
          <YAxis
            width={40}
            domain={[
              (v: number) => Math.min(v, min) - 1,
              (v: number) => Math.max(v, max) + 1,
            ]}
          />
          <Tooltip
            content={({ payload }) => {
              const r = payload?.[0]?.payload;
              return r && r.temp != null ? (
                <div className="panel max-w-64 p-3">
                  {dt(r.time)} · {r.temp}°C
                  <br />
                  {s.device} · <code>{r.source}</code>
                </div>
              ) : null;
            }}
          />
          {[min, max].map((v) => (
            <ReferenceLine
              key={v}
              y={v}
              stroke="var(--green)"
              strokeDasharray="5 4"
            />
          ))}
          {c.d.incidents
            .filter((x) => cascade(s, x).kind < 2)
            .map((x) => (
              <ReferenceArea
                key={x.id}
                x1={Date.parse(x.start)}
                x2={Date.parse(x.end) || data.at(-1)!.t}
                fill="var(--accent)"
                fillOpacity={0.14}
              />
            ))}
          <Line
            dataKey="temp"
            stroke="var(--color-temp)"
            strokeWidth={2}
            dot={data.length < 3}
            animationDuration={500}
          />
          <Line
            dataKey="out"
            stroke="var(--red)"
            dot={{ r: 3 }}
            animationDuration={500}
          />
          {data.length > 3 && (
            <Brush
              dataKey="t"
              height={22}
              tickFormatter={(t) => new Date(t).toISOString().slice(11, 16)}
            />
          )}
        </LineChart>
      </ChartContainer>
    </>
  );
}
export function Shipment({ c, s }: { c: Context; s: Result }) {
  const { go, d } = c,
    tabs = [
      "Overview",
      "Temperature Timeline",
      "Custody History",
      "Evidence",
      "Related Entities",
    ],
    tab = tabs.indexOf(c.tab),
    inc = d.incidents.filter((x) => cascade(s, x).kind < 2);
  return (
    <section className="pad">
      <h2>
        {s.id} · {s.profile.name}
        <span className="badge">{statuses[s.status]}</span>
      </h2>
      <div className="tools">
        {s.batch} · {s.review}
        <button className="btn" onClick={() => go(9, s.id)}>
          QR passport
        </button>
        <button className="primary" onClick={() => go(5, s.id)}>
          Export report
        </button>
      </div>
      <div className="tabs">
        {tabs.map((t, j) => (
          <button
            key={t}
            className={Math.max(0, tab) === j ? "active" : ""}
            onClick={() => go(1, s.id, t)}
          >
            {t}
          </button>
        ))}
      </div>
      {tab < 1 && (
        <>
          <h2>
            {s.origin} → {s.destination}
          </h2>
          <p>
            {dt(s.start)} – {dt(s.end)} · {s.quantity} {s.unit} · {s.notes}
          </p>
          <p>
            Latest: {s.data.at(-1)?.temp ?? "—"}°C · {s.data.length} unique
            readings ·{" "}
            {s.incomplete ? "Incomplete evidence" : "No missing intervals"} ·
            Profile v{s.profile.version}
          </p>
          {s.assignments.map((a, i) => (
            <button key={i} onClick={() => go(4, a.asset)}>
              {a.asset} · {dt(a.start)} → {dt(a.end)} ·{" "}
              {a.verified ? "Verified" : "Unverified"}
            </button>
          ))}
        </>
      )}
      {(tab < 1 || tab === 4) &&
        inc.map((x) => (
          <button className="link" key={x.id} onClick={() => go(3, x.id)}>
            {x.id} · {x.category} · {cascade(s, x).label}
          </button>
        ))}
      {tab <= 1 && <Timeline s={s} c={c} />}
      {tab === 2 && <Ledger c={c} ship={s.id} />}
      {tab === 3 && (
        <>
          <h2>
            SensorTrust · {s.device}
            <button className="btn" onClick={() => go(2, s.id)}>
              Import evidence
            </button>
          </h2>
          <p>
            Calibration until {s.calibration || "unknown"} · {s.readings.length}{" "}
            records · Quality checks are not proof of measurement accuracy.
          </p>
          {d.files
            .filter((f) => f.ship === s.id)
            .map((f) => (
              <div key={f.id}>
                <button
                  className="link"
                  onClick={() => download(f.name, f.file)}
                >
                  Download {f.name}
                </button>
                <small>
                  {f.file.type} · {f.file.size} bytes · Parser v1 · {dt(f.time)}{" "}
                  · {f.actor} · {f.summary}
                </small>
                <code>{f.hash}</code>
              </div>
            ))}
          {!s.findings.length && <p>No recorded anomalies.</p>}
          {s.findings.map((f) => (
            <div key={f.id}>
              <b>
                {f.id} · {f.rule} · {f.severity}
              </b>
              <p className="break-all">
                {dt(f.time)} · {f.detail}
              </p>
              <small>
                {f.action} ·{" "}
                {f.blocks ? "Confident interpretation blocked" : "Advisory"}
              </small>
              <button
                className="link"
                onClick={() => go(1, s.id, "Temperature Timeline")}
              >
                Open timeline
              </button>
            </div>
          ))}
        </>
      )}
      {tab === 4 && (
        <>
          <button onClick={() => go(6, s.product)}>{s.profile.name}</button>
          {[s.asset, s.device].map((v) => (
            <button key={v} onClick={() => go(4, v)}>
              {v}
            </button>
          ))}
          {c.list
            .filter(
              (y) =>
                y.id !== s.id && (y.batch === s.batch || y.asset === s.asset),
            )
            .map((y) => (
              <button key={y.id} onClick={() => go(1, y.id)}>
                {y.id} · {y.batch} · {y.asset}
              </button>
            ))}
        </>
      )}
      <small>Decision support only. Qualified QA review required.</small>
    </section>
  );
}
