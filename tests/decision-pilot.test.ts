import { test } from "node:test";
import assert from "node:assert/strict";
import fixtures from "./pilot/inputs.json";
import { reviewRule, stageRule, type Anchor } from "../lib/decision-pilot";
import { explore, omissions, readSuggestion } from "../lib/workflow-preview";
import { compileProduct, discover } from "../lib/studio";
const anchor: Anchor = {
  project: "synthetic",
  version: 8,
  mainId: "m",
  hash: "a".repeat(64),
};
const expected = [
  [/manual/i, /2 unanswered.*active.*3 unanswered.*inactive/i],
  [/deny.*clos/i, /book.*allow.*clos.*screen.*service/i],
  [/unrelated.*valid/i, /unrelated.*review/i],
  [/February/i, /January.*prior/i],
  [/5 unapplied/i, /block.*5.*write.off/i],
  [/allow accountants.*deny owners/i, /allow owners.*deny accountants/i],
];
for (const [i, fixture] of fixtures.cases.slice(0, 6).entries()) {
  test(
    fixture.id + " isolates the affected check and preserves its source",
    () => {
      const { brief, prior, proposed } = fixture;
      const main = compileProduct(brief, discover(brief, []), []).main;
      const initial = reviewRule(main, anchor, prior)!;
      const saved = stageRule(main, anchor, initial, "replace");
      const untouched = structuredClone(saved);
      const change = reviewRule(saved, anchor, proposed)!;
      assert.equal(change.status, "conflict");
      assert.equal(change.previous, prior);
      assert.match(change.check, expected[i][1]);
      assert.match(initial.check, expected[i][0]);
      assert.equal(stageRule(saved, anchor, change, "keep"), saved);
      assert.equal(stageRule(saved, anchor, change, "defer"), saved);
      const next = stageRule(saved, anchor, change, "replace");
      assert.deepEqual(saved, untouched);
      const diff = next.requirements.filter(
        (r, i) => JSON.stringify(r) !== JSON.stringify(saved.requirements[i]),
      );
      assert.deepEqual(
        diff.map((r) => r.id),
        [change.requirement],
      );
      assert.equal(next.decisions.length, 1);
      assert.equal(next.decisions[0].description, proposed);
      assert.equal(reviewRule(next, anchor, proposed)?.status, "same");
      assert.throws(() =>
        stageRule(saved, { ...anchor, project: "b" }, change, "replace"),
      );
      assert.throws(() =>
        stageRule(saved, { ...anchor, version: 9 }, change, "replace"),
      );
      assert.throws(() =>
        stageRule(saved, { ...anchor, hash: "b" }, change, "replace"),
      );
      assert.throws(() =>
        stageRule(saved, anchor, { ...change, check: "Tampered" }, "replace"),
      );
    },
  );
}
test("paraphrase and unrelated note leave decisions unchanged", () => {
  for (const { brief, prior, proposed, id } of fixtures.cases.slice(6, 8)) {
    const main = compileProduct(brief, discover(brief, []), []).main;
    const saved = stageRule(
      main,
      anchor,
      reviewRule(main, anchor, prior)!,
      "replace",
    );
    assert.equal(
      reviewRule(saved, anchor, proposed)?.status,
      id === "T01" ? "same" : undefined,
    );
  }
});
test("uncertain or negative text does not grant a permission", () => {
  const m = compileProduct("Test", ["record"], []).main;
  for (const rule of [
    "Can trainees close deals?",
    "Do not mark contacts inactive automatically after 3 calls.",
    "Only owners may reopen a period unless locked.",
    "Avoid full allocation of receipts.",
    "Use the invoice date to recognize income. Allow partial allocations of receipts.",
  ])
    assert.equal(reviewRule(m, anchor, rule), null);
  assert.match(
    reviewRule(
      m,
      anchor,
      "Mark contacts inactive automatically after 7 unanswered calls.",
    )!.check,
    /6 unanswered.*7 unanswered/,
  );
});
test("unfamiliar domain has source coverage and at most three questions", () => {
  const { brief } = fixtures.cases[8],
    d = explore(brief);
  for (const term of [
    "staff",
    "students",
    "available",
    "deposit",
    "late",
    "damage",
    "dispute",
    "refund",
  ])
    assert.match(JSON.stringify(d), new RegExp(term, "i"));
  assert.ok(d.questions.length <= 3);
  assert.ok(
    omissions(brief, {
      ...d,
      normal: "Issue instrument",
      exception: "Unavailable",
      recovery: "Wait",
    }).length,
  );
  assert.match(
    explore("A repair shop lends a replacement device during a repair.").normal,
    /device.*return/i,
  );
  assert.equal(
    explore(
      "Anka Finance HVAC. No invoicing. No bank imports.",
    ).normal.includes("invoice"),
    false,
  );
  assert.throws(() => readSuggestion('{"approval":true}', brief, anchor));
});
import { blankMain, lostRules } from "../lib/decision-pilot";
import { suggestionPrompt } from "../lib/workflow-preview";
import { resolve } from "../lib/discovery";
test("independent rules in one report survive successive changes", () => {
  let main = blankMain("Finance pilot");
  for (const s of [
    "Only accountants may reopen a period.",
    "Use the receipt date to recognize income.",
    "Only owners may reopen a period.",
  ]) {
    main = stageRule(main, anchor, reviewRule(main, anchor, s)!, "replace");
  }
  assert.equal(main.requirements.length, 1);
  assert.equal(main.decisions.length, 2);
  assert.match(
    main.requirements[0].acceptanceCriteria[1].description,
    /February only/,
  );
  const custom = structuredClone(main);
  custom.requirements[0].acceptanceCriteria[0].description =
    "Custom historical exception";
  const candidate = reviewRule(
    custom,
    anchor,
    "Only accountants may reopen a period.",
  )!;
  assert.equal(candidate.status, "manual");
  assert.throws(() => stageRule(custom, anchor, candidate, "replace"));
});
test("a reviewed trigger survives subsequent catalog proposals", () => {
  const main = compileProduct("CRM", ["inactive"], []).main;
  const saved = stageRule(
    main,
    anchor,
    reviewRule(
      main,
      anchor,
      "Mark contacts inactive automatically after 4 missed calls.",
    )!,
    "replace",
  );
  assert.equal(lostRules(saved, saved).length, 0);
  assert.equal(lostRules(saved, resolve(saved, main, [])).length, 1);
  assert.equal(
    lostRules(saved, resolve(saved, main, ["requirements:REQ-DV-INACTIVE"]))
      .length,
    1,
  );
});
test("a new permission has a stable action outside the examples", () => {
  const m = blankMain("Equipment depot");
  const a = stageRule(
    m,
    anchor,
    reviewRule(m, anchor, "Only mechanics may release equipment.")!,
    "replace",
  );
  assert.equal(
    reviewRule(a, anchor, "Only supervisors may release equipment.")?.status,
    "conflict",
  );
  assert.equal(
    reviewRule(
      a,
      anchor,
      "Only supervisors may release equipment after inspection.",
    ),
    null,
  );
});
test("assisted suggestions are bound to the source and never authorize changes", () => {
  const brief = "A school lends cameras to students.";
  const packet = JSON.parse(suggestionPrompt(brief, anchor).split("\n")[1]);
  packet.suggestion = explore(brief);
  const text = JSON.stringify(packet);
  assert.deepEqual(readSuggestion(text, brief, anchor), packet.suggestion);
  assert.throws(() => readSuggestion(text, brief + " today", anchor));
  assert.throws(() => readSuggestion(text, brief, { ...anchor, version: 12 }));
  assert.throws(() =>
    readSuggestion(text, brief, { ...anchor, project: "other" }),
  );
  assert.throws(() =>
    readSuggestion(
      JSON.stringify({ ...packet, approval: true }),
      brief,
      anchor,
    ),
  );
  packet.suggestion.questions.push("Extra?");
  assert.throws(() => readSuggestion(JSON.stringify(packet), brief, anchor));
});
