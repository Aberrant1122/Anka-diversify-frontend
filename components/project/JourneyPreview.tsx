"use client";
import { useState } from "react";
import { advance, workflows } from "../../lib/discovery";

type Flow = (typeof workflows)[number];
const btn =
  "min-h-11 rounded-lg border px-3 py-2 font-medium hover:bg-muted aria-pressed:bg-primary aria-pressed:text-primary-foreground disabled:opacity-50";
const group = "flex flex-wrap gap-2 items-center";
export function JourneyPreview({ flow: w }: { flow: Flow }) {
  const [index, move] = useState(0),
    [role, as] = useState(w.actors[0]),
    [state, change] = useState("normal"),
    [phone, size] = useState(true),
    [values, edit] = useState(w.samples),
    [exception, hold] = useState(false);
  const done = index === w.actions.length;
  const current = w.actors[index];
  const visible =
    state !== "blocked" && state !== "empty" && (done || role === current);
  const next = advance(
    w,
    index,
    role,
    state,
    !exception && values.every((x) => x.trim()),
  );
  function reset() {
    move(0);
    as(w.actors[0]);
    edit(w.samples);
    hold(false);
    change("normal");
  }
  return (
    <section className="space-y-3">
      <div className={group}>
        {["Phone", "Desktop"].map((l, j) => (
          <button
            type="button"
            key={l}
            className={btn}
            aria-pressed={phone === (j === 0)}
            onClick={() => size(!j)}
          >
            {l}
          </button>
        ))}
        <select
          className="min-h-11 max-w-full rounded-lg border bg-background px-2"
          aria-label="Act as"
          value={role}
          onChange={(e) => as(e.target.value)}
        >
          {w.roles.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <div className={group}>
        {["normal", "empty", "blocked", "interrupted"].map((x) => (
          <button
            type="button"
            key={x}
            className={btn}
            aria-pressed={state === x}
            onClick={() => {
              if (done || x === "empty") reset();
              change(x);
            }}
          >
            {x}
          </button>
        ))}
      </div>
      <div
        className={
          "mx-auto overflow-hidden rounded-2xl border bg-background shadow-sm " +
          (phone ? "max-w-[365px]" : "")
        }
      >
        <header className="bg-slate-900 p-4 text-white">
          <p className="text-xs uppercase tracking-widest">
            Sample 017 · {role}
          </p>
          <h4 className="text-xl font-semibold">{w.name}</h4>
        </header>
        <div className={phone ? "" : "grid sm:grid-cols-[2fr_3fr]"}>
          <ol className="space-y-4 bg-muted/50 p-4">
            {w.actions.map((step, i) => (
              <li
                key={step}
                className={index === i ? "font-bold" : "text-muted-foreground"}
              >
                {i < index ? "✓ " : i + 1 + ". "}
                {step}
                <span className="block text-xs">{w.actors[i]}</span>
              </li>
            ))}
          </ol>
          <div className="min-w-0 space-y-3 p-4" aria-live="polite">
            {state === "empty" ? (
              <button type="button" className={btn} onClick={reset}>
                Load sample
              </button>
            ) : state === "blocked" ? (
              <>
                <p>Access denied. Changes are paused.</p>
                <button
                  type="button"
                  className={btn}
                  onClick={() => change("normal")}
                >
                  Simulate restored access
                </button>
              </>
            ) : !visible ? (
              <>
                <p>
                  Waiting for {current}. This role cannot advance the record.
                </p>
                <button
                  type="button"
                  className={btn}
                  onClick={() => as(current)}
                >
                  Continue as {current}
                </button>
              </>
            ) : (
              <>
                {w.fields.map((name, i) => (
                  <label key={name} className="block text-xs font-medium">
                    {name}
                    <input
                      className="mt-1 block min-h-11 w-full rounded-lg border bg-background px-3 text-base"
                      disabled={i !== index || state !== "normal" || exception}
                      value={values[i]}
                      onChange={(e) =>
                        edit(
                          values.map((x, j) => (i === j ? e.target.value : x)),
                        )
                      }
                    />
                  </label>
                ))}
                {done ? (
                  <>
                    <p className="font-bold">Expected result</p>
                    <p>{w.outcome}</p>
                    <p>{w.guard}</p>
                  </>
                ) : state === "interrupted" ? (
                  <>
                    <p>Connection interrupted. Sample edits retained.</p>
                    <button
                      className={btn}
                      type="button"
                      onClick={() => change("normal")}
                    >
                      Resume saved step
                    </button>
                  </>
                ) : exception ? (
                  <>
                    <p className="font-semibold">{w.exception}</p>
                    <p>{w.recover}</p>
                    <button
                      type="button"
                      className={btn}
                      onClick={() => hold(false)}
                    >
                      Simulate resolution
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className={btn}
                      aria-pressed
                      disabled={next === index}
                      onClick={() => move(next)}
                    >
                      {w.actions[index]}
                    </button>
                    <button
                      type="button"
                      className={btn}
                      onClick={() => hold(true)}
                    >
                      Try exception
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
      <button className="underline" type="button" onClick={reset}>
        Reset simulation
      </button>
      <p>
        Illustrative data and handoffs only. Validate business rules,
        persistence and permissions in the product.
      </p>
    </section>
  );
}
