import test from "node:test";
import assert from "node:assert/strict";
import {
  discover,
  compileProduct,
  mergeMain,
  compareSources,
  reviewMap,
  simulate,
  readPacket,
} from "../lib/studio";
const spec =
  "A membership library for book reservations and private chat across projects";
test("unknown products retain purpose and independent state transitions", () => {
  const ids = discover(spec, []);
  assert(ids.includes("chat") && ids.includes("booking"));
  const r = compileProduct(spec, ids, []);
  assert.equal(r.main.purpose, spec);
  assert.equal(
    new Set(r.main.journeys.map((j) => j.description)).size,
    ids.length,
  );
  assert(
    r.main.questions.length &&
      r.main.features.length &&
      r.main.constraints.length &&
      r.main.exclusions.length,
  );
  assert(
    r.main.requirements
      .find((x) => x.id === "REQ-DV-CHAT")
      ?.acceptanceCriteria.some((c) => /switch/i.test(c.description)),
  );
  assert.deepEqual(mergeMain(r.main, r.main), r.main);
});
test("discovery uses inventory and avoids unrelated software operations", () => {
  assert(
    discover("Review the application", [
      "src/ReservationCalendar.tsx",
    ]).includes("booking"),
  );
  assert(!discover("Audit the software", []).includes("voice"));
  assert.throws(() => compileProduct("", [], []));
});
test("research input and project packets cannot authorize operations", () => {
  assert.throws(() =>
    compareSources("Tool | javascript:alert(1) | 2026-01-01 | fast | x"),
  );
  assert.equal(
    compareSources(
      "Tool | https://example.org/docs | 2026-01-01 | fast | reuse",
    ).length,
    1,
  );
  assert.throws(() => readPacket('{"project":"wrong","version":1}', "p", 1));
});
test("interruptions and denial do not falsely complete a journey", () => {
  assert.equal(simulate("blocked", 0, "advance", 3), 0);
  assert.equal(simulate("interrupted", 1, "advance", 3), 1);
  assert.equal(simulate("normal", 2, "advance", 3), 3);
  assert.equal(simulate("empty", 0, "advance", 3), 0);
});
test("missing architecture cannot verify a product", () => {
  const r = compileProduct(spec, ["chat"], []);
  assert(reviewMap(r.main, null, []).some((x) => x.includes("Architecture")));
});
import { blueprint } from "../lib/studio";
import { documentText } from "../lib/studio-report";
test("custom journeys, evidence and exact revisions survive compilation without inventing execution", () => {
  const packet = {
    project: "p",
    version: 8,
    brief: "Lending",
    ids: [],
    research:
      "Reference | https://example.org/docs | 2025-02-02 | Holds | configure",
    custom:
      "renew | Renew loan | Reader | Open loan > Renew | Hold pending | Refuse renewal on hold",
  };
  const text = JSON.stringify(packet);
  assert.throws(() => readPacket(text, "p", 9));
  assert.throws(() =>
    readPacket(JSON.stringify({ ...packet, approved: true }), "p", 8),
  );
  const p = readPacket(text, "p", 8);
  const { main } = compileProduct(
    p.brief,
    p.ids,
    compareSources(p.research),
    p.custom,
  );
  const arch = blueprint(main, { id: "m", hash: "h" }, [
    { id: "r", name: "repo", currentIndexedCommit: null, materialized: false },
  ]);
  assert.equal(arch.sourceMain.hash, "h");
  assert.deepEqual(arch.repositories, []);
  assert.deepEqual(arch.units, []);
  assert(arch.questions.some((q) => q.blocking));
  const report = documentText(main, arch, [], reviewMap(main, arch, []));
  for (const value of [
    "Refuse renewal",
    "https://example.org",
    "AC-DV-USER-RENEW-1",
    "implementation unmapped",
    "rollback",
  ])
    assert(report.includes(value));
});
test("existing decisions, edits and brief win over regenerated content", () => {
  const a = compileProduct("First purpose", ["chat"], []).main;
  a.decisions.push({ id: "DEC-A", description: "Keep history" });
  a.requirements[0].description = "Approved wording";
  const m = mergeMain(
    a,
    compileProduct("Other wording", ["chat", "booking"], []).main,
  );
  assert.equal(m.requirements.length, 2);
  assert.equal(m.requirements[0].description, "Approved wording");
  assert.equal(m.purpose, a.purpose);
  assert.deepEqual(m.decisions, a.decisions);
});
