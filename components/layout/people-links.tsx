"use client"
import {useEffect,useState} from "react"
import {useAuth} from "@/context/AuthContext"
import Link from "next/link"
type Row={id:string,projectId:string,work:string,title:string,status:string,delivery:string}
export function PeopleLinks(){
 const {user}=useAuth()
 const [open,toggle]=useState(false)
 const [result,set]=useState<{owner:string,rows:Row[]|null}>()
 const id=user?.id
 useEffect(()=>{
   if(!id||!open)return
   const token=localStorage.getItem("authToken")
   if(!token)return
   const ctrl=new AbortController()
   const url=(process.env.NEXT_PUBLIC_API_URL||"http://localhost:3001/api").replace(/\/$/,"")+"/people/work"
   async function load(){
    try{
      const r=await fetch(url,{headers:{Authorization:"Bearer "+token},signal:ctrl.signal,cache:"no-store"})
      if(!r.ok)throw Error()
      const data=await r.json()
      if(!ctrl.signal.aborted&&token===localStorage.getItem("authToken"))set({owner:String(id),rows:data.rows})
    }catch{if(!ctrl.signal.aborted)set({owner:String(id),rows:null})}
   }
   void load()
   return ()=>ctrl.abort()
 },[id,open])
 const rows=result?.owner===String(id)?result?.rows:undefined
 return <section className="border-b px-4 py-2 text-sm">
  <nav className="flex flex-wrap items-center gap-4" aria-label="Anka workspaces">
   <button type="button" aria-expanded={open} onClick={()=>{set(undefined);toggle(!open)}} className="font-medium">Project Work {open?"−":"+"}</button>
   <a href="https://anka-os.vercel.app/" target="_blank" rel="noreferrer">Anka OS ↗</a>
   <a href="https://human-resource-management-production-b7d0.up.railway.app/" target="_blank" rel="noreferrer">My HR ↗</a>
  </nav>
  {open&&user?.role==="admin"&&<LinkRecord/>}
  {open&&<div className="mt-3 max-h-64 overflow-auto">{rows===null?"Connection unavailable. Your technical tasks remain here.":!rows?"Loading links…":rows.length?rows.map(r=><div key={r.id} className="flex flex-wrap justify-between gap-2 py-2">
  <Link className="underline" href={"/development/projects/"+encodeURIComponent(r.projectId)}>{r.title}</Link>
  <small>Engineering · {r.status} / Delivery · {r.delivery} · {r.work.slice(0,8)}</small></div>):"No linked delivery records in your projects."}</div>}
 </section>
}
function LinkRecord(){
 const [kind,choose]=useState("task"),[id,input]=useState(""),[code,edit]=useState(""),[feedback,set]=useState("")
 async function link(){
   if(!window.confirm("Pair this "+kind+" with the selected Anka OS record? Verify both IDs first."))return
   set("Checking…")
   try{
     const base=(process.env.NEXT_PUBLIC_API_URL||"http://localhost:3001/api").replace(/\/$/,"")
     const r=await fetch(base+"/people/link",{method:"POST",headers:{Authorization:"Bearer "+localStorage.getItem("authToken"),"Content-Type":"application/json"},body:JSON.stringify({kind,id:id.trim(),code:code.trim()})})
     if(!r.ok)throw Error()
     set("Linked. Refresh after the next sync.")
   }catch{set("Link unconfirmed. Check the source ID and Anka People first.")}
   edit("")
 }
 return <details className="mt-3 rounded-lg border p-3"><summary>Connect an account or project task</summary>
 <p className="my-2">Use a one-time code from the Anka OS owner. Only record IDs and status are shared.</p>
 <div className="flex flex-wrap gap-2">
 <select className="bg-background border p-2" aria-label="Link type" value={kind} onChange={e=>{choose(e.target.value);input("");edit("")}}><option value="task">Engineering task</option><option value="account">Team member</option></select>
 <input className="rounded border p-2" value={id} aria-label="Diversify ID" placeholder="Diversify ID" onChange={e=>input(e.target.value)}/>
 <input className="rounded border p-2" type="password" autoComplete="off" aria-label="Pairing code" value={code} placeholder="One-time code" onChange={e=>edit(e.target.value)}/>
 <button type="button" disabled={!id.trim()||code.trim().length!==36||feedback==="Checking…"} onClick={link} className="bg-primary rounded p-2 text-primary-foreground disabled:opacity-50">Verify and link</button></div>
 <p role="status">{feedback}</p></details>
}
