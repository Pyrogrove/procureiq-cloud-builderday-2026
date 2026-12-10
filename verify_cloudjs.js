// Runs the shipped cloud.js (same code as the browser) against the live project, with localStorage stubbed to an empty store.
const fs=require("fs");const store={};global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v},removeItem:k=>delete store[k]};
global.window={};new Function("window",fs.readFileSync("config.js","utf8"))(window);
new Function("window","localStorage",fs.readFileSync("cloud.js","utf8"))(window,localStorage);
const P=window.PIQCloud;(async()=>{
 console.log("enabled:",P.enabled);
 await P.save({scenario:"B",scenarioLabel:"Scenario B",supplier:"Kestrel",decision:"Approved, subject to the stated conditions",name:"Demo Judge",role:"Reviewer",notes:"cloud.js live check"});
 console.log("saved; localStorage 'procureiq.approval' present:",!!store["procureiq.approval"]);
 const r=await P.latest();console.log("restored from DB:",r.name,"|",r.supplier,"|",r.decision);
 await P.clear();console.log("after clear:",await P.latest());
})().catch(e=>{console.error("FAIL",e.message);process.exit(1)});
// Status-panel contract: connectivity, last OK op, record id/timestamp, fallback flag.
(async()=>{
 const s=P.status;
 console.log("probe:",await P.probe(),"| connected:",s.connected,"| lastOkOp:",s.lastOkOp.op);
 const d=await P.save({scenario:"A",scenarioLabel:"Scenario A",supplier:"Northgate",decision:"Rejected",name:"Status Check",role:"Reviewer",notes:""});
 console.log("save -> record id:",s.record.id===d.id,"| savedAt:",!!s.record.savedAt,"| lastSave.ok:",s.lastSave.ok);
 await P.clear();console.log("clear -> record:",s.record,"| lastSave:",s.lastSave);
 const bad=Object.assign({},window.PROCUREIQ_CLOUD);
})().catch(e=>{console.error("STATUS TEST FAIL",e.message);process.exit(1)});
