import { useState } from "react";
import useSWR from "swr";
import QR from "qrcode";
import Papa from "papaparse";
import {
  Context,
  Result,
  dt,
  now,
  statuses,
  cascade,
  digest,
  verify,
} from "@/lib/core";
import { Timeline } from "./shipment";
export function download(name: string, data: Blob | string) {
  const a = document.createElement("a");
  a.href = typeof data === "string" ? data : URL.createObjectURL(data);
  a.download = name;
  a.click();
  if (typeof data !== "string")
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export function csv(name: string, rows: string[][]) {
  download(
    name + ".csv",
    new Blob([Papa.unparse(rows, { escapeFormulae: true })], {
      type: "text/csv",
    }),
  );
}
const disclaimer =
  "Synthetic demonstration data. Recorded evidence is not proof of product safety. Qualified QA review required.";
const tokenFor = (s: Result) => digest(s.id + ":passport").slice(0, 24);
export function Passport({
  c,
  selector,
  token,
}: {
  c: Context;
  selector: React.ReactNode;
  token: string;
}) {
  const s = c.list.find((y) => (token ? tokenFor(y) === token : y.id === c.id)),
    url = s ? location.origin + location.pathname + "#pass:" + tokenFor(s) : "",
    { data, error } = useSWR(url, () =>
      QR.toDataURL(url, { width: 440, margin: 2 }),
    ),
    [copied, C] = useState("Copy link");
  if (!s)
    return (
      <main>
        Passport not found in this browser. Custom demo records stay on the
        original device. <button onClick={() => c.go(0)}>Return</button>
      </main>
    );
  return (
    <main style={{ maxWidth: 880 }}>
      <section className="pad">
        <h2>
          THAWTRACE <span className="demo">Simulated access · demo data</span>
        </h2>
        <h1>Digital Thermal Passport</h1>
        <p>
          {tokenFor(s)} · {dt(now())}
        </p>
        <div className="grid2">
          <div className="pad">
            <h2>
              {s.id} · {s.profile.name}
            </h2>
            <p>
              {s.batch} · Profile v{s.profile.version} · {s.profile.min}–
              {s.profile.max}°C
            </p>
            <h2>
              {s.origin} → {s.destination}
            </h2>
            <p>
              {dt(s.start)} – {dt(s.end)}
            </p>
            <span className="badge">{statuses[s.status]}</span>
            <p>
              {s.data.length} unique readings ·{" "}
              {s.incomplete ? "Incomplete" : "No gaps detected"}
            </p>
            <p>
              {Array.from(new Set(s.findings.map((f) => f.rule))).join(", ") ||
                "No flagged exceptions"}
            </p>
            <p>
              {c.d.events.filter((e) => e.ship === s.id).length} custody events
              · Investigations:{" "}
              {c.d.incidents
                .filter((x) => cascade(s, x).kind < 2)
                .map((x) => x.id)
                .join(", ") || "None linked"}
            </p>
          </div>
          {data ? (
            <img alt="Passport QR code" width={220} src={data} />
          ) : error ? (
            "Cannot encode QR"
          ) : (
            "Generating QR…"
          )}
        </div>
        <p>{disclaimer} Local changes are visible only on this device.</p>
        <div className="tools">
          <button
            className="btn"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                C("Copied");
              } catch {
                prompt("Copy passport URL", url);
              }
            }}
          >
            {copied}
          </button>
          <button
            className="btn"
            disabled={!data}
            onClick={() => data && download(s.id + ".png", data)}
          >
            Download QR
          </button>
          <button className="primary" onClick={() => print()}>
            Print passport
          </button>
          {!token &&
            (c.role === 3 ? (
              selector
            ) : (
              <button onClick={() => c.go(1, s.id)}>Open shipment</button>
            ))}
        </div>
      </section>
    </main>
  );
}
export function Report({ s, c }: { s: Result; c: Context }) {
  const [notes, N] = useState(""),
    [time] = useState(now),
    { d } = c,
    ref = "REP-" + s.id + "-" + Date.parse(time),
    custody = d.events.filter((e) => e.ship === s.id),
    files = d.files
      .filter((f) => f.ship === s.id)
      .map(({ file, ...f }) => ({ ...f, size: file.size, mime: file.type })),
    investigations = d.incidents
      .filter((x) => cascade(s, x).kind < 2)
      .map((x) => ({
        ...x,
        relations: c.list
          .map((y) => cascade(y, x))
          .filter((r) => r.kind < 2)
          .map(({ s, ...r }) => ({ ...r, shipment: s.id })),
      })),
    activity = d.activity.filter(
      (a) => a.i === s.id || investigations.some((x) => x.id === a.i),
    ),
    manifest = {
      ref,
      time,
      shipment: s,
      custody,
      verification: verify(custody),
      files,
      investigations,
      activity,
      notes,
      disclaimer,
    };
  async function pdf() {
    try {
      const { jsPDF } = await import("jspdf"),
        doc = new jsPDF();
      let y = 0;
      function head() {
        doc.setFillColor(21, 35, 55).rect(0, 0, 210, 23, "F");
        doc
          .setTextColor(255)
          .setFontSize(14)
          .text("THAWTRACE    /    FORENSIC REPORT", 16, 14);
        doc.setFontSize(9).text("DEMO DATA", 171, 14);
        y = 33;
      }
      head();
      function line(text: string, title = false) {
        doc.setFontSize(title ? 13 : 9);
        for (const piece of doc.splitTextToSize(
          text.replaceAll("→", "to").replaceAll("—", "-"),
          175,
        )) {
          if (y > 278) {
            doc.addPage();
            head();
          }
          doc.setTextColor(title ? "#24445b" : "#354157").text(piece, 16, y);
          y += title ? 8 : 5;
        }
      }
      line(ref, true);
      line(dt(time));
      line(disclaimer);
      line(`${s.id}  /  ${s.profile.name}  /  ${s.batch}`, true);
      line(
        `${s.origin} to ${s.destination} | ${s.device} | ${s.asset} | ${s.review}`,
      );
      line(
        `Profile v${s.profile.version}: ${s.profile.min} to ${s.profile.max} C | ${statuses[s.status]}`,
      );
      line("Reviewer notes (unverified): " + (notes || "None"));
      line("CASCADE analysis", true);
      if (!investigations.length) line("No associated incident recorded");
      for (const x of investigations) {
        line(`${x.id} | ${x.category} | ${dt(x.start)} to ${dt(x.end)}`);
        x.relations.forEach((r) =>
          line(`${r.shipment}: ${r.label} | ${r.reason} | ${r.evidence}`),
        );
      }
      line("SensorTrust findings", true);
      line(`${s.findings.length} flags | ${s.data.length} unique timestamps`);
      s.findings.forEach((f) =>
        line(`${dt(f.time)} | ${f.rule} | ${f.detail} | ${f.action}`),
      );
      line("Custody / " + verify(custody), true);
      custody.forEach((e) =>
        line(`${dt(e.time)} | ${e.from} to ${e.to} | ${e.asset} | ${e.hash}`),
      );
      line("Original evidence / SHA-256", true);
      if (!files.length) line("No original file uploaded");
      files.forEach((f) => line(f.name + " | " + f.hash));
      line("Investigation activity", true);
      activity.forEach((a) => line(`${dt(a.time)} | ${a.actor}: ${a.text}`));
      line("Temperature timeline / UTC / Celsius", true);
      for (let j = 0; j < s.data.length; j += 5)
        line(
          s.data
            .slice(j, j + 5)
            .map((r) => `${r.time.slice(5, 16)}  ${r.temp}`)
            .join("   |   "),
        );
      doc.save(ref + ".pdf");
      await c.save({}, "Report generated", 5, s.id, {
        message: `Forensic PDF downloaded: ${ref}.pdf`,
        navigate: false,
      });
    } catch {
      c.notify("PDF generation failed. Try JSON export.");
    }
  }
  return (
    <section className="pad">
      <h2>THAWTRACE / Forensic report</h2>
      <p>
        {ref} · {dt(time)}
      </p>
      <h2>
        {s.profile.name} · {s.batch} · {statuses[s.status]}
      </h2>
      <Timeline s={s} c={c} />
      <p>
        {s.findings.length} findings · {custody.length} custody events ·{" "}
        {investigations.length} linked incidents
      </p>
      <label>
        Reviewer notes
        <textarea value={notes} onChange={(e) => N(e.target.value)} />
      </label>
      <p>{disclaimer}</p>
      <div className="tools">
        <button className="primary" onClick={pdf}>
          Download PDF
        </button>
        <button
          className="btn"
          onClick={() =>
            download(
              ref + ".json",
              new Blob([JSON.stringify(manifest, null, 2)], {
                type: "application/json",
              }),
            )
          }
        >
          JSON manifest
        </button>
        <button
          className="btn"
          onClick={() =>
            csv(ref, [
              ["timestamp", "temperature", "device_id", "source"],
              ...s.readings.map((r) => [
                r.time,
                String(r.temp),
                s.device,
                r.source,
              ]),
            ])
          }
        >
          Temperature CSV
        </button>
      </div>
    </section>
  );
}
