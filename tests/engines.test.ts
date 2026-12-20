import test from "node:test";
import assert from "node:assert/strict";
import { seed, analyze, cascade, verify, at } from "../lib/core";
const d = seed(),
  s = d.ships[8],
  data = d.ships.map((x) => analyze(x, d));
for (const [index, rule] of [
  [0, "Temperature excursion"],
  [1, "Missing interval"],
  [4, "Constant readings"],
  [5, "Duplicate timestamp"],
  [6, "Clock discrepancy"],
  [7, "Calibration expired"],
] as const)
  test(rule, () =>
    assert.ok(data[index].findings.some((f) => f.rule === rule)),
  );
test("normal and order", () => {
  assert.equal(data[8].status, 0);
  assert.ok(
    analyze({ ...s, readings: s.readings.toReversed() }, d).findings.some(
      (f) => f.rule === "Out of order",
    ),
  );
});
for (const temp of [-15, 40])
  test("threshold " + temp, () => {
    const r = analyze(
      { ...s, readings: [{ ...s.readings[0], temp }, ...s.readings.slice(1)] },
      d,
    );
    assert.equal(r.status, 1);
    assert.ok(r.findings.some((f) => f.rule === "Abrupt change"));
  });
test("profile version", () => {
  const copy = seed();
  copy.profiles[2].version++;
  copy.profiles[2].max = 18;
  assert.equal(analyze(s, copy).status, 1);
});
test("overlap, multiple shipments and uncertainty", () => {
  const x = d.incidents[0];
  assert.deepEqual(
    data.slice(0, 5).map((y) => cascade(y, x).kind),
    [0, 0, 2, 1, 3],
  );
  assert.match(cascade(data[1], x).evidence, /incomplete/);
  assert.equal(cascade(data[2], { ...x, end: at(210) }).kind, 2);
  assert.match(cascade(data[2], { ...x, end: at(220) }).reason, /10 min/);
  assert.equal(cascade({ ...data[0], assignments: [] }, x).kind, 3);
});
test("chain checks", () => {
  const [a, b] = d.events;
  assert.equal(verify([a, b]), "Chain verification passed");
  assert.equal(verify([{ ...a, to: "X" }, b]), "Chain verification failed");
  assert.equal(verify([a, { ...b, previous: "x" }]), "Missing predecessor");
  assert.equal(verify([b]), "Incomplete history");
});

test("CASCADE full overlap (assignment covers incident and incident covers assignment)", () => {
  const inc = d.incidents[0]; // 135..205 (70 min) on R-17
  const fullA = cascade(data[0], inc); // assignment 0..360 covers incident 135..205
  assert.equal(fullA.kind, 0);
  assert.equal(fullA.label, "Direct Overlap");
  assert.equal(fullA.overlapType, "full");
  assert.equal(fullA.overlapMinutes, 70);
  assert.match(fullA.formula, /max\(/);

  // Narrow assignment 150..180 completely inside incident 135..205
  const narrow = {
    ...data[0],
    assignments: [
      {
        asset: "R-17",
        start: at(150),
        end: at(180),
        verified: true,
        source: "Dock scanner",
      },
    ],
  };
  const fullB = cascade(narrow, inc);
  assert.equal(fullB.kind, 0);
  assert.equal(fullB.overlapType, "full");
  assert.equal(fullB.overlapMinutes, 30);
});

test("CASCADE partial overlap (head and tail)", () => {
  const inc = d.incidents[0]; // 135..205 on R-17
  const head = {
    ...data[0],
    assignments: [
      {
        asset: "R-17",
        start: at(100),
        end: at(160),
        verified: true,
        source: "Manifest A",
      },
    ],
  };
  const tail = {
    ...data[0],
    assignments: [
      {
        asset: "R-17",
        start: at(190),
        end: at(250),
        verified: true,
        source: "Manifest B",
      },
    ],
  };
  const rHead = cascade(head, inc);
  assert.equal(rHead.kind, 0);
  assert.equal(rHead.overlapType, "partial");
  assert.equal(rHead.overlapMinutes, 25);

  const rTail = cascade(tail, inc);
  assert.equal(rTail.kind, 0);
  assert.equal(rTail.overlapType, "partial");
  assert.equal(rTail.overlapMinutes, 15);
});

test("CASCADE no overlap (disjoint and endpoint-touching)", () => {
  const inc = d.incidents[0]; // 135..205 on R-17
  const before = {
    ...data[0],
    assignments: [
      {
        asset: "R-17",
        start: at(60),
        end: at(120),
        verified: true,
        source: "Dispatch",
      },
    ],
  };
  const touching = {
    ...data[0],
    assignments: [
      {
        asset: "R-17",
        start: at(205),
        end: at(300),
        verified: true,
        source: "Dispatch",
      },
    ],
  };
  const rBefore = cascade(before, inc);
  assert.equal(rBefore.kind, 2);
  assert.equal(rBefore.label, "No Recorded Overlap");
  assert.equal(rBefore.overlapType, "none");

  const rTouching = cascade(touching, inc);
  assert.equal(rTouching.kind, 2);
  assert.equal(rTouching.overlapType, "none");
  assert.match(rTouching.reason, /endpoints touch only/);
});

test("CASCADE missing release timestamps stay Possible Association", () => {
  const inc = d.incidents[0]; // 135..205 on R-17
  const openAssign = {
    ...data[0],
    assignments: [
      {
        asset: "R-17",
        start: at(100),
        end: "",
        verified: true,
        source: "Paper log",
      },
    ],
  };
  const r1 = cascade(openAssign, inc);
  assert.equal(r1.kind, 1);
  assert.equal(r1.label, "Possible Association");
  assert.equal(r1.overlapType, "open-ended");
  assert.match(r1.reason, /missing release timestamp/);

  const openIncident = { ...inc, end: "" };
  const r2 = cascade(data[0], openIncident);
  assert.equal(r2.kind, 1);
  assert.equal(r2.label, "Possible Association");
  assert.match(r2.reason, /open incident window/);
});

test("CASCADE incomplete assignment history never proves no overlap", () => {
  const inc = d.incidents[0]; // 135..205 on R-17
  // Disjoint window, BUT unverified -> MUST be Unknown, NOT No Recorded Overlap
  const unverifiedDisjoint = {
    ...data[0],
    assignments: [
      {
        asset: "R-17",
        start: at(10),
        end: at(50),
        verified: false,
        source: "Unconfirmed sheet",
      },
    ],
  };
  const rUnv = cascade(unverifiedDisjoint, inc);
  assert.equal(rUnv.kind, 3);
  assert.equal(rUnv.label, "Unknown");
  assert.match(rUnv.reason, /incomplete record cannot prove no overlap/);

  // Multiple assignments on same asset: one disjoint, one direct overlap -> Direct Overlap wins
  const multi = {
    ...data[0],
    assignments: [
      {
        asset: "R-17",
        start: at(0),
        end: at(60),
        verified: true,
        source: "Leg 1",
      },
      {
        asset: "R-17",
        start: at(150),
        end: at(190),
        verified: true,
        source: "Leg 2",
      },
    ],
  };
  const rMulti = cascade(multi, inc);
  assert.equal(rMulti.kind, 0);
  assert.equal(rMulti.matches.length, 2);
  assert.equal(rMulti.overlapMinutes, 40);
});

test("CASCADE UTC timezone offset normalization and no proximity inference", () => {
  const inc = d.incidents[0]; // 2026-06-18T10:15:00Z .. 2026-06-18T11:25:00Z
  // Same instant expressed in +05:30 offset (15:45+05:30 = 10:15Z, 16:55+05:30 = 11:25Z)
  const tzShip = {
    ...data[0],
    assignments: [
      {
        asset: "R-17",
        start: "2026-06-18T15:45:00+05:30",
        end: "2026-06-18T16:55:00+05:30",
        verified: true,
        source: "Regional ERP",
      },
    ],
  };
  const rTz = cascade(tzShip, inc);
  assert.equal(rTz.kind, 0);
  assert.equal(rTz.overlapType, "full");
  assert.equal(rTz.overlapMinutes, 70);

  // Same origin/destination (Boston -> New York) but different asset (R-21) -> Unknown
  const nearbyOtherAsset = {
    ...data[0],
    origin: "Boston",
    destination: "New York",
    assignments: [
      {
        asset: "R-21",
        start: at(0),
        end: at(360),
        verified: true,
        source: "Dispatch",
      },
    ],
  };
  const rProx = cascade(nearbyOtherAsset, inc);
  assert.equal(rProx.kind, 3);
  assert.equal(rProx.label, "Unknown");
  assert.match(rProx.reason, /proximity never inferred/);
});
