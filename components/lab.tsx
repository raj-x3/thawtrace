import { useMemo, useState } from "react";
import Papa from "papaparse";
import { UploadCloud } from "lucide-react";
import { Context, digest, now, reading, Reading, statuses } from "@/lib/core";
const aliases = [
  ["timestamp", "recorded_at", "date_time", "time"],
  ["temperature", "temp_c", "reading", "temp"],
  ["device_id", "logger_id", "sensor_id", "device"],
  ["sequence", "sequence_number", "seq"],
  ["received_at", "received"],
];
type Row = Record<string, unknown>;
export function Lab({ c }: { c: Context }) {
  const { list, d, save } = c,
    [file, F] = useState<File>(),
    [hash, H] = useState(""),
    [rows, R] = useState<Row[]>([]),
    [map, M] = useState<string[]>([]),
    [id, I] = useState(c.id || list[0].id),
    [error, E] = useState(""),
    s = list.find((x) => x.id === id) || list[0];
  async function inspect(f?: File) {
    if (!f) return;
    E("");
    R([]);
    F(undefined);
    try {
      if (
        f.size > 10485760 ||
        !/\.(json|csv)$/i.test(f.name) ||
        ![
          "",
          "application/json",
          "text/csv",
          "text/plain",
          "application/vnd.ms-excel",
        ].includes(f.type)
      )
        throw Error("Choose a CSV or JSON file up to 10 MB.");
      const bytes = new Uint8Array(await f.arrayBuffer()),
        str = new TextDecoder("utf8", { fatal: true }).decode(bytes);
      let data: Row[];
      if (/json$/i.test(f.name)) {
        const obj = JSON.parse(str);
        data = Array.isArray(obj) ? obj : obj.readings;
      } else {
        const res = Papa.parse<Row>(str, {
          header: true,
          skipEmptyLines: "greedy",
        });
        if (res.errors.length)
          throw Error(
            `${res.errors.length} parsing errors: ${res.errors[0].message}. File not imported.`,
          );
        data = res.data;
      }
      if (
        !Array.isArray(data) ||
        !data.length ||
        data.length > 50000 ||
        data.some((x) => !x || typeof x !== "object" || Array.isArray(x))
      )
        throw Error("Expected 1–50,000 row objects");
      M(
        aliases.map(
          (names) =>
            Object.keys(data[0]).find((k) =>
              names.includes(k.trim().toLowerCase()),
            ) || "",
        ),
      );
      F(f);
      H(digest(bytes));
      R(data);
    } catch (e) {
      E(e instanceof Error ? e.message : "Unreadable file");
    }
  }
  const { good, summary } = useMemo(() => {
    const good: Reading[] = [],
      seen = new Set(s.readings.map((r) => r.time));
    let dup = 0,
      incomplete = 0,
      mismatch = 0,
      badTime = 0,
      badVal = 0;
    for (const row of rows) {
      const [time, temp, device, seq, received] = map.map((k) =>
        String(row[k] ?? "").trim(),
      );
      if (!time || !temp || !device) {
        incomplete++;
        continue;
      }
      if (device !== s.device) {
        mismatch++;
        continue;
      }
      if (
        !Number.isFinite(Date.parse(time)) ||
        !/(Z|[+-]\d\d:\d\d)$/i.test(time)
      ) {
        badTime++;
        continue;
      }
      const r = reading.safeParse({
        time: new Date(time).toISOString(),
        temp: Number(temp),
        seq,
        received: received || undefined,
        source: hash,
      });
      if (!r.success) {
        badVal++;
        continue;
      }
      if (seen.has(r.data.time)) dup++;
      seen.add(r.data.time);
      good.push(r.data);
    }
    const reasons = [
      incomplete && `${incomplete} incomplete`,
      mismatch && `${mismatch} device mismatch (expected ${s.device})`,
      badTime && `${badTime} invalid timestamp/timezone`,
      badVal && `${badVal} invalid value`,
    ]
      .filter(Boolean)
      .join(", ");
    return {
      good,
      summary: `${good.length} valid (${dup} duplicate timestamps retained for audit) · ${rows.length - good.length} rejected${reasons ? ` (${reasons})` : ""}`,
    };
  }, [rows, map, s, hash]);
  return (
    <>
      <section className="pad">
        <label
          className="cursor-pointer items-center rounded-xl border-2 border-dashed border-border py-8"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            inspect(e.dataTransfer.files[0]);
          }}
        >
          <UploadCloud />
          <b>Drop a CSV or JSON logger export here</b>10 MB maximum · 50,000
          records · synthetic data only
          <input
            type="file"
            accept=".csv,.json"
            onChange={(e) => {
              inspect(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        <p>
          Use timestamp (ISO with offset), temperature (°C) and device_id. JSON
          accepts a row array or a readings array.
        </p>
        <a className="link" href="/sample.csv" download>
          Download sample CSV for logger TL-35
        </a>
        {error && <p role="alert">{error}</p>}
        {file && (
          <>
            <h2>
              {file.name} · {rows.length} rows
            </h2>
            <code>SHA-256 {hash}</code>
            <div className="fields">
              {aliases.map(([name], j) => (
                <label key={name}>
                  {name}
                  {j > 2 ? " (optional)" : ""}
                  <select
                    value={map[j]}
                    onChange={(e) =>
                      M(map.map((v, i) => (i === j ? e.target.value : v)))
                    }
                  >
                    <option value="">Not mapped</option>
                    {Object.keys(rows[0]).map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
              ))}
              <label>
                Shipment / sensor
                <select value={id} onChange={(e) => I(e.target.value)}>
                  {list.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.id} · {x.device}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {aliases.map(([name], i) => (
                      <th key={name}>
                        {name}
                        <br />
                        <small>{map[i] || "unmapped"}</small>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 5).map((r, j) => (
                    <tr key={j}>
                      {map.map((m, i) => (
                        <td key={i}>{String(r[m] ?? "—")}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              {summary}. Device must match {s.device}.
            </p>
            <button
              disabled={!good.length}
              className="primary"
              onClick={() =>
                save(
                  {
                    ships: d.ships.map((x) =>
                      x.id === s.id
                        ? { ...x, readings: [...x.readings, ...good] }
                        : x,
                    ),
                    files: [
                      ...d.files,
                      {
                        id: crypto.randomUUID(),
                        file,
                        name: file.name,
                        hash,
                        actor: ["QA", "Operations", "Operator"][c.role],
                        ship: s.id,
                        device: s.device,
                        time: now(),
                        summary,
                      },
                    ],
                  },
                  "Evidence imported",
                  1,
                  s.id,
                  {
                    tab: "Evidence",
                    message: `Imported ${good.length} readings into ${s.id} and ran SensorTrust`,
                  },
                )
              }
            >
              Import {good.length} readings & run SensorTrust
            </button>
          </>
        )}
      </section>
      <section className="pad mt-5">
        <h2>SensorTrust · Recorded datasets</h2>
        <p>Quality checks do not establish the truth of a measurement.</p>
        {list.map((x) => (
          <button
            key={x.id}
            className="row"
            onClick={() => c.go(1, x.id, "Evidence")}
          >
            {x.id} · {x.device}
            <small>
              {statuses[x.status]} · {x.findings.length} findings
            </small>
          </button>
        ))}
      </section>
    </>
  );
}
