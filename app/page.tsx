import { ArrowUpRight, Plus, Layers } from "lucide-react";
import { Journey } from "@/components/journey";
import { Intro } from "@/components/freight";
import { seed, cascade, analyze } from "@/lib/core";
import "./landing.css";
import "./freight.css";

const guides = [
  [
    "Digital Thermal Passport",
    "Open a shipment and select Thermal Passport to review the batch, product limits and temperature history together. The demo passport is local to this browser.",
    "shipments/TH-1001",
  ],
  [
    "SENSORTRUST",
    "Import a CSV or JSON logger export in Evidence Lab. Check for missing intervals, flat readings, duplicates and clock discrepancies before interpreting a temperature spike.",
    "evidence",
  ],
  [
    "CASCADE Incident Intelligence",
    "Select INC-024 to compare each assignment with the refrigeration failure window. A shared vehicle alone does not establish exposure.",
    "incidents/INC-024",
  ],
  [
    "Chain-of-Custody Verification",
    "Review handoffs and verify the hash links between records. A broken link flags a change. An intact chain does not prove the original entry was accurate.",
    "assets",
  ],
  [
    "Forensic Investigation Reports",
    "Choose a shipment to generate a report for QA review. Use the evidence manifest to trace findings back to the original records.",
    "reports",
  ],
];
export default function Home() {
  const db = seed(),
    incident = db.incidents[0],
    ship = db.ships[0];
  const clock = (time: string) => time.slice(11, 16);
  const impacts = db.ships.slice(0, 5).map((s) => {
    const r = cascade(analyze(s, db), incident);
    return {
      id: s.id,
      kind: r.kind,
      label: r.label,
      detail:
        r.kind === 0
          ? r.evidence.includes("incomplete")
            ? "70 min · data gap"
            : r.reason.split("intersection ")[1] +
              " · " +
              r.evidence.split(" · ")[0]
          : [
              "",
              "Unverified end",
              `Starts ${clock(s.start)}`,
              "No R-17 record",
            ][r.kind],
    };
  });
  const evidence = {
    impacts,
    window: `${clock(incident.start)} – ${clock(incident.end)} UTC`,
    temps: ship.readings.map((r) => r.temp),
    custody: db.events
      .filter((e) => e.ship === ship.id)
      .map((e) => `${clock(e.time)} ${e.type} · ${e.asset}`),
    source: ship.readings[0].source,
    files: db.files.length,
  };
  return (
    <main className="landing">
      <Intro temps={evidence.temps} />
      <Journey evidence={evidence} />
      <section id="technology" className="wrap info">
        <h2>
          Built for AWS<span>.</span>
        </h2>
        <div>
          <p>
            The AWS adapter routes authenticated requests through API Gateway to
            Lambda. DynamoDB holds shipment records, S3 stores original files,
            and SNS delivers incident alerts.
          </p>
          <p>The demo runs separately in your browser with synthetic data.</p>
        </div>
      </section>
      <section id="documentation" className="wrap info">
        <h2>
          Documentation<span>.</span>
        </h2>
        <div>
          {guides.map(([title, text, path]) => (
            <details key={title}>
              <summary>
                {title}
                <Plus size={18} />
              </summary>
              <p>{text}</p>
              <a href={"/app/" + path}>
                Open in demo <ArrowUpRight size={17} />
              </a>
            </details>
          ))}
        </div>
      </section>
      <footer>
        <div className="wrap">
          <div className="screen">
            <img
              loading="lazy"
              src="/console.png"
              width="1440"
              height="940"
              alt="THAWTRACE demo Command Center showing shipment integrity and the R-17 incident"
            />
          </div>
          <p className="caption">THAWTRACE / Make its integrity verifiable.</p>
          <h2>
            Trace your first shipment<span>.</span>
          </h2>
          <a className="action" href="/app">
            Launch Console <ArrowUpRight size={19} />
          </a>
          <div className="end">
            <a className="mark" href="#top">
              <Layers />
              THAWTRACE
            </a>
            <a href="#top">Back to top</a>
          </div>
        </div>
      </footer>
    </main>
  );
}
