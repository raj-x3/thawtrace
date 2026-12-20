import { useState } from "react";
import { Context, cascade, dt, statuses } from "@/lib/core";
import { Plus, Download, ArrowUpDown } from "lucide-react";
import { Editor } from "./editor";
import { Cascade } from "./cascade";
import { Shipment, Ledger } from "./shipment";
import { Report, csv } from "./documents";
export function Records({ c }: { c: Context }) {
  const { id, p, go, d, list } = c,
    [kind, K] = useState(""),
    [q, Q] = useState(""),
    [page, P] = useState(0),
    [sort, S] = useState(0),
    [filters, F] = useState<Record<string, string>>({
      Status:
        id === "review"
          ? "Needs review"
          : id.startsWith("status")
            ? statuses[+id.slice(6)]
            : "",
    }),
    [more, M] = useState(false);
  const s = list.find((x) => x.id === id),
    x = d.incidents.find((x) => x.id === id),
    a = d.assets.find((x) => x.id === id),
    pr = d.profiles.find((x) => x.id === id),
    related = list.filter(
      (y) =>
        y.device === id ||
        y.assignments.some((b) => b.asset === id) ||
        d.events.some((e) => e.ship === y.id && e.asset === id),
    ),
    label = [
      "",
      "Shipment",
      "",
      "Incident",
      "Asset",
      "Report",
      "Product profile",
    ][p];
  if (kind) return <Editor kind={kind} c={c} close={() => K("")} />;
  const filter = (name: string, options?: string[]) => {
    const props = {
      value: filters[name] || "",
      onChange: (e: { target: { value: string } }) => {
        P(0);
        F({ ...filters, [name]: e.target.value });
      },
      "aria-label": name,
    };
    return options ? (
      <select {...props}>
        <option value="">All · {name}</option>
        {Array.from(new Set(options)).map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    ) : (
      <label>
        {name}
        <input type="date" {...props} />
      </label>
    );
  };
  const ships = list.filter(
    (y) =>
      (!filters.Status ||
        (filters.Status === "Needs review"
          ? y.status !== 0
          : filters.Status === statuses[y.status])) &&
      (!filters.Product || filters.Product === y.profile.name) &&
      (!filters.Batch || filters.Batch === y.batch) &&
      (!filters.Asset || filters.Asset === y.asset) &&
      (!filters.From || y.start.slice(0, 10) >= filters.From) &&
      (!filters.Until || y.start.slice(0, 10) <= filters.Until) &&
      (!filters.Evidence ||
        (filters.Evidence === "Available") === !!y.data.length),
  );
  const cols =
    p === 1
      ? [
          "Shipment",
          "Product",
          "Batch",
          "Origin",
          "Destination",
          "Asset",
          "Integrity",
          "Review",
          "Last evidence",
          "Passport",
        ]
      : p === 3
        ? [
            "Incident",
            "Asset",
            "Category",
            "Severity",
            "Start",
            "End",
            "Affected",
            "Status",
          ]
        : p === 4
          ? [
              "Asset",
              "Type",
              "Organisation",
              "Status",
              "Assignments",
              "Last event",
              "Incidents",
            ]
          : p === 5
            ? ["Shipment", "Product", "Batch", "Integrity", "Action"]
            : [
                "Profile",
                "Name",
                "Category",
                "Range",
                "Sampling",
                "Version",
                "Approval",
              ];
  const data =
    p === 1
      ? ships.map((y) => [
          y.id,
          y.profile.name,
          y.batch,
          y.origin,
          y.destination,
          y.asset,
          statuses[y.status],
          y.review,
          dt(y.data.at(-1)?.time || ""),
          "Open QR",
        ])
      : p === 3
        ? d.incidents
            .filter((v) => !filters.Severity || v.severity === filters.Severity)
            .map((v) => [
              v.id,
              v.asset,
              v.category,
              v.severity,
              dt(v.start),
              dt(v.end),
              String(list.filter((y) => cascade(y, v).kind < 2).length),
              "Open",
            ])
        : p === 4
          ? d.assets.map((v) => [
              v.id,
              v.type,
              "Northstar Biologistics",
              "Monitored",
              String(
                list.filter(
                  (y) =>
                    y.device === v.id ||
                    y.assignments.some((b) => b.asset === v.id),
                ).length,
              ),
              dt(d.events.filter((e) => e.asset === v.id).at(-1)?.time || ""),
              String(d.incidents.filter((z) => z.asset === v.id).length),
            ])
          : p === 5
            ? list.map((y) => [
                y.id,
                y.profile.name,
                y.batch,
                statuses[y.status],
                "Generate report",
              ])
            : d.profiles.map((v) => [
                v.id,
                v.name,
                v.category,
                `${v.min}–${v.max}°C`,
                v.interval + " min",
                "v" + v.version,
                "Demo only",
              ]);
  const rows = data
    .filter((r) => r.join(" ").toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) =>
      sort
        ? Math.sign(sort) *
          a[Math.abs(sort) - 1].localeCompare(
            b[Math.abs(sort) - 1],
            undefined,
            { numeric: true },
          )
        : 0,
    );
  const detail = p === 3 ? x : p === 4 ? a : p === 6 ? pr : s;
  const action = (name: string) => (
    <button className="primary" onClick={() => K(name)}>
      <Plus />
      {name === label ? (detail ? "Edit " : "Create ") : ""}
      {name}
    </button>
  );
  return (
    <>
      <div className="tools mb-4">
        {detail ? (
          <button className="btn" onClick={() => go(p)}>
            ← All records
          </button>
        ) : (
          <>
            <input
              placeholder={"Search " + label.toLowerCase() + "s"}
              value={q}
              onChange={(e) => {
                P(0);
                Q(e.target.value);
              }}
            />
            {p === 1 && (
              <>
                {filter("Status", ["Needs review", ...statuses])}
                <button className="btn" onClick={() => M(!more)}>
                  Filters
                </button>
              </>
            )}
            {p === 3 &&
              filter("Severity", ["Critical", "Warning", "Informational"])}
            <button className="btn" onClick={() => csv(label, [cols, ...rows])}>
              <Download />
              Export
            </button>
          </>
        )}
        {p !== 5 &&
          (p !== 6 || !c.role) &&
          (!detail || [1, 6].includes(p)) &&
          action(label)}
        {p === 4 && (
          <>
            {action("Assign asset")}
            {action("Record handoff")}
          </>
        )}
      </div>
      {p === 1 && more && (
        <div className="tools mb-4">
          {filter(
            "Product",
            list.map((y) => y.profile.name),
          )}
          {filter(
            "Batch",
            list.map((y) => y.batch),
          )}
          {filter(
            "Asset",
            list.map((y) => y.asset),
          )}
          {filter("Evidence", ["Available", "Missing"])}
          {filter("From")}
          {filter("Until")}
          <button
            onClick={() => {
              F({});
              P(0);
            }}
          >
            Clear
          </button>
        </div>
      )}
      {!detail ? (
        <section>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {cols.map((v, j) => (
                    <th key={j}>
                      <button onClick={() => S(sort === j + 1 ? -sort : j + 1)}>
                        {v}
                        <ArrowUpDown size={13} />
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(page * 10, page * 10 + 10).map((r) => (
                  <tr
                    key={r[0]}
                    className="cursor-pointer"
                    onClick={() => go(p, r[0])}
                  >
                    {r.map((v, j) => (
                      <td key={j}>
                        {!j || v === "Generate report" ? (
                          <button
                            className="link"
                            onClick={(e) => {
                              e.stopPropagation();
                              go(p, r[0]);
                            }}
                          >
                            {v}
                          </button>
                        ) : v === "Open QR" ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              go(9, r[0]);
                            }}
                          >
                            {v}
                          </button>
                        ) : (
                          v
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="tools p-4">
            <span className="mr-auto">
              {rows.length} records · Page {page + 1}
            </span>
            <button disabled={!page} onClick={() => P(page - 1)}>
              Previous
            </button>
            <button
              disabled={(page + 1) * 10 >= rows.length}
              onClick={() => P(page + 1)}
            >
              Next
            </button>
          </div>
        </section>
      ) : p === 1 && s ? (
        <Shipment c={c} s={s} />
      ) : p === 3 && x ? (
        <Cascade c={c} x={x} />
      ) : p === 5 && s ? (
        <Report c={c} s={s} />
      ) : p === 6 && pr ? (
        <section className="pad">
          <h2>
            {pr.name} · v{pr.version}
          </h2>
          <p>
            {pr.min}–{pr.max}°C · sample every {pr.interval} min · excursion
            limit {pr.limit ?? "unspecified"} · {pr.source}
          </p>
          <p>
            {pr.actor} · effective {dt(pr.effective)} · {pr.notes}
          </p>
          <p>
            Editing recalculates demo assessments with the new profile version.
          </p>
          {list
            .filter((y) => y.product === id)
            .map((y) => (
              <button className="row" key={y.id} onClick={() => go(1, y.id)}>
                {y.id} · {statuses[y.status]}
              </button>
            ))}
        </section>
      ) : (
        a && (
          <section className="pad">
            <h2>
              {a.id} · {a.type}
            </h2>
            <p>Northstar Biologistics · Monitored</p>
            {d.incidents
              .filter((v) => v.asset === id)
              .map((v) => (
                <button key={v.id} className="link" onClick={() => go(3, v.id)}>
                  {v.id} · {v.category}
                </button>
              ))}
            <h2>Linked shipments</h2>
            {!related.length && <p>No shipment records</p>}
            {related.map((y) => (
              <button className="row" key={y.id} onClick={() => go(1, y.id)}>
                {y.id} · {y.device}
                <small>
                  {y.assignments
                    .map((b) => `${b.asset}: ${dt(b.start)} – ${dt(b.end)}`)
                    .join(" / ")}
                </small>
              </button>
            ))}
          </section>
        )
      )}
      {p === 4 && (
        <section className="pad mt-4">
          <Ledger c={c} asset={id} />
        </section>
      )}
    </>
  );
}
