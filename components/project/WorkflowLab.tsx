"use client";
import {useState} from "react";
import {Button} from "@/components/ui/button";
import {library,draftChange,maintenance,type Discovery} from "@/lib/workflow-library";
import type {WorkspaceView} from "@/lib/workspace-api";

const field="mt-1 w-full rounded-md border bg-background px-3 py-2";
const empty:Discovery={user:"",problem:"",observed:"",proposal:"",exception:"",test:"",source:"",reason:"",prototype:"",material:true};
const prompts=[
 ["user","Who needs this?"],["problem","Which repeated problem costs them time?"],
 ["observed","What happens now?"],["source","Source and version checked"],
 ["proposal","What should change?"],["reason","Why this option? Compare reuse, configuration, integration and build cost."],
 ["exception","What can fail and how does the user recover?"],["test","What proves success?"]
] as const;
export function WorkflowLab({view,brief,append,disabled}:{view:WorkspaceView;brief:string;append:(s:string)=>void;disabled:boolean}){
 const [draft,set]=useState<Discovery>(empty),[filter,search]=useState(""),[message,say]=useState("");
 const [mobile,narrow]=useState(true),[failure,simulate]=useState(false),[step,select]=useState(0);
 const state=maintenance(view);
 const visible=library.filter(p=>[p.area,p.name,p.reuse,p.observed].join(" ").toLowerCase().includes(filter.trim().toLowerCase()));
 const preview=[draft.problem,draft.proposal,failure?draft.exception:draft.test];
 const add=()=>{
  try{
   const change=draftChange(draft);
   if(brief.includes(change))throw Error("Already in this brief.");
   const next=[brief,change].filter(Boolean).join("\n\n");
   if(next.length>100000)throw Error("Shorten the brief before adding a change.");
   append(next);say("Added to the editable brief below. Review the Main draft before saving a revision.");
  }catch(e){say(e instanceof Error?e.message:"Review this change.")}
 };
 return <div className="min-w-0 space-y-3 text-sm">
 <details className="rounded-lg border p-3">
 <summary className="cursor-pointer font-medium">Saved specification · {state.approved?"Approved revisions":state.linked?"Review revisions":"Check document links"}</summary>
 <div className="mt-3 space-y-2 break-words">
 <p>Main {state.main??"missing"} · Architecture {state.architecture??"missing"} · {state.criteria} criteria · {state.blockers.length} blocking questions</p>
 {!state.linked&&<p>Connect Architecture to the current saved Main revision before starting a change.</p>}
 {state.blockers.map(q=><p key={q.id}>Resolve · {q.question}</p>)}
 {state.drift.map(d=><p key={d.name}>{d.name} · {d.reason}. Recheck the repository before work.</p>)}
 {state.unmapped.map(c=><p key={c.id}>Missing check · {c.description}</p>)}
 {!!state.invalidated.length&&<p>Revalidate · {state.invalidated.join(", ")}</p>}
 <h4 className="font-semibold">Indexed repositories</h4>
 {view.repositories.length===0&&<p>No connected repository evidence.</p>}
 {view.repositories.map(r=><p className="break-all" key={r.id}>{r.name} · {r.currentIndexedCommit||"Unverified"}</p>)}
 <p>Indexed versions can lag behind GitHub. Compare the latest revision before release.</p>
 {state.decisions.map(d=><p key={d.id}>Recorded decision · {d.description}</p>)}
 {state.reused.map(c=><p key={c.id}>Project component · {c.description}</p>)}
 </div></details>
 <details className="rounded-lg border p-3">
 <summary className="cursor-pointer font-medium">Discover a change · Browse reusable workflows</summary>
 <div className="mt-3 space-y-4">
 <input type="search" aria-label="Find a workflow" className={field} value={filter} placeholder="Find a product, task or component" onChange={e=>search(e.target.value)}/>
 <div className="grid gap-2 md:grid-cols-2">{visible.map(p=><details key={p.area} className="min-w-0 rounded-md bg-muted/40 p-3">
 <summary className="cursor-pointer">{p.area} · {p.name}</summary>
 <div className="mt-3 space-y-2"><p>{p.observed}</p><p>{p.reuse}</p><p>{p.steps.join(" → ")}</p>
 <div className="flex flex-wrap gap-4"><a className="underline" href={p.source} target="_blank" rel="noreferrer">Source snapshot ↗</a><a className="underline" href={p.test} target="_blank" rel="noreferrer">Tests ↗</a></div>
 <Button type="button" variant="outline" onClick={()=>{set({...draft,user:draft.user||p.user,observed:draft.observed||p.observed,source:draft.source||p.source,exception:draft.exception||p.exception,test:draft.test||p.outcome,reason:draft.reason||p.reuse});say("Filled empty fields only. Recheck the source for your project.");}}>Use empty fields</Button>
 </div></details>)}</div>
 {!visible.length&&<p>No matching pattern. Start with the affected user below.</p>}
 <div className="grid gap-3 md:grid-cols-2">{prompts.map(([k,label])=><label key={k}>{label}<textarea className={field} rows={3} value={draft[k]} onChange={e=>{set({...draft,[k]:e.target.value});say("")}}/></label>)}</div>
 <label className="flex gap-2"><input type="checkbox" checked={draft.material} onChange={e=>set({...draft,material:e.target.checked})}/>Material interface change</label>
 {draft.material&&<div className="space-y-3">
 <div className="flex flex-wrap gap-2">
 <Button type="button" variant="outline" onClick={()=>narrow(!mobile)}>{mobile?"Preview desktop":"Preview phone"}</Button>
 <Button type="button" variant="outline" onClick={()=>{simulate(!failure);select(2)}}>{failure?"Show success":"Simulate a blocker"}</Button>
 </div>
 <section aria-label="Journey prototype" className={"mx-auto space-y-3 rounded-xl border bg-muted/30 p-4 break-words "+(mobile?"max-w-[360px]":"w-full")}>
 <p className="text-xs uppercase tracking-wide">Prototype · {draft.user||"User"} · {step+1} of 3</p>
 <p className="font-semibold">{["Starting point","Proposed action",failure?"Recovery":"Expected result"][step]}</p>
 <p>{preview[step]||"Complete the related field to preview this step."}</p>
 <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={()=>select(Math.max(0,step-1))} disabled={!step}>Back</Button>
 <Button type="button" onClick={()=>select((step+1)%3)}>{step===2?"Start again":"Next step"}</Button></div>
 </section>
 <label className="block">Prototype link or notes from testing both paths<textarea className={field} value={draft.prototype} onChange={e=>set({...draft,prototype:e.target.value})}/></label>
 </div>}
 <p>This sketch stays in the current view until added to the brief. Adding a proposal leaves approval and release unchanged.</p>
 <Button type="button" disabled={disabled} onClick={add}>Add proposal to brief</Button>
 {message&&<p role="status">{message}</p>}
 </div></details></div>
}
