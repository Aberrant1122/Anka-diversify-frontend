"use client";
import { useState } from "react";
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
  mergeMain,
  reviewMap,
  simulate,
  readPacket,
  blueprint,
} from "../../lib/studio";
import { documentText, researchPrompt } from "../../lib/studio-report";

type Props = {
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
          ) : role !== flow.roles[step % flow.roles.length] ? (
            <button
              type="button"
              className={button}
              onClick={() => as(flow.roles[step % flow.roles.length])}
            >
              Continue as {flow.roles[step % flow.roles.length]}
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
        Illustrative role rotation only. Confirm actual permissions and handoffs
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
  const [tab, go] = useState(0),
    [goal, edit] = useState(brief || main?.brief || ""),
    [research, enter] = useState(""),
    [custom, define] = useState(""),
    [packet, paste] = useState(""),
    [notice, say] = useState(""),
    [choice, pick] = useState(""),
    [manual, set] = useState<string[] | null>(null),
    [existing, useExisting] = useState(!!main);
  const ids = manual ?? discover(goal, []);
  const input = {
    project: projectId,
    version: view.head.stateVersion,
    brief: goal,
    ids,
    research,
    custom,
  };
  const revision = view.documents.find((d) => d.id === view.head.mainId);
  const result = (() => {
    try {
      return compileProduct(goal, ids, compareSources(research), custom);
    } catch (e) {
      return e instanceof Error ? e : new Error("Check inputs.");
    }
  })();
  const draft = result instanceof Error ? null : result;
  const active =
    existing && main ? main : draft ? mergeMain(main, draft.main) : null;
  const design = active
    ? blueprint(
        active,
        existing && revision && !dirty
          ? { id: revision.id, hash: revision.contentHash }
          : { id: "preview", hash: "unbound" },
        view.repositories,
      )
    : null;
  const checks = active
    ? reviewMap(active, existing && !dirty ? architecture : null, reports)
    : [];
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
        documentText(active, design, existing ? [] : draft?.gaps || [], checks)
      : "";
  const flow =
    draft?.selected.find((x) => x.id === choice) || draft?.selected[0];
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
    <div className="mt-4 min-w-0 space-y-4">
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
        Session inputs are temporary. Download the input packet before leaving
        or saving a revision. No actions run in other products.
      </p>
      {tab === 0 && (
        <>
          <label className="block font-semibold">
            What should the product let people do?
            <textarea
              className={field}
              rows={3}
              value={goal}
              onChange={(e) => {
                edit(e.target.value);
                useExisting(false);
              }}
            />
          </label>
          <div className={wrap}>
            <button
              type="button"
              className={button}
              onClick={() => {
                useExisting(false);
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
                useExisting(false);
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
                  useExisting(false);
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
                useExisting(false);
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
        </>
      )}
      {tab === 1 && (
        <>
          <p>
            Research in ChatGPT using a sanitized description. Paste dated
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
                useExisting(false);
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
      {tab === 3 && flow && draft && (
        <>
          <select
            className={field}
            aria-label="Prototype workflow"
            value={flow.id}
            onChange={(e) => pick(e.target.value)}
          >
            {draft.selected.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <Prototype key={JSON.stringify(flow)} flow={flow} />
        </>
      )}
      {[2, 4, 5, 6].includes(tab) && main && (
        <div className={wrap}>
          <button
            type="button"
            className={button}
            aria-pressed={existing}
            onClick={() => useExisting(true)}
          >
            Current editor
          </button>
          <button
            type="button"
            className={button}
            aria-pressed={!existing}
            onClick={() => useExisting(false)}
          >
            Preview additions
          </button>
        </div>
      )}
      {tab === 2 && active && (
        <>
          <p>{title}</p>
          {!existing && (
            <>
              <p>
                Existing purpose, decisions and matching IDs stay unchanged.
                Edit existing items in Main below.
              </p>
              <button
                type="button"
                className={button}
                disabled={disabled || !!(main && brief !== main.brief)}
                onClick={() => {
                  onDraft(active);
                  useExisting(true);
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
          <button
            type="button"
            disabled={
              !onBlueprint || !existing || !revision || dirty || disabled
            }
            className={button}
            onClick={() => {
              onBlueprint?.(design);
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
            Path and coverage review only. Inspect code and run checks before
            confirming behavior.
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
          <p>
            Download the input JSON for ChatGPT. Keep project and version
            unchanged. Return only the six input fields. Review private content
            before sharing. Imported suggestions never grant approval.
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
                set(p.ids);
                useExisting(false);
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
