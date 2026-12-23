"use client";
import { ProductStudio } from "./ProductStudio";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  workspaceRequest,
  type WorkspaceView,
  type MainDocument,
} from "@/lib/workspace-api";
import {
  flows,
  group,
  handoffChecks,
  impact,
  plan,
  projectGaps,
  propose,
  stepForward,
  type Inventory,
  type Scenario,
} from "@/lib/product-review";
import { serverEditor } from "@/lib/workspace-drafts";
import { maintenance } from "@/lib/workflow-library";
import type { Flow } from "@/lib/product-flows";

const field =
  "mt-1 block w-full min-w-0 rounded-lg border bg-background px-3 py-2 text-base";
const button =
  "rounded-lg border px-3 py-2 font-medium min-h-11 disabled:opacity-50 hover:bg-muted";
const primary =
  "rounded-lg bg-primary px-4 py-2 text-primary-foreground font-semibold min-h-11 disabled:opacity-50";
const panel = "space-y-3 rounded-xl border bg-background p-4";
const terms = ["Discover", "Preview", "Handoff", "Maintenance"];
const options = [
  [
    "Reuse",
    "Start with the mapped workflow. Lowest effort if role and recovery rules match.",
  ],
  [
    "Configure",
    "Adjust existing permissions or routing. Verify each affected role and preserve defaults.",
  ],
  [
    "Integrate",
    "Connect an existing service. Check recurring cost, consent, outages and duplicate delivery.",
  ],
  [
    "Build",
    "Use custom logic where coverage is missing. Budget for tests, rollout, rollback and ongoing maintenance.",
  ],
];
const labels: Scenario[] = ["Standard", "Empty", "Blocked", "Interrupted"];
function Choices({
  list,
  value,
  onPick,
  name,
}: {
  list: string[];
  value: string;
  onPick: (v: string) => void;
  name: string;
}) {
  return (
    <div
      role="group"
      aria-label={name}
      className={
        list.length === 4
          ? "grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"
          : "flex flex-wrap gap-2"
      }
    >
      {list.map((x) => (
        <button
          key={x}
          type="button"
          aria-pressed={x === value}
          className={
            button +
            (x === value
              ? " border-[#35396f] bg-[#35396f] text-white hover:bg-[#434987]"
              : "")
          }
          onClick={() => onPick(x)}
        >
          {x}
        </button>
      ))}
    </div>
  );
}
const examples: Record<string, [string, string, string, string]> = {
  intake: [
    "Customer match",
    "One existing owner",
    "Ambiguous match",
    "Keep the original submission in manager review without sending anything.",
  ],
  delivery: [
    "Delivery route",
    "Receiver confirmed",
    "Receiver unavailable",
    "Return to the closer with a reason. Keep the original receipt.",
  ],
  voice: [
    "Call outcome",
    "Connected",
    "No answer",
    "Save a callback task for the same contact.",
  ],
  incoming: [
    "Caller match",
    "One assigned contact",
    "Unknown number",
    "Send to the manager queue without creating a lead.",
  ],
  campaign: [
    "Release check",
    "Copy approved",
    "Opt-out detected",
    "Exclude the recipient and recalculate the audience.",
  ],
  reply: [
    "Contact match",
    "One contact",
    "Multiple owners",
    "Keep this reply in manager review.",
  ],
  imports: [
    "Column mapping",
    "Mapped",
    "Ambiguous",
    "Hold unresolved rows for manual review.",
  ],
  review: [
    "Design inputs",
    "Current",
    "Frame changed",
    "Reopen only pages linked to the changed frame.",
  ],
  work: [
    "Project access",
    "Active",
    "Reassigned",
    "Return the item to its current contributor.",
  ],
  coverage: [
    "Availability",
    "Available",
    "Unknown",
    "Hold assignment until the person is confirmed.",
  ],
  access: [
    "Source status",
    "Verified",
    "Pending",
    "Keep this account on the follow-up list.",
  ],
  engineering: [
    "Tested commit",
    "Matches",
    "Different",
    "Hold release and retest the current version.",
  ],
};
function Preview({
  flow,
  goal,
  role,
  outcome,
  onComplete,
}: {
  flow: Flow;
  goal: string;
  role: string;
  outcome: string;
  onComplete: (label: string) => void;
}) {
  const [scenario, setScenario] = useState<Scenario>("Standard"),
    [mode, setMode] = useState("Phone"),
    [step, setStep] = useState(0),
    [recovered, recover] = useState(false);
  const [alternate, setAlternate] = useState(false);
  const example = examples[flow.id] || [
    "Review result",
    "Ready",
    "Needs review",
    "Keep the item open for " + flow.roles[flow.roles.length - 1] + " review.",
  ];
  const reset = () => {
    setAlternate(false);
    setStep(0);
    recover(false);
  };
  const failure = step === -1,
    done = step === 3;
  const error =
    scenario === "Empty"
      ? "No sample items yet."
      : scenario === "Blocked"
        ? "Permission denied. The original item is unchanged."
        : flow.exception;
  const action =
    scenario === "Empty"
      ? "Load sample"
      : scenario === "Blocked"
        ? "Return to queue"
        : flow.recover;
  const review = /Manager|Owner|Administrator/.test(role);
  function advance() {
    if (done) {
      reset();
      return;
    }
    if (failure) {
      if (scenario === "Blocked") {
        onComplete(mode + " · " + scenario);
        reset();
        return;
      }
      recover(true);
    }
    const next = stepForward(step, recovered ? "Standard" : scenario);
    if (next === 3)
      onComplete(mode + " · " + scenario + " / " + example[alternate ? 2 : 1]);
    setStep(next);
  }
  return (
    <div className="space-y-3">
      <Choices
        list={["Phone", "Desktop"]}
        value={mode}
        name="Preview width"
        onPick={(v) => {
          setMode(v);
          reset();
        }}
      />
      <Choices
        list={labels}
        value={scenario}
        name="Try a scenario"
        onPick={(s) => {
          setScenario(s as Scenario);
          reset();
        }}
      />
      <div className="rounded-xl bg-muted p-2">
        <div
          className={
            "mx-auto overflow-hidden rounded-xl border bg-background shadow-sm " +
            (mode === "Phone" ? "max-w-[360px]" : "w-full")
          }
        >
          <div className="flex flex-wrap justify-between gap-1 bg-[#292b58] px-4 py-3 text-white">
            <strong>{flow.area}</strong>
            <span>{role} · Simulation</span>
          </div>
          <div
            className={
              "gap-4 p-4 " +
              (mode === "Desktop" ? "grid md:grid-cols-[1fr_2fr]" : "space-y-3")
            }
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {review ? "Team review" : "My queue"}
              </p>
              <h4 className="font-semibold">{flow.name}</h4>
              <p className="mt-2">{goal || flow.item}</p>
            </div>
            <div className="space-y-3">
              <div className="flex gap-1">
                {flow.actions.map((a, i) => (
                  <span
                    key={a}
                    className={
                      "h-1 grow rounded " +
                      (i <= step ? "bg-primary" : "bg-muted-foreground/20")
                    }
                  />
                ))}
              </div>
              <p aria-live="polite">
                {failure
                  ? error
                  : done
                    ? alternate
                      ? example[3]
                      : outcome
                    : scenario === "Empty" && !recovered
                      ? "Queue empty"
                      : step === 0
                        ? flow.item
                        : step === 1
                          ? review
                            ? "Confirm the responsible person and team permissions."
                            : "Confirm this item is still assigned to you."
                          : "Ready for final review. No external action will run."}
              </p>
              {step === 2 && (
                <div className="space-y-2 rounded-lg border p-3">
                  <strong>{example[0]}</strong>
                  <Choices
                    name={example[0]}
                    list={example.slice(1, 3)}
                    value={example[alternate ? 2 : 1]}
                    onPick={(s) => setAlternate(s === example[2])}
                  />
                  {alternate && <p>{example[3]}</p>}
                </div>
              )}
              <button
                type="button"
                className={primary + " mr-2"}
                onClick={advance}
              >
                {failure
                  ? action
                  : done
                    ? "Start again"
                    : alternate
                      ? "Confirm exception"
                      : flow.actions[step]}
              </button>
              {!done && (
                <button type="button" className={button} onClick={reset}>
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      <p>
        Sample data only. This preview cannot send, dial, publish or change
        access.
      </p>
    </div>
  );
}
type Props = {
  aiDiscovery?: (goal:string,context:string)=>void;
  onBlueprint?: (a: import("../../lib/workspace-api").ImplementationArchitectureDocument) => void;
  projectId: string;
  view: WorkspaceView;
  main: MainDocument | null;
  brief: string;
  disabled: boolean;
  dirty: boolean;
  native: boolean;
  onDraft: (d: MainDocument) => void;
  select: (ids: string[]) => void;
};
export function ProductReview({
  aiDiscovery,
  onBlueprint,
  projectId,
  view,
  main,
  brief,
  disabled,
  dirty,
  native,
  onDraft,
  select,
}: Props) {
  const [goal, enter] = useState(""),
    [choice, pick] = useState(""),
    [tab, go] = useState(terms[0]);
  const match = plan(goal),
    flow =
      flows.find((f) => f.id === choice) || (goal.trim() ? match[0] : flows[0]);
  const [byFlow, edit] = useState<
    Record<
      string,
      {
        role: string;
        answer: string;
        test: string;
        option: string;
        preview: string[];
      }
    >
  >({});
  const details = byFlow[flow.id] || {
    role: flow.roles[0],
    answer: "",
    test: flow.outcome,
    option: "Reuse",
    preview: [],
  };
  const update = (patch: Partial<typeof details>) =>
    edit({ ...byFlow, [flow.id]: { ...details, ...patch } });
  const [message, say] = useState(""),
    [maps, setMaps] = useState<Record<string, Inventory>>({}),
    [error, warn] = useState(""),
    [checking, wait] = useState(false),
    [filter, search] = useState("");
  const serial = useRef(0),
    [expanded, expand] = useState(false);
  const saved = useMemo(() => serverEditor(view).editor, [view]);
  const state = maintenance(view);
  const gaps = projectGaps(view, goal, flow);
  const reports = view.repositories
    .map((r) => maps[r.id])
    .filter(
      (i) =>
        i &&
        i.base ===
          view.repositories.find((r) => r.id === i.repositoryId)
            ?.currentIndexedCommit,
    );
  const issue = reports.some(
    (i) =>
      i.head !== i.base ||
      i.partial ||
      i.comparison !== "same" ||
      impact(i, saved.architecture).missing.length > 0,
  );
  const grouped = useMemo(
    () =>
      Object.values(maps).map((i) => ({
        id: i.repositoryId,
        files: i.paths.map((path) => ({ path, kind: group(path) })),
      })),
    [maps],
  );
  const changeTab = (value: string) => {
    go(value);
    say("");
  };
  const run = useCallback(
    async (id: string) => {
      const attempt = ++serial.current;
      wait(true);
      warn("");
      setMaps((old) => {
        const next = { ...old };
        delete next[id];
        return next;
      });
      try {
        const data = await workspaceRequest<Inventory>(
          projectId,
          "/repositories/" + encodeURIComponent(id) + "/inventory",
        );
        if (attempt !== serial.current) return;
        if (
          data.repositoryId !== id ||
          !Array.isArray(data.paths) ||
          !data.head ||
          data.base !==
            (view.repositories.find((r) => r.id === id)?.currentIndexedCommit ??
              null)
        )
          throw Error();
        setMaps((old) => ({ ...old, [id]: data }));
      } catch {
        if (attempt === serial.current)
          warn(
            "Source unavailable or index changed. Check the project connection, reload the workspace and retry. No clean result recorded.",
          );
      } finally {
        if (attempt === serial.current) wait(false);
      }
    },
    [projectId, view.repositories],
  );
  // Reconcile previously inspected repositories when the owner returns.
  useEffect(() => {
    const recheck = () => {
      if (disabled || checking || document.visibilityState !== "visible")
        return;
      const due = view.repositories.find(
        (r) =>
          maps[r.id] && Date.now() - Date.parse(maps[r.id].observedAt) > 300000,
      );
      if (due) void run(due.id);
    };
    window.addEventListener("focus", recheck);
    const interval = window.setInterval(recheck,60000);
    return () => { window.clearInterval(interval); window.removeEventListener("focus", recheck); };
  }, [checking, disabled, maps, run, view.repositories]);
  useEffect(
    () => () => {
      serial.current++;
    },
    [],
  );
  const refs = reports.flatMap((i) =>
    [flow.source, flow.test]
      .filter((p) => p && i.paths.includes(p))
      .map((p) => i.repositoryId + " @ " + i.head + " · " + p),
  );
  const [include, includeChecks] = useState<Record<string, string[]>>({});
  const selected = include[flow.id] || [];
  const requiredChecks = handoffChecks(goal, flow);
  const add = () => {
    try {
      if (!details.answer.trim())
        throw Error("Record the proposed decision before adding it.");
      const next = propose(
        main,
        brief,
        goal,
        flow,
        details.role,
        details.option + " · " + details.answer,
        details.test,
        [
          ...refs.map((p) => "Source path observed · " + p),
          ...(refs.length
            ? []
            : [
                "Current source not verified. Check the repository before implementation.",
              ]),
          "Simulation tried · " +
            (details.preview.join(", ") || "none") +
            " · User acceptance pending.",
        ],
        selected,
      );
      onDraft(next);
      say(
        "Added to the unsaved Main draft. Review the criteria below and save a version. Architecture and approval are unchanged.",
      );
      go("Handoff");
    } catch (e) {
      say(e instanceof Error ? e.message : "Check this request.");
    }
  };
  return (
    <section
      aria-label="Product review"
      className="min-w-0 space-y-4 rounded-xl border bg-card font-sans p-3 text-sm text-card-foreground [overflow-wrap:anywhere] sm:p-5"
    >
      <ProductStudio key={projectId+"-"+view.head.stateVersion} {...{projectId,view,main,brief,disabled,dirty,onDraft,aiDiscovery,onBlueprint,reports,run,checking,error}} architecture={state.linked ? saved.architecture : null} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
            Product review
          </p>
          <h3 className="text-lg font-semibold">{flow.name}</h3>
        </div>
        <span>
          {state.main ? "Main v" + state.main : "No saved Main"} ·{" "}
          {dirty
            ? "Unsaved changes"
            : state.approved
              ? "Approved revisions"
              : "Review pending"}
        </span>
      </div>
      <Choices
        name="Review stage"
        list={terms}
        value={tab}
        onPick={changeTab}
      />
      {message && (
        <p className="rounded-lg border p-3" role="status">
          {message}
        </p>
      )}
      {issue && tab !== "Maintenance" && (
        <p role="status" className="rounded-lg border p-3">
          Source changes or incomplete evidence. Open Maintenance before
          assigning work.
        </p>
      )}
      {tab === "Discover" && (
        <>
          <label className="block font-medium">
            What should change?
            <textarea
              className={field}
              rows={2}
              value={goal}
              maxLength={1800}
              placeholder="For example, handle calls when an agent is away"
              onChange={(e) => {
                enter(e.target.value);
                pick("");
                say("");
                edit((old) =>
                  Object.fromEntries(
                    Object.entries(old).map(([k, v]) => [
                      k,
                      { ...v, preview: [] },
                    ]),
                  ),
                );
              }}
            />
          </label>
          {goal.trim() && (
            <>
              {requiredChecks.length > 0 && (
                <div className={panel}>
                  <strong>Required handoff checks</strong>
                  {requiredChecks.map((check) => (
                    <p key={check}>{check}</p>
                  ))}
                  <p>Included in the draft even if you switch workflows.</p>
                </div>
              )}
              <p>Suggested scope and related workflows</p>
              <Choices
                list={match.map((f) => f.name)}
                value={flow.name}
                name="Related workflows"
                onPick={(name) => {
                  pick(flows.find((f) => f.name === name)!.id);
                  say("");
                }}
              />
            </>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="min-w-0">
              Workflow
              <select
                className={field}
                value={flow.id}
                onChange={(e) => {
                  pick(e.target.value);
                  say("");
                }}
              >
                {flows.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.area} · {f.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Acting role
              <select
                className={field}
                value={details.role}
                onChange={(e) => update({ role: e.target.value, preview: [] })}
              >
                {flow.roles.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <div className={panel}>
              <h4 className="font-semibold">Reference behavior</h4>
              <p>{flow.seen}</p>
              <p>
                Also review ·{" "}
                {flow.dependencies
                  .map((id) => flows.find((f) => f.id === id)?.name)
                  .join(", ")}
              </p>
              {flow.source && (
                <details>
                  <summary>Code and test · {flow.base.slice(0, 8)}</summary>
                  <p>{flow.source}</p>
                  <p>{flow.test}</p>
                  <p>Reference revision · {flow.base}</p>
                </details>
              )}
              <p>
                {refs.length
                  ? refs.join(" · ")
                  : "Check this project’s current source under Maintenance."}
              </p>
            </div>
            <div className={panel}>
              <h4 className="font-semibold">Possible gaps · {gaps.length}</h4>
              <p>
                Based on saved decisions and keyword matches. Confirm each
                finding.
              </p>
              <ul className="list-disc space-y-1 pl-5">
                {gaps.slice(0, expanded ? undefined : 4).map((g, i) => (
                  <li key={i}>{g}</li>
                ))}
              </ul>
              {gaps.length > 4 && (
                <button
                  className={button}
                  type="button"
                  onClick={() => expand(!expanded)}
                >
                  {expanded ? "Show fewer" : "Review all gaps"}
                </button>
              )}
            </div>
          </div>
          <Choices
            list={options.map((o) => o[0])}
            value={details.option}
            name="Approach"
            onPick={(option) => update({ option })}
          />
          <p>{options.find((o) => o[0] === details.option)?.[1]}</p>
          <label className="block">
            {flow.question}
            <textarea
              className={field}
              aria-label="Proposed decision"
              rows={2}
              placeholder="Describe the decision and why"
              maxLength={2400}
              value={details.answer}
              onChange={(e) => update({ answer: e.target.value, preview: [] })}
            />
          </label>
          <label className="block">
            What proves success?
            <textarea
              className={field}
              rows={2}
              maxLength={1800}
              value={details.test}
              onChange={(e) => update({ test: e.target.value, preview: [] })}
            />
          </label>
          <button
            className={primary}
            type="button"
            onClick={() => changeTab("Preview")}
          >
            Try the journey
          </button>
        </>
      )}
      {tab === "Preview" && (
        <>
          <Preview
            key={flow.id + details.role}
            flow={flow}
            goal={goal}
            role={details.role}
            outcome={details.test}
            onComplete={(v) =>
              update({ preview: [...new Set([...details.preview, v])] })
            }
          />
          <fieldset className={panel}>
            <legend className="font-semibold">
              Include related checks in this change
            </legend>
            {flow.dependencies.map((id) => {
              const related = flows.find((f) => f.id === id)!;
              return (
                <label key={id} className="flex items-start gap-3 py-1">
                  <input
                    type="checkbox"
                    className="mt-1 size-4 shrink-0"
                    checked={selected.includes(id)}
                    onChange={(e) =>
                      includeChecks({
                        ...include,
                        [flow.id]: e.target.checked
                          ? [...selected, id]
                          : selected.filter((i) => i !== id),
                      })
                    }
                  />
                  <span>
                    <strong>{related.name}</strong> · {related.outcome}
                  </span>
                </label>
              );
            })}
          </fieldset>
          <p>Scenarios tried · {details.preview.join(", ") || "None yet"}</p>
          <p>{details.answer || "Return to Discover to record a decision."}</p>
          <button
            type="button"
            className={primary}
            disabled={
              disabled ||
              !goal.trim() ||
              !details.answer.trim() ||
              !details.test.trim()
            }
            onClick={add}
          >
            Add to Main draft
          </button>
        </>
      )}
      {tab === "Handoff" && (
        <div className={panel}>
          <h4 className="font-semibold">Prepare the Codex assignment</h4>
          <p>
            Assignment unconfirmed here. Check the active assignment and its
            saved scope below before coding.
          </p>
          <p>
            {dirty
              ? "Review and save your edits first."
              : !state.linked
                ? "Save Main, then link Architecture to that exact revision."
                : !state.approved
                  ? "Review the linked Architecture and approval."
                  : "Approved Main and Architecture are linked."}
          </p>
          <p>
            {state.criteria} saved criteria · {state.unmapped.length} without
            checks · {state.blockers.length} blockers
          </p>
          {state.unmapped.map((c) => (
            <p key={c.id}>
              {c.id} · {c.description}
            </p>
          ))}
          {(!reports.length || reports.length < view.repositories.length) && (
            <p>
              Live repository coverage is incomplete. Check Maintenance before
              assigning work.
            </p>
          )}
          {issue && (
            <p>
              Refresh the baseline and review repository changes before handoff.
            </p>
          )}
          {saved.main?.requirements.map((r) => (
            <div key={r.id} className="space-y-2 border-t pt-2">
              <p>{r.description}</p>
              <button
                type="button"
                className={button}
                disabled={
                  disabled ||
                  dirty ||
                  !state.linked ||
                  !state.approved ||
                  !!state.blockers.length ||
                  !!state.drift.length ||
                  issue ||
                  saved.architecture?.schemaVersion !== 1 ||
                  r.acceptanceCriteria.some((c) =>
                    state.unmapped.some((m) => m.id === c.id),
                  )
                }
                onClick={() => select(r.acceptanceCriteria.map((c) => c.id))}
              >
                Select {r.id} for preview
              </button>
            </div>
          ))}
          <p>
            {native
              ? "Preview the selected criteria below. Confirm only the files in scope, open the scoped reader and return test evidence to the same assignment."
              : "The assignment service is unavailable. A draft alone cannot authorize execution."}
          </p>
          <p>
            Record the tested commit, deployment and rollback separately. User
            acceptance requires a check on the deployed version.
          </p>
        </div>
      )}
      {tab === "Maintenance" && (
        <>
          <p>
            Compare saved specifications with the connected branch and up to
            four recent open reviews. After a scan, returning to this tab
            rechecks one source older than five minutes. This reads source paths
            only and keeps the current baseline intact.
          </p>
          {error && <p role="alert">{error}</p>}
          {!view.repositories.length && (
            <p>
              No repository connected. Link the project repository before
              scanning.
            </p>
          )}
          {view.repositories.map((r) => {
            const report = reports.find((i) => i.repositoryId === r.id),
              data = report && impact(report, saved.architecture);
            const files = grouped.find((i) => i.id === r.id)?.files || [];
            const shown = files.filter((f) =>
              (f.kind + " " + f.path)
                .toLowerCase()
                .includes(filter.trim().toLowerCase()),
            );
            return (
              <article className={panel} key={r.id}>
                <h4 className="font-semibold">
                  {r.name} · {r.currentIndexedCommit?.slice(0, 8) || "No index"}
                </h4>
                <button
                  type="button"
                  className={button}
                  disabled={checking || disabled}
                  onClick={() => void run(r.id)}
                >
                  {checking
                    ? "Checking…"
                    : report
                      ? "Check again"
                      : "Inspect repository"}
                </button>
                {report && data && (
                  <>
                    <p>
                      Branch {report.head.slice(0, 8)} · {report.comparison} ·{" "}
                      {new Date(report.observedAt).toLocaleString("en-GB", {
                        timeZone: "Asia/Karachi",
                      })}{" "}
                      PKT
                    </p>
                    {data.warnings.map((w) => (
                      <p key={w} className="font-medium">
                        {w}
                      </p>
                    ))}
                    <p>
                      {report.changed.length} changed paths ·{" "}
                      {data.units.length} affected units ·{" "}
                      {data.untracked.length} outside mapped files
                    </p>
                    {data.criteria.length > 0 && (
                      <p>Recheck criteria · {data.criteria.join(", ")}</p>
                    )}
                    {data.overlaps.map((p) => (
                      <details key={p.number}>
                        <summary>
                          Possible overlap with PR #{p.number} ·{" "}
                          {p.paths.length} paths
                        </summary>
                        {p.paths.map((path) => (
                          <p key={path}>{path}</p>
                        ))}
                      </details>
                    ))}
                    {!!data.missing.length && (
                      <details>
                        <summary>
                          Verify {data.missing.length} paths absent from the
                          source listing
                        </summary>
                        {data.missing.map((path, k) => (
                          <p key={k}>{path}</p>
                        ))}
                      </details>
                    )}
                    {report.changed.length > 0 && (
                      <details>
                        <summary>Review changed paths</summary>
                        {report.changed.map((p) => (
                          <p key={p}>
                            {p} ·{" "}
                            {data.untracked.includes(p)
                              ? "Unmapped"
                              : "In scope"}
                          </p>
                        ))}
                      </details>
                    )}
                    <details>
                      <summary>Map of {files.length} source paths</summary>
                      <label>
                        Filter by file or category
                        <input
                          value={filter}
                          className={field}
                          onChange={(e) => search(e.target.value)}
                          placeholder="Screens, access, data, services, logic, tests"
                        />
                      </label>
                      <p>{shown.length} matches · showing up to 60</p>
                      <div className="max-h-64 overflow-auto">
                        {shown.slice(0, 60).map((f) => (
                          <p key={f.path}>
                            {f.kind} · {f.path}
                          </p>
                        ))}
                      </div>
                    </details>
                    <p>Matching reference paths · verify behavior in source</p>
                    {flows
                      .filter((f) => report.paths.includes(f.source))
                      .map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          className={button}
                          onClick={() => {
                            pick(f.id);
                            changeTab("Discover");
                          }}
                        >
                          {f.name} ·{" "}
                          {report.paths.includes(f.test)
                            ? "Test located"
                            : "Verify test"}
                        </button>
                      ))}
                  </>
                )}
              </article>
            );
          })}
          <details>
            <summary>
              Review saved decisions and maintenance findings · {gaps.length}
            </summary>
            {gaps.map((g, i) => (
              <p key={i}>{g}</p>
            ))}
            {state.decisions.map((d) => (
              <p key={d.id}>
                {d.id} · {d.description}
              </p>
            ))}
          </details>
        </>
      )}
    </section>
  );
}
