// Only the public GitHub API is queried. No account token, project notes or local files leave the app.
export async function inspectRelease(url:string,commit:string,request:typeof fetch=fetch){
 const parts=/^https:\/\/github\.com\/([\w-]+)\/([\w.-]+)\/pull\/([1-9]\d*)$/.exec(url);
 if(!parts||/^\.+$/.test(parts[2]))throw Error("Enter the exact public GitHub pull request URL.");
 const root="https://api.github.com/repos/"+parts[1]+"/"+parts[2];
 async function read(path:string){
  const r=await request(root+path,{credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Error("GitHub could not confirm this public record. Check access and rate limits.");
  return r.json();
 }
 const pr=await read("/pulls/"+parts[3]);
 if(!/^[a-f0-9]{40}$/.test(commit)||pr.head?.sha!==commit)throw Error("The current PR head differs from the tested commit. Recheck before release.");
 if(!pr.merged||!/^[a-f0-9]{40}$/.test(pr.merge_commit_sha))throw Error("The tested change has no confirmed merge.");
 const merge=pr.merge_commit_sha;
 const checks=await read("/commits/"+commit+"/check-runs?per_page=100");
 if(!Array.isArray(checks.check_runs)||!checks.check_runs.length||checks.check_runs.length!==checks.total_count||
  !checks.check_runs.every((r:{head_sha:string;conclusion:string})=>r.head_sha===commit&&r.conclusion==="success"))
  throw Error("Checks are incomplete, unavailable or unsuccessful. Review them on GitHub.");
 const proof={checks:url+"/checks · "+checks.total_count+" successful · merge "+merge,deployment:"",environment:"",
  summary:"PR merged and reported check runs passed. Verify deployment with the host separately."};
 try{
  const deployments=await read("/deployments?sha="+merge+"&per_page=1");
  const d=deployments[0];
  if(d?.sha===merge&&Number.isSafeInteger(d.id)&&typeof d.environment==="string"&&d.environment){
   const statuses=await read("/deployments/"+d.id+"/statuses?per_page=1");
   if(statuses[0]?.state==="success"){
    proof.deployment="GitHub "+d.id+" · "+merge;
    proof.environment=d.environment;
    proof.summary="GitHub reports a successful deployment of this merge. Confirm the environment and business outcome.";
   }else proof.summary="Deployment has no current success. Verify the release before recording it.";
  }
 }catch{ /* Host evidence can be supplied separately. */ }
 return proof;
}
