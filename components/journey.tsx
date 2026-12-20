"use client";
import { useState } from "react";
import {
  Layers,
  ArrowUpRight,
  Radio,
  FileCheck2,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
} from "lucide-react";
import { useFilm } from "./use-film";
const scenes = [
  [
    "Shipment identity",
    "Tracked.",
    "But was it preserved?",
    "A scan puts TH-1001 on a truck from Boston to New York. It can’t tell you whether the vaccine stayed between 2 and 8°C.",
  ],
  [
    "Fragmented evidence",
    "The data exists.",
    "The connection does not.",
    "The warehouse logged a release. The driver signed a handoff. A sensor recorded temperatures. Dispatch assigned a truck. None tells the whole story.",
  ],
  [
    "Digital Thermal Passport",
    "One connected",
    "history.",
    "THAWTRACE links each record to the shipment and the time it was handled. Its Digital Thermal Passport brings those links together.",
  ],
  [
    "Incident simulation",
    "Cooling stops",
    "on R-17.",
    "The refrigeration unit fails for 70 minutes. Logger TL-11 records a spike above the vaccine’s upper limit. Which other shipments were on board?",
  ],
  [
    "Incident intelligence",
    "CASCADE traces",
    "the impact.",
    "CASCADE compares vehicle assignments with the incident window. TH-1001 has readings above its limit. TH-1002 has a gap, so its exposure remains unknown.",
  ],
  [
    "Evidence reconstruction",
    "Not just what happened.",
    "What the evidence can prove.",
    "SENSORTRUST flags suspect readings. The custody ledger checks for changes to handoffs. A forensic report brings the findings and gaps to QA.",
  ],
];
type Evidence = {
  impacts: { id: string; kind: number; label: string; detail: string }[];
  window: string;
  temps: number[];
  custody: string[];
  source: string;
  files: number;
};
function Art({ data, scene = -1 }: { data: Evidence; scene?: number }) {
  const all = scene === -1;
  return (
    <div className="graph">
      {(all || scene < 3) && (
        <div className="network">
          {scene !== 0 && (
            <>
              <svg
                className="wires"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden
              >
                {[
                  [15, 18],
                  [85, 18],
                  [15, 82],
                  [85, 82],
                ].map(([x, y], i) => (
                  <line key={i} x1={x} y1={y} x2="50" y2="50" pathLength="1" />
                ))}
              </svg>
              {[
                "Release · M-01",
                "Vehicle · R-17",
                "Logger · TL-11",
                "Custody · 08:00",
              ].map((l, i) => (
                <div className={"source n" + i} key={l}>
                  {i < 2 ? (
                    <img src={`/node${i * 2}.webp`} alt="" />
                  ) : i === 2 ? (
                    <Radio />
                  ) : (
                    <FileCheck2 />
                  )}
                  {l}
                </div>
              ))}
            </>
          )}
          <div className="parcel">
            <img src="/case.webp" alt="Vaccine shipment" />
            <strong>TH-1001 · BT-721</strong>
          </div>
          <div className="passport">
            <Layers size={18} />
            THAWTRACE
          </div>
        </div>
      )}
      {(all || scene === 3 || scene === 4) && (
        <>
          <div className="vehicle">
            <img src="/rig.webp" alt="Refrigerated vehicle" />
            <strong>R-17</strong>
          </div>
          {scene !== 4 && (
            <div className="warning">
              <AlertTriangle />
              INC-024 · {Math.max(...data.temps).toFixed(1)}°C peak
              <small>{data.window}</small>
            </div>
          )}
        </>
      )}
      {(all || scene === 4) && (
        <div className="branches">
          <svg
            className="wires"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden
          >
            {data.impacts.map(
              (r, i) =>
                r.kind !== 3 && (
                  <path
                    key={r.id}
                    pathLength="1"
                    data-kind={r.kind}
                    d={`M 25 50 C 38 50 30 ${10 + 20 * i} 44 ${10 + 20 * i}`}
                  />
                ),
            )}
          </svg>
          {data.impacts.map((r) => (
            <div className="result" data-kind={r.kind} key={r.id}>
              <strong>{r.id}</strong> {r.label}
              <small>{r.detail}</small>
            </div>
          ))}
        </div>
      )}
      {(all || scene === 5) && (
        <div className="report">
          <h3>
            <FileCheck2 />
            Forensic report
          </h3>
          <strong>TH-1001 / {data.source}</strong>
          <svg
            viewBox="0 0 360 64"
            role="img"
            aria-label={`Temperature from 08:00 to 14:00 UTC, peak ${Math.max(...data.temps).toFixed(1)} degrees Celsius`}
          >
            <rect
              x="135"
              width="70"
              height="64"
              opacity=".12"
              fill="currentColor"
            />
            <line
              x2="360"
              y1="24"
              y2="24"
              stroke="currentColor"
              strokeDasharray="4 4"
            />
            <polyline
              pathLength="1"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              points={data.temps
                .map((t, i) => `${5 * i},${64 - 5 * t}`)
                .join(" ")}
            />
          </svg>
          {[
            "SENSORTRUST · Above 8°C",
            `INC-024 · ${data.window}`,
            ...data.custody,
            `Original files: ${data.files} · Pending QA`,
          ].map((row) => (
            <div key={row}>{row}</div>
          ))}
        </div>
      )}
    </div>
  );
}
export function Journey({ evidence }: { evidence: Evidence }) {
  const [step, setStep] = useState(0);
  useFilm(setStep);
  function jump(i: number) {
    document
      .getElementById("frame" + i)
      ?.scrollIntoView({ behavior: "smooth" });
  }
  return (
    <section id="product">
      <div className="stageFilm wrap">
        <div className="script">
          <div className="steps">
            {scenes.map(([title], i) => (
              <button
                key={title}
                aria-label={title}
                aria-current={step === i ? "step" : undefined}
                onClick={() => jump(i)}
              />
            ))}
          </div>
          <div className="frames">
            {scenes.map(([label, a, b, p], i) => (
              <article key={label} className={"frame f" + i}>
                <div className="caption">
                  0{i + 1} / {label}
                </div>
                <h2>
                  {[a, b].map((line) => (
                    <b key={line}>
                      {line.split(" ").map((w) => (
                        <em key={w}>{w} </em>
                      ))}
                    </b>
                  ))}
                </h2>
                <p>{p}</p>
                <div className="compact">
                  <Art data={evidence} scene={i} />
                  {i >= 4 && <Explore step={i} />}
                </div>
              </article>
            ))}
          </div>
          <div className="controls">
            <button
              disabled={!step}
              aria-label="Previous scene"
              onClick={() => jump(step - 1)}
            >
              <ChevronLeft />
            </button>
            <button
              disabled={step === 5}
              aria-label="Next scene"
              onClick={() => jump(step + 1)}
            >
              <ChevronRight />
            </button>
            {step >= 4 && <Explore step={step} />}
          </div>
        </div>
        <Art data={evidence} />
      </div>
      {scenes.map(([l], i) => (
        <div
          key={l}
          id={"frame" + i}
          className="anchor"
          style={{
            top: `${((i === 5 ? 5.63 : i === 4 ? 4.66 : i + 0.42) * 100) / 7}%`,
          }}
        >
          {i === 4 && <div id="cascade" />}
        </div>
      ))}
    </section>
  );
}
function Explore({ step }: { step: number }) {
  return (
    <a href={step === 4 ? "/app/incidents/INC-024" : "/app/reports"}>
      {step === 4 ? "Explore incident" : "Open reports"}{" "}
      <ArrowUpRight size={16} />
    </a>
  );
}
