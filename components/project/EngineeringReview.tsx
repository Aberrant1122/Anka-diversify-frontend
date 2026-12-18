"use client";
import {useRef,useState} from "react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {workspaceRequest} from "@/lib/workspace-api";
import type {NativeRecord} from "./NativeAssignmentPanel";

const labels:Record<string,string>={active:"Resume",blocked:"Mark blocked",reassigned:"Transfer session",review:"Submit for review",changes:"Request changes",approved:"Approve implementation",deployed:"Record deployment",closed:"Accept outcome and close",cancelled:"Cancel and release scope"};
import {inspectRelease} from "@/lib/github-release";
function Inspect({index,commit}:{index:number;commit:string}){
 const [message,show]=useState(""),[pending,wait]=useState(false);
 return <div className="my-2">
 <Button type="button" variant="outline" disabled={pending} onClick={async e=>{
  const form=e.currentTarget.form;if(!form)return;
  const input=(key:string)=>form.elements.namedItem(key+index) as HTMLInputElement;
  const url=input("pull").value.trim();
  wait(true);show("Reading public GitHub records…");
  try{
    const evidence=await inspectRelease(url,commit);
    if(!form.isConnected||input("pull")?.value.trim()!==url){show("URL changed. Check again.");return;}
    if(!input("checks").value)input("checks").value=evidence.checks;
    if(evidence.deployment&&!input("deployment").value&&!input("environment").value){
      input("deployment").value=evidence.deployment;
      input("environment").value=evidence.environment;
    }
    show(evidence.summary);
  }catch(err){show(err instanceof Error?err.message:"Unable to read GitHub");}
  finally{wait(false);}
 }}>Check public GitHub PR</Button>
 <p role="status" className="text-sm">{message}</p></div>
}
const fields=["pull","checks","deployment","environment","migration","rollback"];
export function Review({record,projectId,version,disabled,refresh}:{record:NativeRecord;projectId:string;version:number;disabled:boolean;refresh:()=>Promise<void>}){
 const [choice,choose]=useState(""),[busy,setBusy]=useState(false),[msg,setMsg]=useState("");
 const attempt=useRef({key:"",body:""});
 const actions=record.actions||[];
 const gaps=record.criteria.filter(c=>c.status!=="PASSED");
 const deployment=record.history?.slice().reverse().find(h=>h.state==="deployed");
 const rolledForward=record.repositoryCommits?.some(r=>r.commits.length!==1||!deployment?.release.some(x=>x.repositoryId===r.repositoryId&&x.commit===r.commits[0]));
 const next=!record.authorityCurrent?"Scope changed. Refresh the approved documents.":record.accepted?"Owner acceptance recorded.":gaps.length?gaps.length+" criteria still need passing evidence.":!deployment?"Check review, host deployment and rollback evidence.":rolledForward||record.state!=="deployed"?"Recheck the release against the current implementation.":"Deployment recorded. Verify the journey with a user before closing.";
 const save=async(form:HTMLFormElement)=>{
  if(busy||disabled)return;
  setBusy(true);setMsg("");
  try{
   const data=new FormData(form),read=(k:string)=>String(data.get(k)||"").trim();
   const release=choice==="deployed"?record.repositoryCommits.map(({repositoryId,commits},i)=>({repositoryId,commit:commits[0],...Object.fromEntries(fields.map(k=>[k,read(k+i)]))})):[];
   const payload={expectedStateVersion:version,state:choice,session:read("session"),note:read("note"),release};
   const body=JSON.stringify(payload);
   if(attempt.current.body!==body)attempt.current={body,key:crypto.randomUUID()};
   await workspaceRequest(projectId,"/native-assignments/"+record.id+"/decision",{...payload,idempotencyKey:attempt.current.key});
   await refresh();choose("");setMsg("Decision recorded");
  }catch(e){setMsg(e instanceof Error?e.message:"Refresh to confirm the decision before retrying");}finally{setBusy(false);}
 };
 return <section className="space-y-3 rounded-lg border bg-muted/20 p-4">
 <p className="text-sm font-semibold uppercase tracking-wide">{record.state||"Assignment"} · {record.session||record.context.sessionReference}</p>
 <p role="note">{next}</p>
 {record.history?.map(h=><details key={h.version}><summary>{h.state} · {h.at}</summary><p className="break-words">{h.note} · {h.session}</p>
 {h.release.map(r=><dl key={r.repositoryId} className="break-all">{Object.entries(r).map(([k,v])=><div key={k}><dt className="font-medium">{k}</dt><dd>{v}</dd></div>)}</dl>)}</details>)}
 {actions.length>0&&<form onSubmit={e=>{e.preventDefault();void save(e.currentTarget);}}>
 <fieldset className="space-y-2" disabled={busy||disabled}>
 <select aria-label="Next decision" className="w-full rounded border bg-background p-2" value={choice} onChange={e=>choose(e.target.value)}>
 <option value="">Choose next action</option>{actions.map(k=><option key={k} value={k}>{labels[k]}</option>)}</select>
 {choice&&<div key={choice} className="space-y-2">
 {choice==="reassigned"&&<Input name="session" placeholder="New session reference" required/>}
 {choice==="deployed"&&record.repositoryCommits.map((r,i)=><fieldset key={r.repositoryId}><legend className="break-all">{r.repositoryId} · {r.commits[0]}</legend>
 {fields.map((k,j)=><label key={k} className="block">{["GitHub pull request URL","Passing checks reference","Deployment ID","Environment","Migration result or none","Rollback reference"][j]}<Input required name={k+i} maxLength={350}/></label>)}<Inspect index={i} commit={r.commits[0]}/></fieldset>)}
 <textarea className="w-full rounded border bg-background p-2" required name="note" maxLength={2000} placeholder={choice==="closed"?"What did you test on the deployed version?":"Decision and supporting evidence"}/>
 <label className="block"><input required type="checkbox"/> I confirm this owner-reported action. It does not execute or publish code.</label>
 <Button type="submit">{labels[choice]}</Button></div>}
 </fieldset></form>}
 {msg&&<p role="status">{msg}</p>}</section>;
}