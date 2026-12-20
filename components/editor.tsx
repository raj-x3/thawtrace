import { useState } from "react";
import {
  Context,
  assignment,
  shipment,
  incident,
  profile,
  at,
  link,
  now,
} from "@/lib/core";
export function Editor({
  c,
  kind,
  close,
  defaultShip,
  stay,
}: {
  c: Context;
  kind: string;
  close: () => void;
  defaultShip?: string;
  stay?: boolean;
}) {
  const { d, list, save, id } = c,
    [error, E] = useState(""),
    s = d.ships.find((x) => x.id === (defaultShip || id)),
    pr = d.profiles.find((x) => x.id === id),
    assets = d.assets.map((a) => a.id),
    a = assets.includes(id) ? id : "R-17";
  const nextNum = (ids: string[], prefix: string, fallback: number) =>
    ids.reduce((max, x) => {
      const m = x.match(new RegExp(`^${prefix}(\\d+)$`));
      return m ? Math.max(max, Number(m[1]) + 1) : max;
    }, fallback);
  const nextShipId = `TH-${nextNum(
    d.ships.map((x) => x.id),
    "TH-",
    1001 + list.length,
  )}`;
  const nextDeviceId = `TL-${nextNum(
    d.ships.map((x) => x.device),
    "TL-",
    11 + list.length,
  )}`;
  const nextIncidentId = `INC-${String(
    nextNum(
      d.incidents.map((x) => x.id),
      "INC-",
      23 + d.incidents.length,
    ),
  ).padStart(3, "0")}`;
  function field(
    name: string,
    label: string,
    value: string | number = "",
    type: string | string[] = "text",
    required = true,
    locked = false,
  ) {
    const props = {
      name,
      required,
      defaultValue:
        type === "datetime-local" ? String(value).slice(0, 16) : value,
    };
    return (
      <label>
        {label}
        {Array.isArray(type) ? (
          <select {...props}>
            {type.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ) : (
          <input
            {...props}
            readOnly={locked}
            maxLength={150}
            type={type}
            step="any"
          />
        )}
      </label>
    );
  }
  const asset = field(
      "asset",
      "Asset",
      s?.assignments.at(-1)?.asset || a,
      assets,
    ),
    ship = field(
      "ship",
      "Shipment",
      s?.id || list[0].id,
      list.map((x) => x.id),
    ),
    dates = (
      <>
        {field("start", "Start · UTC", s?.start || at(0), "datetime-local")}
        {field(
          "end",
          kind === "Shipment"
            ? "Expected arrival · UTC"
            : "End · UTC (optional)",
          s?.end || at(360),
          "datetime-local",
          kind === "Shipment",
        )}
      </>
    ),
    notes = field("notes", "Notes", pr?.notes || s?.notes, "text", false);
  return (
    <section className="pad">
      <h2>
        {kind}
        <button type="button" onClick={close}>
          Cancel
        </button>
      </h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<
            string,
            string
          >;
          const iso = (x: string) => (x ? new Date(x + "Z").toISOString() : "");
          const start = iso(v.start),
            end = iso(v.end);
          const dup = (xs: { id: string }[]) => {
            if (xs.some((x) => x.id === v.id)) throw Error("ID already exists");
          };
          try {
            if (kind === "Shipment") {
              if (!s) dup(d.ships);
              const x = shipment.parse({
                ...s,
                ...v,
                quantity: +v.quantity,
                start,
                end,
                readings: s?.readings || [],
                assignments: s?.assignments || [
                  {
                    asset: v.asset,
                    start,
                    end,
                    verified: true,
                    source: "Dispatch",
                  },
                ],
                review: v.review || "Pending QA",
              });
              return void save(
                {
                  ships: [x, ...d.ships.filter((y) => y.id !== x.id)],
                  assets: assets.includes(x.device)
                    ? d.assets
                    : [
                        ...d.assets,
                        { id: x.device, type: "Temperature logger" },
                      ],
                },
                s ? "Metadata updated" : "Shipment created",
                1,
                x.id,
                {
                  message: s
                    ? `Shipment ${x.id} updated (simulated local storage)`
                    : `Shipment ${x.id} created with logger ${x.device}`,
                },
              );
            }
            if (kind === "Incident") {
              dup(d.incidents);
              const x = incident.parse({ ...v, start, end });
              return void save(
                { incidents: [x, ...d.incidents] },
                "Incident opened",
                3,
                x.id,
                { message: `Incident ${x.id} created · running CASCADE` },
              );
            }
            if (kind === "Assign asset") {
              const x = assignment.parse({
                ...v,
                start,
                end,
                verified: v.verified === "Verified",
              });
              return void save(
                {
                  ships: d.ships.map((y) =>
                    y.id === v.ship
                      ? { ...y, assignments: [...y.assignments, x] }
                      : y,
                  ),
                },
                "Asset assigned",
                4,
                v.asset,
                { message: `Assigned ${v.asset} to ${v.ship}` },
              );
            }
            if (kind === "Record handoff") {
              const prev = d.events.filter((y) => y.ship === v.ship).at(-1);
              if (prev && prev.time > iso(v.time))
                throw Error("Choose a time after the previous handoff");
              const x = link(
                {
                  ship: v.ship,
                  type: v.type || "Handoff",
                  from: v.from,
                  to: v.to,
                  time: iso(v.time),
                  location: v.location,
                  asset: v.asset,
                  reference: v.reference,
                },
                prev,
              );
              return void save(
                { events: [...d.events, x] },
                "Handoff recorded",
                stay ? 1 : 4,
                stay ? v.ship : v.asset,
                {
                  message: `Custody event #${x.index} (${x.type}) recorded for ${x.ship}`,
                  tab: stay ? "Custody History" : "",
                  navigate: !stay,
                },
              ).then((ok) => {
                if (ok && stay) close();
              });
            }
            if (kind === "Asset") {
              dup(d.assets);
              if (!/^[A-Z0-9_-]+$/.test(v.id))
                throw Error("Use uppercase asset IDs");
              return void save(
                { assets: [...d.assets, { id: v.id, type: v.type }] },
                "Asset added",
                4,
                v.id,
                { message: `Asset ${v.id} registered` },
              );
            }
            if (!pr) dup(d.profiles);
            const x = profile.parse({
              ...v,
              min: +v.min,
              max: +v.max,
              limit: v.limit ? +v.limit : null,
              clock: +v.clock,
              jump: +v.jump,
              interval: +v.interval,
              actor: "QA Manager",
              effective: now(),
              version: (pr?.version || 0) + 1,
            });
            void save(
              { profiles: [x, ...d.profiles.filter((y) => y.id !== x.id)] },
              "Profile version saved",
              6,
              x.id,
            );
          } catch (err) {
            E(
              err instanceof Error && !err.message.startsWith("[")
                ? err.message
                : "Check uppercase IDs, numeric limits, required fields and time order.",
            );
          }
        }}
      >
        {kind === "Shipment" ? (
          <>
            {field(
              "id",
              "Shipment ID",
              s?.id || nextShipId,
              "text",
              true,
              !!s,
            )}
            {field(
              "product",
              "Product profile",
              s?.product || d.profiles[0].id,
              d.profiles.map((x) => x.id),
            )}
            {field("batch", "Batch", s?.batch)}
            {field("quantity", "Quantity", s?.quantity || 1, "number")}
            {field("unit", "Unit", s?.unit || "vials")}
            {field("origin", "Origin", s?.origin)}
            {field("destination", "Destination", s?.destination)}
            {dates}
            {!s && asset}
            {field(
              "device",
              "Logger ID",
              s?.device || nextDeviceId,
              "text",
              true,
              !!s,
            )}
            {field(
              "calibration",
              "Calibration valid until",
              s?.calibration,
              "date",
              false,
            )}
            {!c.role &&
              field("review", "Review", s?.review || "Pending QA", [
                "Pending QA",
                "In review",
                "Review recorded",
              ])}
            {notes}
          </>
        ) : kind === "Incident" ? (
          <>
            {field("id", "Incident ID", nextIncidentId)}
            {asset}
            {field("category", "Category", "Refrigeration failure", [
              "Refrigeration failure",
              "Temperature excursion",
              "Door-open event",
              "Power loss",
              "Equipment malfunction",
              "Warehouse cooling interruption",
              "Unknown",
            ])}
            {dates}
            {field("severity", "Severity", "Warning", [
              "Critical",
              "Warning",
              "Informational",
            ])}
            {field("source", "Report source", "Operator log")}
            {field("notes", "Observed conditions / supporting reference")}
          </>
        ) : kind === "Assign asset" ? (
          <>
            {ship}
            {asset}
            {dates}
            {field("source", "Source", "Dispatch")}
            {field("verified", "Assignment status", "Verified", [
              "Verified",
              "Unverified",
            ])}
          </>
        ) : kind === "Record handoff" ? (
          <>
            {ship}
            {asset}
            {field("type", "Event type", "Handoff", [
              "Handoff",
              "Released",
              "Received",
              "Inspection",
              "QA Hold",
            ])}
            {field("from", "From")}
            {field("to", "To")}
            {field("location", "Location")}
            {field("time", "Timestamp UTC", now(), "datetime-local")}
            {field("reference", "Evidence reference")}
          </>
        ) : kind === "Asset" ? (
          <>
            {field("id", "Asset ID")}
            {field("type", "Asset type")}
          </>
        ) : (
          <>
            {field("id", "Profile ID", pr?.id, "text", true, !!pr)}
            {field("name", "Product", pr?.name)}
            {field("category", "Category", pr?.category)}
            {field("min", "Minimum °C", pr?.min, "number")}
            {field("max", "Maximum °C", pr?.max, "number")}
            {field("interval", "Sampling minutes", pr?.interval || 5, "number")}
            {field(
              "limit",
              "Excursion limit (min, optional)",
              pr?.limit ?? "",
              "number",
              false,
            )}
            {field("jump", "Jump threshold °C", pr?.jump || 4, "number")}
            {field("clock", "Clock tolerance min", pr?.clock || 10, "number")}
            {field("source", "Specification reference", pr?.source)}
            {notes}
          </>
        )}
        <button className="primary">Save {kind.toLowerCase()}</button>
      </form>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
