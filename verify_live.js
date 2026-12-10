// Live verification against Supabase REST: no browser, no localStorage.
const w={};new Function("window",require("fs").readFileSync("config.js","utf8"))(w);const C=w.PROCUREIQ_CLOUD;
const H=(t)=>({apikey:C.key,"Content-Type":"application/json",...(t?{Authorization:"Bearer "+t}:{})});
const j=async(p,o)=>{const r=await fetch(C.url+p,o);const t=await r.text();return{s:r.status,b:t?JSON.parse(t):null}};
(async()=>{
 const seed=await j("/rest/v1/suppliers_seed?select=code&limit=100",{headers:H()});console.log("anon read seed:",seed.s,seed.b.length,"rows");
 const un=await j("/rest/v1/approval_decisions",{method:"POST",headers:H(),body:JSON.stringify({scenario:"A",scenario_label:"x",supplier:"x",decision:"x",decided_by:"x",role:"x"})});console.log("unauthenticated insert (expect denied):",un.s);
 const u1=await j("/auth/v1/signup",{method:"POST",headers:H(),body:"{}"});const t1=u1.b.access_token;console.log("anonymous signin:",u1.s);
 const ins=await j("/rest/v1/approval_decisions",{method:"POST",headers:{...H(t1),Prefer:"return=representation"},body:JSON.stringify({scenario:"initial",scenario_label:"Initial",supplier:"Meridian",decision:"Approved (live verify)",decided_by:"Verifier",role:"Test"})});console.log("insert:",ins.s,ins.b&&ins.b[0]&&ins.b[0].id);
 const rd=await j("/rest/v1/approval_decisions?select=decision,decided_at&order=decided_at.desc",{headers:H(t1)});console.log("read-back (new request):",rd.s,JSON.stringify(rd.b));
 const u2=await j("/auth/v1/signup",{method:"POST",headers:H(),body:"{}"});
 const rd2=await j("/rest/v1/approval_decisions?select=id",{headers:H(u2.b.access_token)});console.log("other session sees (expect 0):",rd2.b.length);
 const dl=await j("/rest/v1/approval_decisions?id=not.is.null",{method:"DELETE",headers:{...H(t1),Prefer:"return=representation"}});console.log("cleanup delete:",dl.s,dl.b.length);
})().catch(e=>{console.error("FAIL",e.message);process.exit(1)});
