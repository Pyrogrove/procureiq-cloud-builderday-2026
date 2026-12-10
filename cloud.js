/* Supabase persistence for the approval record (buildathon edition).
   Uses the public publishable key + anonymous auth; RLS scopes rows to the session.
   PIQCloud.status is the observable transaction state shown in the Approval view. */
(function () {
  var C = window.PROCUREIQ_CLOUD || {};
  var tok = null, ready = null, listeners = [];
  var status = {
    configured: !!(C.url && C.key),
    connected: null,      // null = unchecked, true = last probe/op succeeded, false = last one failed
    lastOp: null,         // { op, ok, at, error }
    lastOkOp: null,       // { op, at }  last successful database operation
    record: null,         // { id, savedAt } of the last row confirmed by the database
    lastSave: null        // { ok, at, error } outcome of the most recent save attempt
  };
  function emit() { listeners.forEach(function (f) { try { f(status); } catch (e) {} }); }
  function done(op, ok, err) {
    var at = new Date().toISOString();
    status.connected = ok;
    status.lastOp = { op: op, ok: ok, at: at, error: ok ? null : String(err && err.message || err) };
    if (ok) status.lastOkOp = { op: op, at: at };
    emit();
  }
  function h(extra) {
    var o = { apikey: C.key, "Content-Type": "application/json" };
    if (tok) o.Authorization = "Bearer " + tok;
    for (var k in extra) o[k] = extra[k];
    return o;
  }
  function session() {
    if (ready) return ready;
    ready = (function () {
      if (!C.url || !C.key) return Promise.reject(new Error("not configured"));
      try { var s = JSON.parse(localStorage.getItem("procureiq.cloudsession") || "null"); if (s && s.exp > Date.now() / 1000 + 60) { tok = s.tok; return Promise.resolve(); } } catch (e) {}
      return fetch(C.url + "/auth/v1/signup", { method: "POST", headers: h(), body: "{}" })
        .then(function (r) { if (!r.ok) throw new Error("auth " + r.status); return r.json(); })
        .then(function (j) {
          tok = j.access_token;
          try { localStorage.setItem("procureiq.cloudsession", JSON.stringify({ tok: tok, exp: j.expires_at })); } catch (e) {}
        });
    })();
    ready.catch(function () { ready = null; });
    return ready;
  }
  function api(op, path, mk) {
    return session().then(function () {
      return fetch(C.url + "/rest/v1/" + path, mk()).then(function (r) {
        if (!r.ok) throw new Error("db " + r.status);
        return r.text().then(function (t) { return t ? JSON.parse(t) : null; });
      });
    }).then(function (res) { done(op, true); return res; },
            function (e) { done(op, false, e); throw e; });
  }
  window.PIQCloud = {
    enabled: status.configured,
    status: status,
    onChange: function (f) { listeners.push(f); },
    /* Connectivity probe: authenticated read of the seed table (no side effects). */
    probe: function () {
      return api("connectivity check (read)", "suppliers_seed?select=code&limit=1", function () { return { headers: h() }; })
        .then(function () { return true; }, function () { return false; });
    },
    save: function (e) {
      return api("save decision (insert)", "approval_decisions", function () { return { method: "POST", headers: h({ Prefer: "return=representation" }), body: JSON.stringify({
        scenario: e.scenario, scenario_label: e.scenarioLabel, supplier: e.supplier, decision: e.decision,
        decided_by: e.name, role: e.role, notes: e.notes }) }; }).then(function (rows) {
          var d = rows && rows[0];
          if (!d || !d.id) throw new Error("no row returned");
          status.record = { id: d.id, savedAt: d.decided_at };
          status.lastSave = { ok: true, at: new Date().toISOString(), error: null };
          emit();
          return d;
        }, function (err) {
          status.lastSave = { ok: false, at: new Date().toISOString(), error: String(err && err.message || err) };
          emit();
          throw err;
        });
    },
    latest: function () {
      return api("load latest decision (read)", "approval_decisions?select=*&order=decided_at.desc&limit=1", function () { return { headers: h() }; }).then(function (r) {
        var d = r && r[0]; if (!d) return null;
        status.record = { id: d.id, savedAt: d.decided_at };
        emit();
        return { scenario: d.scenario, scenarioLabel: d.scenario_label, supplier: d.supplier, decision: d.decision,
          name: d.decided_by, role: d.role, notes: d.notes, at: new Date(d.decided_at).toLocaleString("en-SG"),
          _cloud: true };
      });
    },
    clear: function () {
      return api("clear decisions (delete)", "approval_decisions?id=not.is.null", function () { return { method: "DELETE", headers: h() }; })
        .then(function (r) { status.record = null; status.lastSave = null; emit(); return r; });
    }
  };
})();
