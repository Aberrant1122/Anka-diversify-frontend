import { financeEvidence } from "./finance-scope";
import type { MainDocument } from "./workspace-api";
import { details } from "./discovery";
import { recordedRules } from "./decision-pilot";

// The saved Main contract already persists matching feature and journey IDs.
// Keep inferred inputs visibly provisional until the reviewer confirms them.
export function taskContext(main: MainDocument, id: string) {
  const key = id.replace(/^REQ-/, "");
  const req = main.requirements.find((r) => r.id === id);
  const feature = main.features.find(
    (f) => f.id === "FEAT-" + key,
  )?.description;
  const journey = main.journeys.find(
    (j) => j.id === "JOURNEY-" + key,
  )?.description;
  const flow = details(id);
  const [screen, roles] = feature?.split(" · ") ?? [];
  const text = [
    journey,
    req?.description,
    req?.acceptanceCriteria[0].description,
  ].join(" ");
  const inferred = [
    [/account|statement|company/i, "Company and account"],
    [/reference|original|source/i, "Source reference"],
    [/grant|permission/i, "Role and grant version"],
    [/period|month|date/i, "Reporting period"],
    [
      /refund|receipt|amount|balance|payment|split|purchase/i,
      "Amount and currency",
    ],
    [/invoice|remittance|allocation/i, "Invoice allocation"],
    [/reason|exception|decision|hold/i, "Reason and evidence"],
    [/serial|equipment/i, "Item serial"],
    [/category|expense/i, "Expense category"],
    [/payer|warranty/i, "Payer reference"],
  ] as const;
  const actions = (
    journey?.split(" · ").slice(1).join(" · ").split(". Exception · ")[0] ?? ""
  )
    .split(" → ")
    .filter(Boolean);
  const rules = recordedRules(main).filter((r) => r.requirement === id);
  const fields = flow?.fields ?? [
    "Record ID",
    "Revision",
    ...inferred.filter(([re]) => re.test(text)).map(([, field]) => field),
  ];
  return {
    screen: screen || flow?.name || req?.description || id,
    actors: roles?.split(" / ") ?? flow?.roles ?? rules.map((r) => r.actor),
    fields,
    fieldBasis: flow ? "catalog proposal" : "inferred · confirm with reviewer",
    source: {
      requirement: id,
      feature: feature ? "FEAT-" + key : null,
      journey: journey ? "JOURNEY-" + key : null,
      description: req?.description,
      rules,
      clauses: financeEvidence(main.brief).filter((e) =>
        req?.acceptanceCriteria.some(
          (c) => c.id === e.criterion && c.description === e.check,
        ),
      ),
    },
    steps: actions,
    exception: journey?.split(". Exception · ")[1]?.split(" Recovery · ")[0],
    recovery: journey?.split(" Recovery · ")[1] ?? flow?.recover,
    permission:
      "Recheck role, company and record access before changes, retry and export.",
    tests: rules.map((r) => ({
      decision: r.id,
      criterion: r.criterion,
      linked:
        req?.acceptanceCriteria.some(
          (c) => c.id === r.criterion && c.description === r.check,
        ) ?? false,
    })),
  };
}
