import { useState } from "react";
import {
  Package,
  TriangleAlert,
  Siren,
  ShieldCheck,
  Truck,
  ArrowRight,
  ChevronRight,
  Maximize2,
  Thermometer,
  FileWarning,
  Activity,
  ClipboardCheck,
  Waypoints,
  Clock3,
} from "lucide-react";
import { motion } from "motion/react";
import { PieChart, Pie, Area, AreaChart, YAxis } from "recharts";
import { ChartContainer } from "./ui/chart";
import { Context, alerts, statuses } from "@/lib/core";
import "./dashboard.css";
type Props = { c: Context };
export function Dashboard({ c, stamp }: Props & { stamp: string }) {
  const { d, list, go } = c,
    [wide, W] = useState(false),
    [all, A] = useState(false);
  const counts = statuses.map((name, j) => ({
    name,
    value: list.filter((s) => s.status === j).length,
    fill: ["var(--green)", "var(--red)", "var(--accent)", "#8397b1"][j],
  }));
  const stats = [
    list.length,
    list.length - counts[0].value,
    d.incidents.length,
    list.length
      ? Math.round(
          (100 * list.filter((s) => !s.incomplete).length) / list.length,
        )
      : 0,
    d.assets.length,
  ];
  const nodes = [
      "Manufacturer",
      "Warehouse",
      "Vehicle",
      "Distribution",
      "Recipient",
    ],
    assets = ["M-01", "W-04", "R-17", "DC-02", "H-09"];
  return (
    <>
      <div className="stats">
        {[Package, TriangleAlert, Siren, ShieldCheck, Truck].map((Icon, j) => (
          <button
            key={j}
            title={
              j === 3
                ? "Share of shipment timelines without missing intervals"
                : "Synthetic daily snapshots · June 5–18"
            }
            onClick={() => go([1, 1, 3, 2, 4][j], j === 1 ? "review" : "")}
            style={
              {
                "--tone": [
                  "var(--blue)",
                  "var(--accent)",
                  "var(--red)",
                  "var(--green)",
                  "#53738e",
                ][j],
              } as React.CSSProperties
            }
          >
            <span>
              <Icon />
              {
                [
                  "Active shipments",
                  "Requires review",
                  "Open incidents",
                  "Evidence complete",
                  "Monitored assets",
                ][j]
              }
            </span>
            <strong>
              {stats[j]}
              {j === 3 ? "%" : ""}
            </strong>
            <div className="spark">
              <ChartContainer config={{}} className="size-full">
                <AreaChart
                  margin={{ top: 3, right: 1, left: 1, bottom: 0 }}
                  data={[...d.snapshots[j], stats[j]].map((v) => ({ v }))}
                >
                  <defs>
                    <linearGradient id={"fill" + j} x1="0" x2="0" y1="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor="var(--tone)"
                        stopOpacity={0.25}
                      />
                      <stop
                        offset="100%"
                        stopColor="var(--tone)"
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <YAxis hide domain={["dataMin - 1", "dataMax"]} />
                  <Area
                    type="monotone"
                    dataKey="v"
                    stroke="var(--tone)"
                    strokeWidth={1.9}
                    fill={`url(#fill${j})`}
                    animationDuration={850}
                  />
                </AreaChart>
              </ChartContainer>
            </div>
          </button>
        ))}
      </div>
      <div className={"grid2 " + (wide ? "wide" : "")}>
        <section className="network">
          <h2>
            Supply chain network
            <button
              title={wide ? "Restore network" : "Expand network"}
              onClick={() => W(!wide)}
            >
              <Maximize2 />
            </button>
          </h2>
          <div className="scroll">
            <div className="route">
              <div className="models">
                <motion.img
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.55 }}
                  src="/network.png"
                  alt="Cold-chain facilities linked by refrigerated transport"
                />
                <div className="track" />
              </div>
              <div className="stages">
                {nodes.map((x, j) => (
                  <motion.button
                    key={x}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.08 * j }}
                    onClick={() => go(4, assets[j])}
                  >
                    <b>{x}</b>
                    <small>
                      <i
                        style={{
                          background:
                            j === 2 ? "var(--accent)" : "var(--green)",
                        }}
                      />
                      {assets[j]}
                    </small>
                  </motion.button>
                ))}
              </div>
            </div>
          </div>
          <button className="incident" onClick={() => go(3, "INC-024")}>
            <TriangleAlert />
            R-17 · Refrigeration failure{" "}
            <b>
              Investigate <ArrowRight />
            </b>
          </button>
        </section>
        <section className="integrity">
          <h2>
            Shipment integrity
            <button title="View shipments" onClick={() => go(1)}>
              <ArrowRight />
            </button>
          </h2>
          <div className="donut">
            <ChartContainer className="size-full" config={{}}>
              <PieChart>
                <Pie
                  data={counts}
                  dataKey="value"
                  innerRadius="72%"
                  outerRadius="99%"
                  startAngle={90}
                  endAngle={-270}
                  paddingAngle={2}
                  animationDuration={800}
                  onClick={(_, j) => go(1, "status" + j)}
                />
              </PieChart>
            </ChartContainer>
            <strong>
              {list.length}
              <small>Shipments</small>
            </strong>
          </div>
          <div className="legend">
            {counts.map(({ name, value, fill }, j) => (
              <button key={name} onClick={() => go(1, "status" + j)}>
                <i style={{ background: fill }} />
                {name}
                <b>{value}</b>
              </button>
            ))}
          </div>
        </section>
      </div>
      <div className="grid2">
        <Attention c={c} />
        <section className="feed">
          <h2>
            Recent activity
            <button onClick={() => A(!all)}>
              {all ? "Show less" : "View all"}
              <ArrowRight />
            </button>
          </h2>
          {d.activity.slice(0, all ? undefined : 5).map((x, j) => {
            const Icon =
              [
                Activity,
                Package,
                ShieldCheck,
                Waypoints,
                Truck,
                ClipboardCheck,
              ][x.n] || Activity;
            return (
              <button key={j} onClick={() => go(x.n, x.i)}>
                <Icon />
                <span>
                  {x.text}
                  <small>
                    {x.actor} · {x.i}
                  </small>
                </span>
                <small title={x.time}>{x.time.slice(11, 16)}</small>
              </button>
            );
          })}
        </section>
      </div>
      <div className="grid2">
        <section className="pad">
          <h2>Evidence quality</h2>
          {[
            "Complete intervals",
            "Missing interval",
            "Duplicate",
            "Constant",
            "Calibration",
          ].map((x, j) => (
            <button key={x} className="row" onClick={() => go(2)}>
              {x}
              <b>
                {
                  list.filter((s) =>
                    j === 0
                      ? !s.incomplete
                      : s.findings.some((f) => f.rule.includes(x)),
                  ).length
                }
              </b>
            </button>
          ))}
        </section>
        <section className="pad">
          <h2>Active incident stream</h2>
          {d.incidents.map((x) => (
            <button key={x.id} className="row" onClick={() => go(3, x.id)}>
              {x.asset} · {x.category}
              <small>{x.start.slice(11, 16)}</small>
            </button>
          ))}
        </section>
      </div>
      <small className="flex items-center gap-2">
        <Clock3 size={14} />
        Last refreshed {stamp.slice(11, 19)} UTC · Synthetic demo records
      </small>
    </>
  );
}
export function Attention({ c }: Props) {
  const rows = alerts(c.d, c.list);
  return (
    <section>
      <h2 className="cap">
        <span>
          Attention required <em>{rows.length}</em>
        </span>
        {!c.p && (
          <button onClick={() => c.go(8)}>
            View all <ArrowRight />
          </button>
        )}
      </h2>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {["Issue", "Reference", "Severity", "Updated", ""].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows
              .slice(0, c.p ? undefined : 5)
              .map(({ id, text, severity, n, time }, j) => {
                const Icon =
                  n === 3
                    ? Siren
                    : text.includes("excursion")
                      ? Thermometer
                      : FileWarning;
                return (
                  <tr
                    key={j}
                    onClick={() => c.go(n, id)}
                    className="cursor-pointer"
                  >
                    <td>
                      <button title="Investigate">
                        <Icon
                          style={{
                            color:
                              severity === "Critical"
                                ? "var(--red)"
                                : "var(--accent)",
                          }}
                        />
                        {text}
                      </button>
                    </td>
                    <td className="font-mono">{id}</td>
                    <td>
                      <span
                        className={
                          "badge " + (severity === "Critical" ? "critical" : "")
                        }
                      >
                        {severity}
                      </span>
                    </td>
                    <td className="muted" title={time}>
                      {time.slice(11, 16)} UTC
                    </td>
                    <td>
                      <ChevronRight />
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
