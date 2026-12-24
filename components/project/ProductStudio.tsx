"use client";
import { useState, useRef } from "react";
import type {
  WorkspaceView,
  MainDocument,
  ArchitectureDocument,
  ImplementationArchitectureDocument,
} from "../../lib/workspace-api";
import type { Inventory } from "../../lib/product-review";
import {
  catalog,
  discover,
  compileProduct,
  compareSources,
  reviewMap,
  simulate,
  readPacket,
  blueprint,
} from "../../lib/studio";
import { documentText, researchPrompt } from "../../lib/studio-report";

import { bindReview, policyWarnings } from "../../lib/bindings";
import { lostRules } from "../../lib/decision-pilot";
import { useStudioText } from "../../lib/studio-memory";
import { MonthPreview } from "./MonthPreview";
import { extractMonth, sampleMonth } from "../../lib/month-review";
import { previewPolicy, verifyExamples } from "../../lib/verification";
import { DecisionPilot } from "./DecisionPilot";
import { JourneyPreview } from "./JourneyPreview";
import {
  details,
  conflicts,
  resolve,
  discoveryInstruction,
} from "../../lib/discovery";
import {
  handoff,
  inspectSources,
  monitoring,
  summary,
  type Inspection,
} from "../../lib/inspection";
type Props = {
  aiDiscovery?: (goal: string, context: string) => void;
  view: WorkspaceView;
  projectId: string;
  main: MainDocument | null;
  brief: string;
  architecture: ArchitectureDocument | null;
  disabled: boolean;
  dirty: boolean;
  onDraft: (m: MainDocument) => void;
  onBlueprint?: (a: ImplementationArchitectureDocument) => void;
  reports: Inventory[];
  run: (id: string) => void;
  checking: boolean;
  error: string;
};
const button =
  "rounded-lg border px-3 py-2 text-left font-medium hover:bg-muted disabled:opacity-50 aria-pressed:bg-primary aria-pressed:text-primary-foreground";
const field = "mt-1 w-full rounded-lg border bg-background p-3 text-base";
const wrap = "flex flex-wrap items-center gap-2";
function save(filename: string, content: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([content], { type: "text/plain;charset=utf-8" }),
  );
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
function printReport(text: string) {
  const page = window.open("", "_blank");
  if (!page)
    throw Error("Allow the print window or download the report as text.");
  page.opener = null;
  const doc = page.document;
  doc.title = "Diversify product specification";
  const style = doc.createElement("style");
  style.textContent =
    "@page{margin:18mm}body{font:11pt/1.5 system-ui;color:#192d42;max-width:760px;margin:auto}h2{font-size:15pt;color:#095e62;break-after:avoid;border-bottom:1px solid #bacccc}p{white-space:pre-wrap;overflow-wrap:anywhere;orphans:3;widows:3}";
  doc.head.append(style);
  for (const block of text.split("\n\n")) {
    const [title, ...lines] = block.split("\n");
    const head = doc.createElement("h2"),
      body = doc.createElement("p");
    head.textContent = title;
    body.textContent = lines.join("\n");
    doc.body.append(head, body);
  }
  page.focus();
  page.print();
}
function Prototype({
  flow,
}: {
  flow: ReturnType<typeof compileProduct>["selected"][number];
}) {
  const [phone, size] = useState(true),
    [state, change] = useState("normal"),
    [step, move] = useState(0),
    [role, as] = useState(flow.roles[0]);
  const done = step === flow.actions.length;
  return (
    <div className="space-y-3">
      <div className={wrap}>
        {["Phone", "Desktop"].map((s, i) => (
          <button
            type="button"
            key={s}
            className={button}
            aria-pressed={phone === (i === 0)}
            onClick={() => size(i === 0)}
          >
            {s}
          </button>
        ))}
        <select
          className="max-w-full rounded-lg border bg-background p-2"
          aria-label="Preview role"
          value={role}
          onChange={(e) => {
            as(e.target.value);
            move(0);
          }}
        >
          {flow.roles.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </div>
      <div className={wrap}>
        {["normal", "empty", "blocked", "interrupted"].map((s) => (
          <button
            type="button"
            className={button}
            key={s}
            aria-pressed={state === s}
            onClick={() => {
              change(s);
              if (done || s === "empty") move(0);
            }}
          >
            {s}
          </button>
        ))}
      </div>
      <div
        className={
          "mx-auto rounded-2xl border bg-background p-4 shadow-sm " +
          (phone ? "max-w-[340px]" : "grid gap-4 sm:grid-cols-2")
        }
      >
        <div>
          <p className="text-xs uppercase tracking-wide">{role} · Sample 001</p>
          <h4 className="my-2 text-lg font-semibold">{flow.name}</h4>
          {state !== "empty" &&
            flow.actions.map((a, i) => (
              <p key={i} className="py-1">
                {i < step ? "✓ " : i + 1 + ". "}
                {a}
              </p>
            ))}
        </div>
        <div className="space-y-3 py-3" aria-live="polite">
          {state !== "normal" ? (
            <>
              <p>
                {state === "empty"
                  ? "No records yet."
                  : state === "blocked"
                    ? "Access denied. No changes saved."
                    : flow.exception}
              </p>
              <button
                type="button"
                className={button}
                onClick={() => change("normal")}
              >
                {state === "empty"
                  ? "Load sample"
                  : state === "blocked"
                    ? "Simulate restored access"
                    : flow.recover}
              </button>
            </>
          ) : done ? (
            <p>{flow.outcome}</p>
          ) : role !== flow.roles[0] ? (
            <button
              type="button"
              className={button}
              onClick={() => as(flow.roles[0])}
            >
              Continue as {flow.roles[0]}
            </button>
          ) : (
            <button
              type="button"
              className={button}
              aria-pressed
              onClick={() =>
                move(simulate(state, step, "advance", flow.actions.length))
              }
            >
              {flow.actions[step]}
            </button>
          )}
          <p>
            <button
              type="button"
              className="underline"
              onClick={() => {
                move(0);
                change("normal");
                as(flow.roles[0]);
              }}
            >
              Reset simulation
            </button>
          </p>
        </div>
      </div>
      <p>
        Primary actor walkthrough only. Confirm actual permissions and handoffs
        before implementation.
      </p>
    </div>
  );
}
export function ProductStudio(props: Props) {
  const [open, set] = useState(false),
    [started, start] = useState(false);
  return (
    <div className="min-w-0 rounded-xl border bg-muted/30 p-3">
      <button
        type="button"
        className="flex w-full items-center justify-between text-left"
        aria-expanded={open}
        onClick={() => {
          start(true);
          set(!open);
        }}
      >
        <span>
          <strong className="text-lg">Product studio</strong>
          <span className="block text-sm">
            Brief, specification, prototype and release review
          </span>
        </span>
        <span>{open ? "Hide" : "Open"}</span>
      </button>
      <div hidden={!open}>{started && <StudioBody {...props} />}</div>
    </div>
  );
}
function StudioBody({
  aiDiscovery,
  view,
  projectId,
  main,
  architecture,
  brief,
  disabled,
  dirty,
  onDraft,
  onBlueprint,
  reports,
  run,
  checking,
  error,
}: Props) {
  const revision = view.documents.find((d) => d.id === view.head.mainId);
  const anchor = {
    project: projectId,
    version: view.head.stateVersion,
    mainId: view.head.mainId ?? null,
    hash: revision?.contentHash ?? null,
  };
  const [decisions, record] = useStudioText(anchor, "history"),
    [scan, inspect] = useState<Inspection>([]),
    [resolutions, choose] = useState<Record<string, string>>({});
  const [mapping, map] = useState("");
  const readId = useRef(0);
  const [tab, go] = useState(0),
    [goal, edit, canRecover] = useStudioText(
      anchor,
      "brief",
      brief || main?.brief || "",
    ),
    [research, enter] = useStudioText(anchor, "research"),
    [custom, define] = useStudioText(anchor, "custom"),
    [packet, paste] = useState(""),
    [notice, say] = useState(""),
    [choice, pick] = useState(""),
    [manual, set] = useState<string[] | null>(null),
    [existing, setExisting] = useState(!!main);
  const ids = manual ?? discover(goal, []);
  const input = {
    project: projectId,
    version: view.head.stateVersion,
    brief: goal,
    ids,
    research,
    decisions,
    custom,
  };

  const result = (() => {
    try {
      return compileProduct(
        goal,
        ids,
        compareSources(research),
        custom,
        decisions,
      );
    } catch (e) {
      return e instanceof Error ? e : new Error("Check inputs.");
    }
  })();
  const draft = result instanceof Error ? null : result;
  const issues = draft ? conflicts(main, draft.main) : [];
  const keyFor = (issue: (typeof issues)[number]) => JSON.stringify(issue);
  const pending = issues.some((x) => !resolutions[keyFor(x)]);
  const replacements = issues
    .filter((x) => resolutions[keyFor(x)] === "replace")
    .map((x) => x.key + ":" + x.id);
  const active =
    existing && main
      ? main
      : draft
        ? resolve(main, draft.main, replacements)
        : null;
  const design = active
    ? blueprint(
        active,
        existing && revision && !dirty
          ? { id: revision.id, hash: revision.contentHash }
          : { id: "preview", hash: "unbound" },
        view.repositories,
      )
    : null;
  const binding = (() => {
    try {
      return active && design
        ? bindReview(active, design, reports, mapping)
        : null;
    } catch (err) {
      return err instanceof Error ? err : new Error("Check the mapping.");
    }
  })();
  const lost = active ? lostRules(main, active) : [];
  const warnings = active
    ? [
        ...policyWarnings(active),
        ...lost.map(
          (id) =>
            "Catalog additions conflict with " +
            id +
            ". Keep the reviewed check or deselect the conflicting workflow in Discover.",
        ),
      ]
    : [];
  const checks = active
    ? reviewMap(active, existing && !dirty ? architecture : null, reports)
    : [];
  checks.push(
    ...warnings,
    ...monitoring(view, architecture, reports),
    ...summary(scan),
  );
  if (!existing && pending)
    checks.push(
      "Unresolved conflicts. Preview retains prior entries until reviewed.",
    );
  const plan = active
    ? {
        project: projectId,
        stateVersion: view.head.stateVersion,
        mainId: view.head.mainId,
        architectureId: view.head.architectureId,
        mainHash:
          existing && main && !dirty ? revision?.contentHash : undefined,
        baseMainHash: revision?.contentHash,
        source: existing && main && !dirty ? "current" : "proposal",
        policyWarnings: warnings,
        proposedUnits: binding instanceof Error ? [] : binding?.units,
        unresolved: true,
        exportBlocked:
          lost.length > 0 || (!existing && pending) || binding instanceof Error,
        ...handoff(active, reports, scan),
      }
    : null;
  const title =
    "Diversify · " +
    projectId +
    " · state " +
    view.head.stateVersion +
    " · " +
    (existing && main
      ? dirty
        ? "Unsaved Main"
        : "Current Main v" + revision?.version
      : "Proposed additions") +
    " · Design proposed · Acceptance unverified";
  const report =
    active && design
      ? title +
        "\n\n" +
        documentText(
          active,
          binding instanceof Error ? design : (binding ?? design),
          existing ? [] : draft?.gaps || [],
          checks,
        )
      : "";
  const previewFlows =
    existing && main
      ? main.requirements.flatMap((r) => {
          const f =
            catalog.find((f) => "REQ-DV-" + f.id.toUpperCase() === r.id) ??
            draft?.selected.find(
              (f) => "REQ-DV-" + f.id.toUpperCase() === r.id,
            );
          return f ? [f] : [];
        })
      : (draft?.selected ?? []);
  const flow = previewFlows.find((f) => f.id === choice) ?? previewFlows[0];
  const policy = active ? previewPolicy(active) : null;
  const month = extractMonth(existing && main ? main.brief : goal);
  const financePreview = !!active?.requirements.some(
    (r) => r.id === "REQ-DV-CLOSE" || r.id === "REQ-DV-WARRANTY",
  );
  const exampleTests = financePreview ? verifyExamples() : [];
  const simulationBlocked =
    !!policy?.blocked || (!existing && (pending || lost.length > 0));
  const scenario = details(flow?.id ?? "");
  function attempt(fn: () => void) {
    try {
      say("");
      fn();
    } catch (e) {
      say(e instanceof Error ? e.message : "Review the input.");
    }
  }
  const panels = [
    "Discover",
    "Research",
    "Specification",
    "Prototype",
    "Architecture",
    "Audit",
    "Chat & Codex",
  ];
  return (
    <div className="mt-4 min-w-0 space-y-4 [overflow-wrap:anywhere]">
      <nav className={wrap} aria-label="Studio views">
        {panels.map((name, i) => (
          <button
            key={name}
            type="button"
            className={button}
            aria-pressed={tab === i}
            onClick={() => {
              go(i);
              say("");
            }}
          >
            {name}
          </button>
        ))}
      </nav>
      <p className="text-xs">
        {canRecover
          ? "Text drafts recover in this tab for the current account, project and revision."
          : "Text stays in memory. Download inputs before refreshing."}{" "}
        Save Main for a lasting record. No actions run in other products.
      </p>
      <div hidden={tab !== 0} className="space-y-4">
        <div className={wrap}>
          {[
            [
              "Project delivery",
              "Marketing project work with design approvals and newsletter scheduling",
            ],
            [
              "Sales CRM",
              "Shared sales CRM with manual contact cleanup and appointment-only trainees",
            ],
            [
              "Finance",
              "Multi-company accounting and finance with an HVAC pilot, work orders, warranty payments, credit cards and monthly reporting",
            ],
          ].map(([name, example]) => (
            <button
              key={name}
              className={button}
              type="button"
              onClick={() => {
                edit(goal.trim() ? goal.trim() + "\n" + example : example);
                set(null);
                setExisting(false);
              }}
            >
              + {name}
            </button>
          ))}
        </div>
        <label className="block font-semibold">
          What should the product let people do?
          <textarea
            className={field}
            rows={3}
            value={goal}
            onChange={(e) => {
              edit(e.target.value);
              set(null);
              setExisting(false);
            }}
          />
        </label>
        <div className={wrap}>
          <button
            type="button"
            className={button}
            onClick={() => {
              setExisting(false);
              set(null);
            }}
          >
            Suggest from brief
          </button>
          <button
            type="button"
            disabled={!reports.length}
            className={button}
            onClick={() => {
              setExisting(false);
              set(
                discover(
                  goal,
                  reports.flatMap((r) => r.paths),
                ),
              );
            }}
          >
            Include repository hints
          </button>
        </div>
        <DecisionPilot
          key={JSON.stringify([
            projectId,
            view.head.stateVersion,
            revision?.contentHash,
          ])}
          anchor={{
            project: projectId,
            version: view.head.stateVersion,
            mainId: view.head.mainId ?? null,
            hash: revision?.contentHash ?? null,
          }}
          main={main}
          draft={draft?.main}
          onInclude={(line) => {
            define([custom, line].filter(Boolean).join("\n"));
            setExisting(false);
          }}
          brief={goal}
          approved={
            !!revision &&
            !!view.head.approvalId &&
            view.approvals?.some(
              (a) => a.id === view.head.approvalId && a.mainId === revision.id,
            )
          }
          dirty={dirty}
          blocked={disabled || !draft || !!(main && brief !== main.brief)}
          onDraft={(next) => {
            onDraft(next);
            map("");
            setExisting(true);
          }}
        />
        <label className="block">
          Decisions from your project · one key | decision per line
          <textarea
            aria-label="Decision history"
            className={field}
            rows={2}
            placeholder="scope | Keep role grants explicit"
            value={decisions}
            onChange={(e) => {
              record(e.target.value);
              setExisting(false);
            }}
          />
        </label>
        {main?.decisions.map((d) => (
          <p key={d.id}>
            {d.id} · {d.description}
          </p>
        ))}
        {aiDiscovery ? (
          <>
            <button
              type="button"
              className={button}
              disabled={
                !draft ||
                lost.length > 0 ||
                disabled ||
                dirty ||
                pending ||
                (existing && issues.length > 0)
              }
              onClick={() =>
                aiDiscovery(
                  goal,
                  JSON.stringify({
                    decisions: active?.decisions,
                    custom,
                    preserveCurrent: issues
                      .filter((x) => resolutions[keyFor(x)] === "keep")
                      .map((x) => [x.key, x.id]),
                    acceptedEdits: issues
                      .filter((x) => resolutions[keyFor(x)] === "replace")
                      .map((x) => [x.key, x.next]),
                    research: draft?.main.legacySources,
                    selected: ids,
                  }),
                )
              }
            >
              Generate a new Main revision with AI
            </button>
            <p>
              Uses the configured provider and saves a draft revision. Save
              pending editor changes first. To retain new research citations,
              stage the specification and save Main before generation. Approval
              stays separate.
            </p>
          </>
        ) : (
          <p>
            Local suggestions only. Use the discovery brief in Chat &amp; Codex
            for AI review.
          </p>
        )}
        <p>
          Suggested workflows · select only those in scope. File names are
          hints.
        </p>
        <div className={wrap}>
          {catalog.map((f) => (
            <button
              type="button"
              key={f.id}
              className={button}
              aria-pressed={ids.includes(f.id)}
              onClick={() => {
                setExisting(false);
                set(
                  ids.includes(f.id)
                    ? ids.filter((x) => x !== f.id)
                    : [...ids, f.id],
                );
              }}
            >
              {f.name}
            </button>
          ))}
        </div>
        <label className="block">
          Custom journeys · key | name | actor | step &gt; step | exception |
          expected result
          <textarea
            rows={2}
            placeholder="renew | Renew loan | Reader | Open loan > Extend due date | Reserved copy | Renew only eligible loans"
            className={field}
            value={custom}
            onChange={(e) => {
              define(e.target.value);
              setExisting(false);
            }}
          />
        </label>
        {draft && (
          <>
            <p>
              {draft.main.requirements.length} proposed workflows ·{" "}
              {draft.gaps.length} dependencies to consider
            </p>
            {draft.gaps.map((x) => (
              <p key={x}>{x}</p>
            ))}
          </>
        )}
      </div>
      {tab === 1 && (
        <>
          <p>
            Dated reference examples appear for supported domains. Refresh
            research in ChatGPT using a sanitized description. Paste dated
            findings here. Sources are supplied by the reviewer and require
            verification.
          </p>
          <p className="rounded-lg border p-3">{researchPrompt}</p>
          <label className="block">
            One observation per line
            <textarea
              className={field}
              rows={5}
              value={research}
              onChange={(e) => {
                enter(e.target.value);
                setExisting(false);
              }}
            />
          </label>
          {draft?.main.legacySources.map((x) => (
            <p className="rounded-lg border p-3" key={x}>
              {x}
            </p>
          ))}
        </>
      )}
      {result instanceof Error && (!existing || tab < 2 || tab === 3) && (
        <p role="alert">{result.message}</p>
      )}
      {tab === 3 && !flow && (
        <p>
          No matching prototype. Review the current requirements in
          Specification.
        </p>
      )}
      {tab === 3 && flow && (
        <>
          <select
            className={field}
            aria-label="Prototype workflow"
            value={flow.id}
            onChange={(e) => pick(e.target.value)}
          >
            {previewFlows.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          {flow.id === "close" && policy ? (
            <MonthPreview
              key={JSON.stringify([month, policy])}
              start={month ?? sampleMonth}
              fromBrief={!!month}
              reopenRole={policy.reopenRole}
              recognition={policy.recognition}
              blocked={simulationBlocked}
            />
          ) : scenario ? (
            <JourneyPreview
              key={JSON.stringify([scenario.id, policy])}
              flow={scenario}
              full={policy?.full}
              disabledRule={simulationBlocked}
            />
          ) : (
            <Prototype key={JSON.stringify(flow)} flow={flow} />
          )}
        </>
      )}
      {[2, 4, 5, 6].includes(tab) && main && (
        <div className={wrap}>
          <button
            type="button"
            className={button}
            aria-pressed={existing}
            onClick={() => setExisting(true)}
          >
            Current editor
          </button>
          <button
            type="button"
            className={button}
            aria-pressed={!existing}
            onClick={() => setExisting(false)}
          >
            Preview additions
          </button>
        </div>
      )}
      {tab === 2 && active && (
        <>
          <p>{title}</p>
          {warnings.map((x) => (
            <p key={x} role="alert">
              {x}
            </p>
          ))}
          {!existing && (
            <>
              <p>
                Existing purpose stays unchanged. Review each matching ID before
                staging. Edit existing items in Main below.
              </p>
              {issues.map((issue) => (
                <fieldset
                  key={issue.key + ":" + issue.id}
                  className="min-w-0 space-y-2 rounded-lg border p-3"
                >
                  <legend>{issue.id} · changed</legend>
                  {(["keep", "replace"] as const).map((choice) => (
                    <label key={choice} className="block">
                      <input
                        type="radio"
                        name={issue.key + ":" + issue.id}
                        checked={resolutions[keyFor(issue)] === choice}
                        onChange={() =>
                          choose({ ...resolutions, [keyFor(issue)]: choice })
                        }
                      />{" "}
                      {choice === "keep" ? "Keep current" : "Use proposed"}
                      <pre className="overflow-auto whitespace-pre-wrap text-xs">
                        {JSON.stringify(
                          choice === "keep" ? issue.prior : issue.next,
                          null,
                          2,
                        )}
                      </pre>
                    </label>
                  ))}
                </fieldset>
              ))}
              <button
                type="button"
                className={button}
                disabled={
                  disabled ||
                  lost.length > 0 ||
                  pending ||
                  !!(main && brief !== main.brief)
                }
                onClick={() => {
                  onDraft(active);
                  map("");
                  setExisting(true);
                  say(
                    "Unsaved Main updated. Review and save in the editor below.",
                  );
                }}
              >
                Stage in Main editor
              </button>
            </>
          )}
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap font-sans">
            {
              documentText(
                active,
                design!,
                existing ? [] : draft?.gaps || [],
                checks,
              ).split("\n\nProposed architecture\n")[0]
            }
          </pre>
        </>
      )}
      {tab === 4 && design && (
        <>
          <p>
            Proposed architecture · existing designs stay intact. Reconcile with
            the saved Main before mapping implementation units.
          </p>
          {existing && revision && !dirty && onBlueprint && (
            <details className="space-y-2 rounded-lg border p-3">
              <summary>Map criteria to existing code and tests</summary>
              <p>
                Inspect the repository in Audit. One line per criterion. Include
                all criteria for each selected requirement. This proposes
                modifications and static presence checks only.
              </p>
              {reports.map((r) => (
                <p key={r.repositoryId}>
                  {r.repositoryId} · {r.head}
                </p>
              ))}
              <label>
                Criterion ID | repository ID | full revision | source path |
                test path | expected test text
                <textarea
                  className={field}
                  value={mapping}
                  onChange={(e) => map(e.target.value)}
                />
              </label>
              {binding instanceof Error ? (
                <p role="alert">{binding.message}</p>
              ) : (
                <p>{binding?.units.length} proposed units</p>
              )}
            </details>
          )}
          <button
            type="button"
            disabled={
              !binding ||
              binding instanceof Error ||
              !onBlueprint ||
              !existing ||
              !revision ||
              dirty ||
              disabled
            }
            className={button}
            onClick={() => {
              if (binding && !(binding instanceof Error))
                onBlueprint?.(binding);
              say(
                "Unsaved architecture staged. Review repository bindings and add implementation units below.",
              );
            }}
          >
            Stage first design from saved Main
          </button>
          {[
            design.overview,
            ...design.components.map((c) => c.description),
            ...design.interfaces,
            ...design.security,
            ...design.dataMigrations,
            ...design.operations,
          ].map((x, i) => (
            <p key={i}>{x}</p>
          ))}
        </>
      )}
      {tab === 5 && (
        <>
          {financePreview && (
            <section className="space-y-2 rounded-xl border p-3">
              <h3 className="font-semibold">Finance example checks</h3>
              <p className="text-sm">
                Synthetic component tests only. Repository implementation, real
                balances and accountant acceptance remain unverified.
              </p>
              {exampleTests.map((t) => (
                <p key={t.name}>
                  {t.passed ? "Passed" : "Failed"} · {t.name}
                </p>
              ))}
            </section>
          )}
          <label className="block">
            Inspect selected source and tests locally
            <input
              type="file"
              multiple
              className={field}
              onChange={async (e) => {
                const files = Array.from(e.target.files ?? []),
                  attemptId = ++readId.current;
                inspect([]);
                say("");
                try {
                  if (
                    files.length > 80 ||
                    files.some((f) => f.size > 400000) ||
                    files.reduce((n, f) => n + f.size, 0) > 4000000
                  )
                    throw Error(
                      "Inspect up to 80 source files, 400 KB each and 4 MB total.",
                    );
                  const inputs = await Promise.all(
                    files.map(async (f) => ({
                      path: f.name,
                      body: await f.text(),
                    })),
                  );
                  if (attemptId === readId.current)
                    inspect(inspectSources(inputs));
                } catch (err) {
                  if (attemptId === readId.current)
                    say(
                      err instanceof Error
                        ? err.message
                        : "Cannot inspect these files.",
                    );
                }
              }}
            />
          </label>
          <p>
            Local source is unbound. Only filenames, declarations and review
            hints enter the report. Do not include secrets. Use the pinned Codex
            inspection for revision evidence.
          </p>
          {!active && summary(scan).map((x, i) => <p key={i}>{x}</p>)}
          <div className={wrap}>
            {view.repositories.map((r) => (
              <button
                type="button"
                className={button}
                key={r.id}
                disabled={disabled || checking}
                onClick={() => run(r.id)}
              >
                Inspect {r.name}
              </button>
            ))}
          </div>
          {error && <p role="alert">{error}</p>}
          <p>
            Connected inventory checks paths. Local checks identify patterns and
            declarations. Inspect code and run checks before confirming
            behavior.
          </p>
          {view.repositories
            .filter((r) => !reports.some((i) => i.repositoryId === r.id))
            .map((r) => (
              <p key={r.id}>{r.name} · not inspected</p>
            ))}
          {checks.map((x, i) => (
            <p key={i}>{x}</p>
          ))}
          <h4>Revision history</h4>
          {view.documents.map((d) => (
            <p key={d.id}>
              {d.kind} v{d.version} · {d.contentHash}
            </p>
          ))}
        </>
      )}
      {tab === 6 && (
        <>
          <div className={wrap}>
            <button
              type="button"
              className={button}
              onClick={() =>
                save(
                  "discovery-brief.txt",
                  discoveryInstruction +
                    "\n" +
                    researchPrompt +
                    "\nReturn the same JSON fields. Add missing journeys under custom as key | screen | actor | action > action | exception | expected result. Keep source dates and HTTPS links. Proposals only.\n" +
                    JSON.stringify(input, null, 2),
                )
              }
            >
              Download AI discovery brief
            </button>
            <button
              type="button"
              className={button}
              disabled={!plan || plan.exportBlocked}
              onClick={() =>
                save(
                  "codex-scope.json",
                  JSON.stringify(
                    {
                      ...plan,
                      localExamples: exampleTests,
                      implementationVerified: false,
                      acceptanceVerified: false,
                    },
                    null,
                    2,
                  ),
                )
              }
            >
              Download scoped Codex tasks
            </button>
          </div>
          <p>
            The exported tasks are for review only. Open questions, missing
            sources and approval requirements remain in the packet. Download the
            input JSON for ChatGPT. Keep project and version unchanged. Return
            only the input fields. Review private content before sharing.
            Imported suggestions never grant approval.
          </p>
          <button
            type="button"
            className={button}
            onClick={() =>
              save("diversify-input.json", JSON.stringify(input, null, 2))
            }
          >
            Download input JSON
          </button>
          <label className="block">
            Paste edited input JSON
            <textarea
              className={field}
              rows={3}
              value={packet}
              onChange={(e) => paste(e.target.value)}
            />
          </label>
          <button
            type="button"
            className={button}
            onClick={() =>
              attempt(() => {
                const p = readPacket(packet, projectId, view.head.stateVersion);
                edit(p.brief);
                enter(p.research);
                define(p.custom);
                record(p.decisions ?? "");
                choose({});
                set(p.ids);
                setExisting(false);
                go(0);
                say("Imported into preview only.");
              })
            }
          >
            Replace temporary inputs and preview
          </button>
          {report && (
            <pre className="max-h-96 overflow-auto whitespace-pre-wrap font-sans">
              {report}
            </pre>
          )}
        </>
      )}
      {report && (
        <div className={wrap}>
          <button
            type="button"
            className={button}
            onClick={() => attempt(() => printReport(report))}
          >
            Print / Save PDF
          </button>
          <button
            type="button"
            className={button}
            onClick={() => save("diversify-review.txt", report)}
          >
            Download review and Codex plan
          </button>
        </div>
      )}
      <p role="status">{notice}</p>
    </div>
  );
}
