// Browser E2E for the Supabase status panel, driven over the Chrome DevTools Protocol.
// Uses an already-installed Chrome/Edge: no Playwright, no npm install. Node >= 22 (global WebSocket/fetch).
// Usage: node e2e_cdp.js <url-or-file-url> [path-to-chrome]
const { spawn } = require("child_process");
const fs = require("fs"), os = require("os"), path = require("path");
const target = process.argv[2];
if (!target) { console.error("usage: node e2e_cdp.js <url> [chrome]"); process.exit(2); }
const candidates = [process.argv[3], "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].filter(Boolean);
const chrome = candidates.find(p => fs.existsSync(p));
if (!chrome) { console.error("No Chrome/Edge found; pass a path as argv[3]"); process.exit(2); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9300 + Math.floor(Math.random() * 500);
const prof = fs.mkdtempSync(path.join(os.tmpdir(), "piq-e2e-"));
const proc = spawn(chrome, ["--headless=new", "--remote-debugging-port=" + PORT, "--user-data-dir=" + prof,
  "--no-first-run", "--no-default-browser-check", "--window-size=1500,1000", "about:blank"], { stdio: "ignore" });
let failures = [];
const check = (name, ok, extra) => { console.log((ok ? "PASS " : "FAIL ") + name + (extra ? "  " + extra : "")); if (!ok) failures.push(name); };

(async () => {
  let list;
  for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (list.length) break; } catch (e) {} await sleep(200); }
  const ws = new WebSocket(list.find(t => t.type === "page").webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener("open", r));
  let id = 0; const pend = {}; const consoleErrors = [];
  ws.addEventListener("message", m => {
    const d = JSON.parse(m.data);
    if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; }
    if (d.method === "Runtime.exceptionThrown") consoleErrors.push(d.params.exceptionDetails.text + " " + ((d.params.exceptionDetails.exception || {}).description || ""));
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") consoleErrors.push(d.params.args.map(a => a.value || a.description).join(" "));
  });
  const send = (method, params) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; };
  await send("Runtime.enable"); await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 1000, deviceScaleFactor: 1, mobile: false });
  const gotoApproval = async () => { await ev(`document.querySelector('#navList [data-view="approval"]').click()`); await sleep(2200); };
  const panel = () => ev(`document.getElementById('cloudPanel') ? document.getElementById('cloudPanel').innerText : ''`);
  const fill = async (name) => ev(`(function(){var a=document.getElementById('ackBlocking');a.checked=true;a.dispatchEvent(new Event('change'));
    document.getElementById('apName').value=${JSON.stringify(name)};document.getElementById('apRole').value='E2E Reviewer';
    document.getElementById('btnApprove').click();})()`);

  await send("Page.navigate", { url: target }); await sleep(2500);
  await gotoApproval();
  let t = await panel();
  check("panel renders with Connected backend", /Connected/.test(t), JSON.stringify(t.split("\n").slice(0, 3)));

  await fill("E2E Persist"); await sleep(3000);
  t = await panel();
  check("success banner: Persisted to Supabase", /Persisted to Supabase/.test(t));
  const uuid = (t.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/) || [])[0];
  check("record ID shown", !!uuid, uuid);
  check("last successful DB operation + DB timestamp shown", /Last successful DB operation\s*(save decision|connectivity check|load latest)/.test(t) && !/Saved at \(database time\)\s*—/.test(t), JSON.stringify(t.split("\n").filter(l => /operation|database time/i.test(l))));
  check("not shown as local fallback", !/Browser-local fallback/.test(t));

  await ev(`localStorage.removeItem('procureiq.approval')`);
  await send("Page.reload"); await sleep(2500); await gotoApproval();
  t = await panel(); const rec = await ev(`document.getElementById('approval').innerText`);
  check("after localStorage wipe + reload: record restored from Supabase", /Loaded from Supabase/.test(t) && /E2E Persist/.test(rec), (t.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/) || [])[0] === uuid ? "same ID" : "ID differs");

  await send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await fill("E2E Offline"); await sleep(2000);
  t = await panel();
  check("offline: banner says browser-local fallback, NOT persisted", /Browser-local fallback only/.test(t) && !/Persisted to Supabase/.test(t));
  check("offline: backend flagged Unreachable", /Unreachable/.test(t));
  await send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  const overflow = await ev(`document.documentElement.scrollWidth > window.innerWidth`);
  check("no horizontal page overflow at 1500x1000", overflow === false);
  await ev(`(document.getElementById('btnClearApproval')||{click(){}}).click()`); await sleep(1500);
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false }); await sleep(300);
  check("no horizontal page overflow at 1280x720", (await ev(`document.documentElement.scrollWidth > window.innerWidth`)) === false);
  check("no console errors / exceptions", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));
  ws.close();
})().catch(e => { console.error("E2E ERROR", e.message); failures.push("error"); }).finally(() => {
  proc.kill(); try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) {}
  console.log(failures.length ? "RESULT: FAIL (" + failures.length + ")" : "RESULT: ALL PASS"); process.exit(failures.length ? 1 : 0);
});
