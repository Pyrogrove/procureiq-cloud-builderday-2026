// Generates supabase/seed.sql from dashboard data (synthetic, fictional).
const fs=require("fs");const w={};new Function("window",fs.readFileSync("../dashboard/data.js","utf8"))(w);
const D=w.PROCUREIQ_DATA;const q=s=>"'"+String(s).replace(/'/g,"''")+"'";
const rows=[];for(const k of Object.keys(D.scenarios)){const sc=D.scenarios[k];
 for(const s of sc.suppliers)rows.push(`(${q(s.code+"-"+k)},${q(s.name)},${q(k)},${s.costs.net_comparable_cost},${s.code===sc.recommendation.preferred})`);}
fs.writeFileSync("supabase/seed.sql","insert into public.suppliers_seed(code,name,scenario,net_comparable_cost_sgd,recommended) values\n"+rows.join(",\n")+"\non conflict (code) do nothing;\n");
console.log(rows.length+" seed rows");
