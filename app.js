/* ProcureIQ - Procurement Decision Workspace
 * Static application shell. No network calls, no external dependencies.
 * All data comes from data.js, which is generated from analysis/data/results.json.
 * All suppliers, people, registration numbers and prices are FICTIONAL.
 *
 * This file is presentation only. It performs no financial calculation: every figure
 * is read from the generated data and formatted for display.
 */
(function () {
  "use strict";

  var D = window.PROCUREIQ_DATA;
  if (!D) { document.body.innerHTML = "<p style='padding:40px'>data.js failed to load.</p>"; return; }

  var QTY = D.baseline.quantity;

  var VIEWS = ["overview", "comparison", "risks", "evidence", "changes", "approval"];

  var state = {
    view: "overview",
    scenario: "initial",
    costView: "total",      // total | unit
    matrixScope: "all",     // all | cost | terms | scoring
    findingTab: "hidden_costs",
    evidenceSupplier: "ALL",
    approval: loadApproval(),
    drawerSupplier: null,
    lastFocus: null
  };

  /* ------------------------------ utilities ------------------------------ */

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function num(v) { return parseFloat(v); }
  function money(v) {
    var n = num(v);
    if (isNaN(n)) return "—";
    return "S$" + n.toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function moneyPlain(v) {
    var n = num(v);
    if (isNaN(n)) return "—";
    return n.toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function score(v) { return num(v).toFixed(3); }
  function $(id) { return document.getElementById(id); }
  function byCode(s, code) {
    for (var i = 0; i < s.suppliers.length; i++) if (s.suppliers[i].code === code) return s.suppliers[i];
    return null;
  }
  function sc() { return D.scenarios[state.scenario]; }
  function ranked() { return sc().suppliers.slice().sort(function (a, b) { return a.rank - b.rank; }); }
  function evidenceOf(sup, key) { return sup.score_evidence[key] || []; }
  function refsHtml(list) {
    if (!list || !list.length) return '<span class="muted tiny">—</span>';
    return list.map(function (e) { return '<span class="evref">' + esc(e.ref) + "</span>"; }).join(" ");
  }
  function snippetsHtml(list) {
    if (!list || !list.length) return "";
    return list.map(function (e) {
      return '<div class="snippet">' + esc(e.snippet) + '<div class="tiny" style="margin-top:3px;font-style:normal">' +
        '<span class="evref">' + esc(e.ref) + "</span> " + esc(e.file) + "</div></div>";
    }).join("");
  }
  function sevBadge(sev) {
    var cls = sev === "High" || sev === "Blocking" ? "badge-high"
      : sev === "Medium" ? "badge-med" : "badge-neutral";
    return '<span class="badge ' + cls + '">' + esc(sev) + "</span>";
  }
  function pillForScore(v, invert) {
    var n = num(v);
    var good = invert ? n <= 2 : n >= 4;
    var bad = invert ? n >= 4 : n <= 2;
    return good ? "pill-good" : bad ? "pill-bad" : "pill-warn";
  }
  function isInitial() { return state.scenario === "initial"; }
  function provenanceBadge() {
    return isInitial()
      ? '<span class="badge badge-live">Actual AI investigation result</span>'
      : '<span class="badge badge-pre">Precomputed scenario demonstration</span>';
  }

  /* ------------------------------ header ------------------------------ */

  function renderHeader() {
    $("brandMeta").textContent =
      D.baseline.buyer + " · " + QTY + " × business laptop · delivery deadline " +
      D.deadline_human + " · requirement " + D.baseline.requirement_ref;
    $("footerMeta").textContent =
      "Model output generated " + D.generated + " · deterministic engine analysis/model.py · " +
      "no external API, paid service or database was used.";
  }

  /* ------------------------------ scenario tabs ------------------------------ */

  function renderScenarioTabs() {
    var order = ["initial", "A", "B"];
    $("scenarioTabs").innerHTML = order.map(function (sid) {
      var m = D.scenarios[sid].meta;
      var tag = sid === "initial" ? "AI investigation" : "precomputed";
      return '<button class="tab" role="tab" id="tab-' + sid + '" data-scenario="' + sid + '" aria-selected="' +
        (sid === state.scenario) + '">' + esc(m.label) +
        '<span class="tab-tag">' + tag + "</span></button>";
    }).join("");
    var m = sc().meta;
    $("scenarioNote").innerHTML = "<strong>" + esc(m.title) + "</strong>";
    $("provChip").innerHTML = provenanceBadge() +
      (isInitial() ? "" : ' <span class="prov-chip-note">Not live AI execution</span>');
    $("sidebarProv").innerHTML = provenanceBadge() +
      (isInitial()
        ? " Produced by the agent reading the three source documents. Not simulated."
        : " Produced by re-running the same engine over amended inputs. Not live AI execution.");
  }

  /* ------------------------------ provenance ------------------------------ */

  function renderProvenance() {
    var p = D.provenance;
    $("provenanceBody").innerHTML =
      '<div class="prov-row">' +
        '<span class="prov-key">What is AI-generated</span>' +
        '<span class="prov-val">' + esc(p.investigation) + "</span></div>" +
      '<div class="prov-row">' +
        '<span class="prov-key">What is deterministic</span>' +
        '<span class="prov-val">' + esc(p.arithmetic) + "</span></div>" +
      '<div class="prov-row">' +
        '<span class="prov-key">This view</span>' +
        '<span class="prov-val">' +
          (isInitial()
            ? '<span class="badge badge-live">Actual AI investigation result</span> The initial assessment was produced by the agent reading the three source documents. It is not simulated.'
            : '<span class="badge badge-pre">Precomputed scenario demonstration</span> ' + esc(p.scenarios) +
              " This view does not represent live AI execution.") +
        "</span></div>";
  }

  /* ------------------------------ executive summary ------------------------------ */

  function renderExec() {
    var s = sc();
    var rec = s.recommendation;
    var best = byCode(s, rec.preferred);
    var second = ranked()[1];
    var badge = rec.decision.indexOf("CHANGES") >= 0
      ? '<span class="badge badge-pre">Recommendation changed</span>'
      : '<span class="badge badge-live">Initial recommendation</span>';
    var blocking = blockingQuestions().length;

    $("overviewSub").textContent =
      s.meta.label + " · " + s.meta.title + " · the decision, its commercial justification and its blocking conditions.";

    $("execSummary").innerHTML =
      '<div class="decision-top">' +
        '<div class="decision-main">' +
          '<div class="exec-eyebrow">Recommended supplier · ' + esc(s.meta.label) + "</div>" +
          '<div class="decision-name">' + esc(best.name) +
            ' <span class="decision-rank">rank 1 of 3 · score ' + score(best.weighted_total) + " of 5.000</span></div>" +
        "</div>" +
        '<div class="decision-side">' +
          '<div class="decision-cost-label">Net comparable cost</div>' +
          '<div class="decision-cost">' + money(best.costs.net_comparable_cost) + "</div>" +
          '<div class="decision-cost-note">' + money(num(best.costs.net_comparable_cost) / QTY) +
            " per unit · cash outflow " + money(best.costs.total_incl_gst) + "</div>" +
        "</div>" +
      "</div>" +
      '<h2 class="exec-headline">' + esc(rec.headline) + "</h2>" +
      '<p class="exec-summary">' + esc(rec.summary) + "</p>" +
      '<div class="exec-meta">' + badge +
        '<span class="badge badge-blue">' + esc(rec.decision) + "</span>" +
        '<span class="badge badge-neutral">Runner-up: ' + esc(second.name) +
          " (" + score(second.weighted_total) + ")</span>" +
        '<span class="badge ' + (blocking ? "badge-high" : "badge-low") + '">' +
          blocking + " blocking question" + (blocking === 1 ? "" : "s") + "</span>" +
      "</div>" +
      '<div class="exec-actions">' +
        '<button class="btn btn-primary" type="button" data-goto="approval">Review approval</button>' +
        '<button class="btn btn-outline" type="button" data-goto="changes">' +
          (isInitial() ? "What would change this" : "See what changed") + "</button>" +
        '<button class="btn btn-outline" type="button" data-evidence="' + esc(best.code) + '">Inspect evidence</button>' +
      "</div>" +
      '<div class="decision-conditions">' +
        '<div class="decision-conditions-title">Blocking questions before any commitment</div>' +
        (blocking
          ? '<ol class="cond cond-compact">' + blockingQuestions().slice(0, 2).map(function (q) {
              return "<li><strong>" + esc(q.supplier) + ".</strong> " + esc(q.question) + "</li>";
            }).join("") + "</ol>" +
            (blocking > 2
              ? '<details class="cond-more"><summary>Show the remaining ' + (blocking - 2) +
                " blocking condition" + (blocking - 2 === 1 ? "" : "s") + "</summary>" +
                '<ol class="cond cond-compact" start="3">' + blockingQuestions().slice(2).map(function (q) {
                  return "<li><strong>" + esc(q.supplier) + ".</strong> " + esc(q.question) + "</li>";
                }).join("") + "</ol></details>"
              : "")
          : '<div class="muted">No blocking questions are outstanding for this scenario.</div>') +
      "</div>";
  }

  /* ------------------------------ KPIs ------------------------------ */

  function renderKpis() {
    var s = sc();
    var best = byCode(s, s.recommendation.preferred);
    var cheapest = s.suppliers.slice().sort(function (a, b) {
      return num(a.costs.net_comparable_cost) - num(b.costs.net_comparable_cost);
    })[0];
    var advertisedCheapest = s.suppliers.slice().sort(function (a, b) {
      return num(a.advertised_headline_total) - num(b.advertised_headline_total);
    })[0];

    var items = [
      {
        label: "Recommended supplier",
        value: best.short,
        note: best.name + " · score " + score(best.weighted_total) + " of 5.000"
      },
      {
        label: "Net comparable cost",
        value: money(best.costs.net_comparable_cost),
        note: "GST-inclusive cash outflow " + money(best.costs.total_incl_gst)
      },
      {
        label: "Effective unit cost",
        value: money(num(best.costs.net_comparable_cost) / QTY),
        note: "Advertised unit price " + money(best.advertised_unit_price) +
              " (" + esc(best.advertised_unit_basis) + ")"
      },
      {
        label: "Earliest delivery",
        value: best.delivery_detail.earliest_eta_human.replace(/^\w+ /, ""),
        note: best.delivery_detail.buffer_working_days >= 0
          ? best.delivery_detail.buffer_working_days + " working-day buffer vs deadline"
          : "Misses the deadline"
      },
      {
        label: "Lowest advertised ≠ cheapest",
        value: advertisedCheapest.code === cheapest.code
          ? "Same supplier"
          : advertisedCheapest.short + " → " + cheapest.short,
        note: advertisedCheapest.code === cheapest.code
          ? "Lowest headline total (" + money(advertisedCheapest.advertised_headline_total) +
            ") is also the lowest net cost (" + money(cheapest.costs.net_comparable_cost) + ")."
          : "Lowest headline total " + money(advertisedCheapest.advertised_headline_total) +
            ", lowest net cost " + money(cheapest.costs.net_comparable_cost)
      }
    ];

    $("kpiRow").innerHTML =
      '<div class="kpi-head">Procurement key figures</div>' +
      '<dl class="kpi-list">' + items.map(function (k) {
        return '<div class="kpi-row"><dt class="kpi-label">' + esc(k.label) + "</dt>" +
          '<dd class="kpi-body"><span class="kpi-value">' + esc(k.value) + "</span>" +
          '<span class="kpi-note">' + esc(k.note) + "</span></dd></div>";
      }).join("") + "</dl>";
  }

  /* ------------------------------ cost chart ------------------------------ */

  var COST_SERIES = [
    { key: "advertised", label: "Advertised headline total", color: "#98a2b3",
      note: "What the supplier invites you to compare" },
    { key: "net", label: "Net comparable cost", color: "#1d4ed8",
      note: "Amount payable less recoverable input GST, after compliance additions" },
    { key: "gross", label: "GST-inclusive cash outflow", color: "#0e7090",
      note: "Drives cash flow, not cost" }
  ];

  function costValue(sup, key) {
    if (key === "advertised") return num(sup.advertised_headline_total);
    if (key === "net") return num(sup.costs.net_comparable_cost);
    return num(sup.costs.total_incl_gst);
  }

  function costChartHtml() {
    var s = sc();
    var perUnit = state.costView === "unit";
    var div = perUnit ? QTY : 1;
    var rows = ranked();
    var max = 0;
    rows.forEach(function (sup) {
      COST_SERIES.forEach(function (ser) {
        max = Math.max(max, costValue(sup, ser.key) / div);
      });
    });

    var W = 640, left = 132, right = 96, top = 8, barH = 14, gap = 4, groupGap = 16;
    var groupH = COST_SERIES.length * (barH + gap) + groupGap;
    var H = top + rows.length * groupH + 6;
    var plotW = W - left - right;

    var svg = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Total cost comparison by supplier">';

    for (var g = 0; g <= 4; g++) {
      var x = left + plotW * (g / 4);
      svg += '<line x1="' + x + '" y1="' + top + '" x2="' + x + '" y2="' + (H - 6) +
        '" stroke="#eaecf0" stroke-width="1"/>';
      svg += '<text class="axis-label" x="' + x + '" y="' + (H + 4) +
        '" text-anchor="middle">' + (perUnit ? Math.round(max * g / 4) : Math.round(max * g / 4 / 1000) + "k") + "</text>";
    }

    rows.forEach(function (sup, ri) {
      var y0 = top + ri * groupH;
      svg += '<text class="sup-label" x="0" y="' + (y0 + 13) + '">' + esc(sup.short) + "</text>";
      svg += '<text class="sup-sub" x="0" y="' + (y0 + 27) + '">rank ' + sup.rank + " · score " + score(sup.weighted_total) + "</text>";

      COST_SERIES.forEach(function (ser, si) {
        var v = costValue(sup, ser.key) / div;
        var w = Math.max(2, plotW * (v / max));
        var y = y0 + si * (barH + gap);
        var isBestNet = ser.key === "net" && sup.rank === 1;
        svg += '<rect x="' + left + '" y="' + y + '" width="' + w + '" height="' + barH +
          '" rx="3" fill="' + ser.color + '" opacity="' + (ser.key === "net" ? 1 : 0.78) + '">' +
          "<title>" + esc(sup.name) + " — " + esc(ser.label) + ": " + moneyPlain(v) + "</title></rect>";
        svg += '<text class="' + (isBestNet ? "bar-label" : "bar-label-muted") + '" x="' +
          (left + w + 7) + '" y="' + (y + barH - 3) + '">' + moneyPlain(v) + "</text>";
      });
    });
    svg += "</svg>";
    return svg;
  }

  function costFootHtml() {
    var s = sc();
    var perUnit = state.costView === "unit";
    var legend = COST_SERIES.map(function (ser) {
      return '<span class="legend-item"><span class="swatch" style="background:' + ser.color +
        '"></span>' + esc(ser.label) + "</span>";
    }).join("");

    var advCheapest = s.suppliers.slice().sort(function (a, b) {
      return num(a.advertised_headline_total) - num(b.advertised_headline_total);
    })[0];
    var netCheapest = s.suppliers.slice().sort(function (a, b) {
      return num(a.costs.net_comparable_cost) - num(b.costs.net_comparable_cost);
    })[0];

    return '<div class="legend" style="margin-top:0;margin-bottom:8px">' + legend + "</div>" +
      (advCheapest.code === netCheapest.code
        ? "<strong>" + esc(advCheapest.short) + "</strong> is both the lowest advertised total and the lowest net comparable cost in this scenario."
        : "<strong>" + esc(advCheapest.short) + "</strong> shows the lowest advertised headline total (" +
          money(advCheapest.advertised_headline_total) + ") but <strong>" + esc(netCheapest.short) +
          "</strong> has the lowest net comparable cost (" + money(netCheapest.costs.net_comparable_cost) +
          "). The gap is " + money(Math.abs(num(advCheapest.costs.net_comparable_cost) - num(netCheapest.costs.net_comparable_cost))) + ".") +
      (perUnit ? " Per-unit figures divide the totals by " + QTY + " units." : "");
  }

  function costToggleHtml() {
    return '<button data-costview="total" aria-pressed="' + (state.costView === "total") + '">Totals</button>' +
      '<button data-costview="unit" aria-pressed="' + (state.costView === "unit") + '">Per unit</button>';
  }

  function renderCostChart() {
    $("costMetricToggle").innerHTML = costToggleHtml();
    $("costMetricToggle2").innerHTML = costToggleHtml();
    $("costChart").innerHTML = costChartHtml();
    $("costChart2").innerHTML = costChartHtml();
    $("costFoot").innerHTML = costFootHtml();
    $("costFoot2").innerHTML = costFootHtml();
  }

  /* ------------------------------ score chart ------------------------------ */

  var CRIT_ORDER = ["cost", "delivery", "warranty", "payment", "documentation"];
  var CRIT_COLORS = {
    cost: "#1d4ed8", delivery: "#0e7090", warranty: "#6941c6",
    payment: "#b54708", documentation: "#475467"
  };

  function scoreChartHtml() {
    var rows = ranked();
    var W = 640, left = 132, right = 60, top = 8, barH = 24, groupGap = 22;
    var H = top + rows.length * (barH + groupGap) + 14;
    var plotW = W - left - right;

    var svg = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Weighted score by supplier">';
    for (var g = 0; g <= 5; g++) {
      var x = left + plotW * (g / 5);
      svg += '<line x1="' + x + '" y1="' + top + '" x2="' + x + '" y2="' + (H - 14) +
        '" stroke="#eaecf0" stroke-width="1"/>';
      svg += '<text class="axis-label" x="' + x + '" y="' + (H - 2) + '" text-anchor="middle">' + g + "</text>";
    }

    rows.forEach(function (sup, ri) {
      var y = top + ri * (barH + groupGap);
      svg += '<text class="sup-label" x="0" y="' + (y + 12) + '">' + esc(sup.short) + "</text>";
      svg += '<text class="sup-sub" x="0" y="' + (y + 25) + '">rank ' + sup.rank + "</text>";
      var cx = left;
      CRIT_ORDER.forEach(function (key) {
        var w = plotW * (num(sup.weighted_breakdown[key]) / 5);
        svg += '<rect x="' + cx + '" y="' + y + '" width="' + w + '" height="' + barH +
          '" fill="' + CRIT_COLORS[key] + '"><title>' + esc(D.criteria[key].label) + ": " +
          sup.weighted_breakdown[key] + " (raw " + sup.scores[key] + " × " + D.criteria[key].weight +
          ")</title></rect>";
        cx += w;
      });
      svg += '<text class="bar-label" x="' + (cx + 8) + '" y="' + (y + barH - 7) + '">' +
        score(sup.weighted_total) + "</text>";
    });
    svg += "</svg>";
    return svg;
  }

  function scoreLegendHtml() {
    return CRIT_ORDER.map(function (key) {
      return '<span class="legend-item"><span class="swatch" style="background:' + CRIT_COLORS[key] +
        '"></span>' + esc(D.criteria[key].label) + " (" + esc(D.criteria[key].weight) + ")</span>";
    }).join("");
  }

  function renderScoreChart() {
    $("scoreChart").innerHTML = scoreChartHtml();
    $("scoreChart2").innerHTML = scoreChartHtml();
    $("scoreLegend").innerHTML = scoreLegendHtml();
    $("scoreLegend2").innerHTML = scoreLegendHtml();
  }

  /* ------------------------------ matrix ------------------------------ */

  function matrixRows() {
    var scope = state.matrixScope;
    var out = [];

    function add(group, label, fn, opts) {
      if (scope !== "all" && scope !== group) return;
      out.push({ group: group, label: label, fn: fn, opts: opts || {} });
    }

    add("cost", "Advertised unit price", function (sup) {
      return money(sup.advertised_unit_price) + ' <span class="muted tiny">' + esc(sup.advertised_unit_basis) + "</span>";
    });
    add("cost", "Advertised headline total", function (sup) {
      return money(sup.advertised_headline_total) + ' <span class="muted tiny">' + esc(sup.advertised_headline_basis) + "</span>";
    });
    add("cost", "Net comparable cost", function (sup) {
      return "<strong>" + money(sup.costs.net_comparable_cost) + "</strong>";
    }, { cls: "num" });
    add("cost", "Effective unit cost", function (sup) {
      return money(num(sup.costs.net_comparable_cost) / QTY);
    });
    add("cost", "Recoverable input GST", function (sup) { return money(sup.costs.recoverable_input_gst); });
    add("cost", "GST-inclusive cash outflow", function (sup) { return money(sup.costs.total_incl_gst); });
    add("cost", "Added to meet the minimum requirement", function (sup) {
      var v = num(sup.costs.added_to_meet_requirement);
      return v > 0 ? '<span class="pill pill-warn">' + money(v) + "</span>" : '<span class="pill pill-good">S$0.00</span>';
    });
    add("cost", "Deposit payable on confirmation", function (sup) {
      var v = num(sup.costs.deposit_payable);
      return v > 0 ? '<span class="pill pill-bad">' + money(v) + "</span>" : '<span class="pill pill-good">None</span>';
    });
    add("cost", "Contingent exposure", function (sup) {
      if (!sup.costs.contingent_exposure.length) return '<span class="muted">None stated</span>';
      return sup.costs.contingent_exposure.map(function (c) {
        return money(c.amount_excl_gst) + ' <span class="muted tiny">' + esc(c.desc) + "</span>";
      }).join("<br>");
    });

    add("terms", "Quotation reference", function (sup) {
      return sup.quote_ref ? esc(sup.quote_ref) : '<span class="pill pill-bad">Not stated</span>';
    });
    add("terms", "Valid until", function (sup) { return esc(sup.valid_until); });
    add("terms", "UEN", function (sup) {
      return sup.uen ? esc(sup.uen) : '<span class="pill pill-bad">Not stated</span>';
    });
    add("terms", "GST registration", function (sup) {
      return sup.gst_reg ? esc(sup.gst_reg) : '<span class="pill pill-bad">Not evidenced</span>';
    });
    add("terms", "Payment terms", function (sup) { return esc(sup.payment_terms); });
    add("terms", "Warranty", function (sup) { return esc(sup.score_notes.warranty); });
    add("terms", "Deployment / imaging", function (sup) {
      var dep = sup.costs.lines.filter(function (l) { return l.key === "deployment"; })[0];
      if (dep && num(dep.amount_excl_gst) === 0) return '<span class="pill pill-good">Included</span>';
      return '<span class="pill pill-bad">Not offered</span>';
    });

    add("scoring", "Weighted total (max 5.000)", function (sup) {
      return "<strong>" + score(sup.weighted_total) + "</strong>";
    });
    CRIT_ORDER.forEach(function (key) {
      add("scoring", D.criteria[key].label + " (" + D.criteria[key].weight + ")", function (sup) {
        var raw = sup.scores[key];
        var disp = key === "cost" ? num(raw).toFixed(2) : raw;
        return '<span class="pill ' + pillForScore(raw, false) + '">' + disp + "</span> " +
          '<span class="muted tiny">→ ' + sup.weighted_breakdown[key] + "</span>";
      });
    });

    return out;
  }

  function renderMatrix() {
    var rows = ranked();
    var scopeLabels = { all: "All", cost: "Cost", terms: "Terms", scoring: "Scoring" };
    $("matrixScope").innerHTML = Object.keys(scopeLabels).map(function (k) {
      return '<button data-scope="' + k + '" aria-pressed="' + (state.matrixScope === k) + '">' +
        scopeLabels[k] + "</button>";
    }).join("");

    var defs = matrixRows();
    var html = "<table><thead><tr><th>Attribute</th>";
    rows.forEach(function (sup) {
      html += '<th class="' + (sup.rank === 1 ? "is-best" : "") + '">' +
        '<div class="matrix-sup">' + esc(sup.name) + "</div>" +
        '<div class="tiny muted" style="font-weight:500;text-transform:none;letter-spacing:0">' +
        esc(sup.doc_format) + " · rank " + sup.rank + " · " + score(sup.weighted_total) + "</div>" +
        '<button class="btn btn-outline btn-xs" type="button" data-evidence="' + esc(sup.code) +
        '" aria-label="Inspect source evidence for ' + esc(sup.name) + '">Evidence</button></th>';
    });
    html += "</tr></thead><tbody>";

    var lastGroup = null;
    var diffCount = 0;
    defs.forEach(function (def) {
      if (def.group !== lastGroup) {
        lastGroup = def.group;
        var titles = { cost: "Cost", terms: "Commercial terms and documentation", scoring: "Weighted scoring" };
        html += '<tr><td colspan="' + (rows.length + 1) + '" class="group-row">' +
          '<span class="group-title">' + titles[def.group] + "</span></td></tr>";
      }
      var cells = rows.map(function (sup) { return def.fn(sup); });
      var differs = cells.some(function (c) { return c !== cells[0]; });
      if (differs) diffCount++;
      html += '<tr class="' + (differs ? "is-diff" : "is-same") + '">' +
        '<td class="row-head"><span class="diff-dot" aria-hidden="true"></span>' + esc(def.label) +
        (differs ? '<span class="sr-only"> (suppliers differ)</span>' : "") + "</td>";
      rows.forEach(function (sup, i) {
        html += '<td class="' + (def.opts.cls || "") + " " + (sup.rank === 1 ? "is-best" : "") + '">' +
          cells[i] + "</td>";
      });
      html += "</tr>";
    });
    html += "</tbody></table>";
    $("matrix").innerHTML = html;

    $("matrixFoot").innerHTML =
      '<span class="legend-item"><span class="diff-dot is-on" aria-hidden="true"></span>' +
      diffCount + " of " + defs.length + " attributes differ between suppliers in this scope." +
      (diffCount ? "" : " No difference in the selected scope.") + "</span>" +
      '<span class="muted">Attributes without a marker are identical across all three suppliers.</span>';
  }

  /* ------------------------------ what changed ------------------------------ */

  function renderChange() {
    var s = sc();
    var init = D.scenarios.initial;
    var card = $("changeCard");

    $("changesSub").textContent = isInitial()
      ? "The initial case is the baseline. These are the triggers that would move the recommendation, and the two precomputed alternative evidence scenarios."
      : s.meta.label + " is a precomputed demonstration, reassessed independently from the same initial case. It is not live AI execution.";

    if (isInitial()) {
      var rec = s.recommendation;
      card.innerHTML =
        '<div class="card-head"><div><h2>What would change this decision</h2>' +
        '<p class="card-sub">The initial recommendation is conditional. These are the triggers that would move it.</p></div>' +
        '<span class="badge badge-live">Initial case — actual AI investigation result</span></div>' +
        '<div class="grid-2"><div class="stack">' +
          '<div class="block is-amber"><div class="block-title">Conditions that must hold</div>' +
            '<ol class="cond">' + rec.conditions.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ol></div>" +
          '<div class="block"><div class="block-title">Residual uncertainty</div>' +
            '<ul class="plain">' + rec.residual_uncertainty.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul></div>" +
          '<div class="block"><div class="block-title">GST recoverability sensitivity</div>' +
            '<div class="block-body">' + esc(rec.gst_sensitivity) + "</div></div>" +
        "</div><div class=\"stack\">" +
          '<div class="block is-blue"><div class="block-title">The two precomputed alternative evidence scenarios</div>' +
            '<div class="block-body">Scenario A removes the preferred supplier\'s ability to meet the deadline. Scenario B gives the cheapest advertised supplier materially better terms. Both are reassessed independently from this same initial case, and both are precomputed demonstrations rather than live AI execution.</div>' +
            '<div class="scenario-cards">' +
              scenarioCardHtml("A") + scenarioCardHtml("B") +
            "</div></div>" +
          '<div class="block"><div class="block-title">Fallback if the conditions are not met</div>' +
            '<div class="block-body">' + esc(rec.fallback) + "</div></div>" +
        "</div></div>";
      return;
    }

    var initBy = {};
    init.suppliers.forEach(function (x) { initBy[x.code] = x; });
    var rec2 = s.recommendation;

    var rowsHtml = s.suppliers.map(function (sup) {
      var base = initBy[sup.code];
      var cells = [];
      CRIT_ORDER.forEach(function (key) {
        var a = base.scores[key], b = sup.scores[key];
        var changed = a !== b;
        cells.push('<td class="num">' +
          (changed
            ? '<span class="muted">' + (key === "cost" ? num(a).toFixed(2) : a) + '</span> → <strong>' +
              (key === "cost" ? num(b).toFixed(2) : b) + "</strong>"
            : '<span class="muted">' + (key === "cost" ? num(b).toFixed(2) : b) + "</span>") +
          "</td>");
      });
      var costChanged = base.costs.net_comparable_cost !== sup.costs.net_comparable_cost;
      return "<tr><td class=\"row-head\">" + esc(sup.short) + "</td>" +
        '<td class="num">' + money(base.costs.net_comparable_cost) + "</td>" +
        '<td class="num">' + (costChanged ? "<strong>" + money(sup.costs.net_comparable_cost) + "</strong>"
          : '<span class="muted">' + money(sup.costs.net_comparable_cost) + "</span>") + "</td>" +
        '<td class="num">' + score(base.weighted_total) + "</td>" +
        '<td class="num"><strong>' + score(sup.weighted_total) + "</strong></td>" +
        '<td class="num">' + (sup.rank < base.rank ? '<span class="delta-up">▲ ' + base.rank + " → " + sup.rank + "</span>"
          : sup.rank > base.rank ? '<span class="delta-down">▼ ' + base.rank + " → " + sup.rank + "</span>"
          : '<span class="muted">no change</span>') + "</td>" +
        cells.join("") + "</tr>";
    }).join("");

    card.innerHTML =
      '<div class="card-head"><div><h2>What changed, and why</h2>' +
      '<p class="card-sub">Reassessed independently from the same initial case. Only the evidence named below changed; every other input is identical.</p></div>' +
      '<span class="badge badge-pre">Precomputed scenario demonstration</span></div>' +
      '<div class="block is-amber" style="margin-bottom:14px"><div class="block-title">New evidence</div>' +
        '<div class="block-body">' + esc(s.meta.new_evidence) + "</div>" +
        '<div class="tiny" style="margin-top:8px">' + s.meta.evidence_docs.map(function (d) {
          return '<a href="../' + esc(d) + '" target="_blank" rel="noopener">' + esc(d) + "</a>";
        }).join(" · ") + "</div></div>" +
      '<div class="table-wrap"><table><thead><tr>' +
        "<th>Supplier</th><th class=\"num\">Net cost (initial)</th><th class=\"num\">Net cost (now)</th>" +
        "<th class=\"num\">Score (initial)</th><th class=\"num\">Score (now)</th><th class=\"num\">Rank</th>" +
        CRIT_ORDER.map(function (k) { return '<th class="num">' + esc(D.criteria[k].label) + "</th>"; }).join("") +
      "</tr></thead><tbody>" + rowsHtml + "</tbody></table></div>" +
      '<div class="grid-2" style="margin-top:14px">' +
        '<div class="block is-blue"><div class="block-title">Why the recommendation moved</div>' +
          '<div class="block-body">' + esc(rec2.summary) + "</div>" +
          '<div class="block-body" style="margin-top:8px"><strong>Commercial and delivery implications.</strong> ' +
            esc(rec2.why_not_cheapest) + "</div></div>" +
        '<div class="block"><div class="block-title">What uncertainty remains</div>' +
          '<ul class="plain">' + rec2.residual_uncertainty.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul>" +
          '<div class="block-title" style="margin-top:12px">Conditions before any commitment</div>' +
          '<ol class="cond">' + rec2.conditions.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ol></div>" +
      "</div>" +
      (rec2.escalation ? escalationHtml(rec2.escalation) : "");
  }

  function scenarioCardHtml(sid) {
    var m = D.scenarios[sid].meta;
    var r = D.scenarios[sid].recommendation;
    var best = byCode(D.scenarios[sid], r.preferred);
    return '<div class="scenario-card">' +
      '<div class="scenario-card-head"><span class="scenario-card-name">' + esc(m.label) + "</span>" +
      '<span class="badge badge-pre">precomputed</span></div>' +
      '<div class="scenario-card-body">' + esc(m.short_evidence || m.new_evidence) + "</div>" +
      '<div class="scenario-card-out">Moves to <strong>' + esc(best.name) + "</strong> · " +
        money(best.costs.net_comparable_cost) + "</div>" +
      '<button class="btn btn-outline btn-sm" type="button" data-scenario="' + sid + '">Open ' + esc(m.label) + "</button>" +
      "</div>";
  }

  function escalationHtml(e) {
    return '<div class="block is-warn" style="margin-top:14px"><div class="block-title">' +
      '<span class="badge badge-high">Escalation</span> When no supplier can be recommended</div>' +
      '<div class="block-body"><strong>Trigger.</strong> ' + esc(e.trigger) +
      "<br><strong>Consequence.</strong> " + esc(e.consequence) + "</div>" +
      '<ul class="plain">' + e.options_for_human_decision.map(function (o) {
        return "<li>" + esc(o) + "</li>";
      }).join("") + "</ul>" +
      '<div class="block-body" style="margin-top:8px"><strong>' + esc(e.note) + "</strong></div></div>";
  }

  /* ------------------------------ explanation ------------------------------ */

  function renderExplain() {
    var s = sc();
    var rec = s.recommendation;
    var blocks = [];

    blocks.push('<div class="block is-blue"><div class="block-title">Decision</div>' +
      '<div class="block-body"><strong>' + esc(rec.decision) + "</strong> — " + esc(rec.headline) + "</div></div>");

    blocks.push('<div class="block is-warn"><div class="block-title">Conditions before any commitment</div>' +
      '<ol class="cond">' + rec.conditions.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ol></div>");

    blocks.push('<div class="block"><div class="block-title">Why the cheapest advertised offer is not chosen</div>' +
      '<div class="block-body">' + esc(rec.why_not_cheapest) + "</div></div>");

    blocks.push('<div class="block"><div class="block-title">Fallback if the conditions are not met</div>' +
      '<div class="block-body">' + esc(rec.fallback) + "</div></div>");

    blocks.push('<div class="block"><div class="block-title">GST recoverability sensitivity</div>' +
      '<div class="block-body">' + esc(rec.gst_sensitivity) + "</div></div>");

    if (rec.escalation) blocks.push('<div class="span-2">' + escalationHtml(rec.escalation) + "</div>");

    $("explain").innerHTML = '<div class="stack">' + blocks.join("") + "</div>";
  }

  /* ------------------------------ blocking ------------------------------ */

  function blockingQuestions() {
    return sc().findings.clarification_questions.filter(function (q) {
      return q.priority === "Blocking";
    });
  }

  function renderBlocking() {
    var s = sc();
    var blocking = blockingQuestions();
    var high = s.findings.hidden_costs.filter(function (x) { return x.severity === "High"; })
      .concat(s.findings.conflicting_terms.filter(function (x) { return x.severity === "High"; }));

    var html = "";
    if (blocking.length) {
      html += '<div class="block is-warn"><div class="block-title">' +
        '<span class="badge badge-high">Blocking</span> ' + blocking.length +
        " question" + (blocking.length === 1 ? "" : "s") + " that must be answered before any commitment</div>" +
        '<ol class="cond">' + blocking.map(function (q) {
          return "<li><strong>" + esc(q.supplier) + ".</strong> " + esc(q.question) +
            '<div class="tiny muted" style="margin-top:3px">' + esc(q.why) + "</div>" +
            refsHtml(q.evidence) + "</li>";
        }).join("") + "</ol></div>";
    } else {
      html += '<div class="block is-good"><div class="block-title">No blocking questions outstanding</div>' +
        '<div class="block-body">This scenario records no blocking clarification question. The conditions below still apply.</div></div>';
    }

    if (high.length) {
      html += '<div class="block is-amber" style="margin-top:12px"><div class="block-title">' +
        '<span class="badge badge-high">High</span> ' + high.length +
        " material finding" + (high.length === 1 ? "" : "s") + "</div>" +
        '<ul class="plain">' + high.map(function (x) {
          return "<li><strong>" + esc(x.supplier) + " — " + esc(x.title) + ".</strong> " +
            esc(x.detail) + (x.impact ? " <em>" + esc(x.impact) + "</em>" : "") + "</li>";
        }).join("") + "</ul></div>";
    }

    var rec = s.recommendation;
    html += '<div class="block" style="margin-top:12px"><div class="block-title">Conditions attached to this recommendation</div>' +
      '<ol class="cond">' + rec.conditions.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") +
      "</ol></div>";

    $("blocking").innerHTML = html;
    $("navCountBlocking").textContent = blocking.length ? String(blocking.length) : "";
    $("navCountBlocking").title = blocking.length + " blocking question(s)";
  }

  /* ------------------------------ risks ------------------------------ */

  function renderRisks() {
    var s = sc();
    var f = s.findings;
    var total = f.hidden_costs.length + f.conflicting_terms.length + f.missing_information.length;
    $("navCountRisks").textContent = String(total);
    $("navCountRisks").title = total + " finding(s) recorded in this investigation";

    var html = ranked().map(function (sup) {
      var items = [];
      f.hidden_costs.filter(function (x) { return x.supplier === sup.code; })
        .forEach(function (x) { items.push({ sev: x.severity, title: x.title, detail: x.detail, ev: x.evidence }); });
      f.conflicting_terms.filter(function (x) { return x.supplier === sup.code; })
        .forEach(function (x) { items.push({ sev: x.severity, title: "Conflict: " + x.title, detail: x.detail, ev: x.evidence }); });

      var dd = sup.delivery_detail;
      var delivSev = dd.on_time_qty === 0 ? "High" : (dd.conditional || dd.on_time_qty < QTY) ? "Medium" : "Low";
      var delivTitle = dd.on_time_qty === 0 ? "Cannot meet the delivery deadline"
        : dd.on_time_qty < QTY ? "Only " + dd.on_time_qty + " of " + QTY + " units by the deadline"
        : dd.conditional ? "Delivery conditional on unconfirmed stock"
        : "Meets the deadline with a " + dd.buffer_working_days + " working-day buffer";

      var high = items.filter(function (i) { return i.sev === "High"; }).length;
      var med = items.filter(function (i) { return i.sev === "Medium"; }).length;
      var docSev = sup.scores.documentation <= 1 ? "High" : sup.scores.documentation <= 2 ? "Medium" : "Low";

      return '<div class="risk-sup"><div class="risk-sup-head">' +
        '<div><div class="risk-sup-name">' + esc(sup.name) + "</div>" +
        '<div class="tiny muted">Rank ' + sup.rank + " of 3 · score " + score(sup.weighted_total) + "</div></div>" +
        '<button class="btn btn-outline btn-xs" type="button" data-evidence="' + esc(sup.code) +
        '" aria-label="Inspect source evidence for ' + esc(sup.name) + '">Evidence</button></div>' +
        '<div class="risk-chips">' +
          '<span class="badge ' + (high ? "badge-high" : "badge-low") + '">' + high + " high</span>" +
          '<span class="badge ' + (med ? "badge-med" : "badge-low") + '">' + med + " medium</span>" +
          '<span class="badge badge-' + (delivSev === "High" ? "high" : delivSev === "Medium" ? "med" : "low") +
            '">delivery ' + delivSev.toLowerCase() + "</span>" +
          '<span class="badge badge-' + (docSev === "High" ? "high" : docSev === "Medium" ? "med" : "low") +
            '">documentation ' + docSev.toLowerCase() + "</span>" +
        "</div>" +
        '<div class="risk-sup-body">' +
          '<div class="risk-item"><span class="badge badge-' +
            (delivSev === "High" ? "high" : delivSev === "Medium" ? "med" : "low") + '">' + delivSev + "</span>" +
            '<div><div class="risk-item-title">Delivery feasibility</div>' +
            '<div class="risk-item-detail">' + esc(delivTitle) + " · earliest " +
            esc(dd.earliest_eta_human) + "<br>" + refsHtml(dd.evidence) + "</div></div></div>" +
          '<div class="risk-item"><span class="badge badge-' +
            (docSev === "High" ? "high" : docSev === "Medium" ? "med" : "low") + '">' + docSev + "</span>" +
            '<div><div class="risk-item-title">Documentation and enforceability</div>' +
            '<div class="risk-item-detail">' + esc(sup.score_notes.documentation) + "<br>" +
            refsHtml(evidenceOf(sup, "documentation")) + "</div></div></div>" +
          items.map(function (it) {
            return '<div class="risk-item">' + sevBadge(it.sev) +
              '<div><div class="risk-item-title">' + esc(it.title) + "</div>" +
              '<div class="risk-item-detail">' + esc(it.detail) + "<br>" + refsHtml(it.ev) + "</div></div></div>";
          }).join("") +
        "</div></div>";
    }).join("");
    $("risks").innerHTML = html;
  }

  /* ------------------------------ findings ------------------------------ */

  var FINDING_TABS = [
    { key: "hidden_costs", label: "Hidden costs" },
    { key: "conflicting_terms", label: "Conflicting terms" },
    { key: "missing_information", label: "Missing information" }
  ];

  function renderFindings() {
    var f = sc().findings;
    $("findingTabs").innerHTML = FINDING_TABS.map(function (t) {
      var n = (f[t.key] || []).length;
      return '<button data-finding="' + t.key + '" aria-pressed="' + (state.findingTab === t.key) + '">' +
        t.label + " (" + n + ")</button>";
    }).join("");

    var items = f[state.findingTab] || [];
    if (!items.length) {
      $("findings").innerHTML = '<div class="block"><div class="block-body">No findings in this category.</div></div>';
      return;
    }

    $("findings").innerHTML = '<div class="table-wrap"><table><thead><tr>' +
      "<th>Supplier</th><th>Severity</th><th>Finding</th><th>Detail</th><th>Source evidence</th>" +
      "</tr></thead><tbody>" + items.map(function (it) {
        var title = it.title || it.item;
        var detail = it.detail;
        var impact = it.impact ? '<div class="tiny" style="margin-top:6px"><strong>Impact.</strong> ' + esc(it.impact) + "</div>" : "";
        return "<tr><td class=\"row-head nowrap\">" + esc(it.supplier) + "</td>" +
          "<td>" + (it.severity ? sevBadge(it.severity) : '<span class="muted">—</span>') + "</td>" +
          "<td class=\"row-head\">" + esc(title) + "</td>" +
          "<td>" + esc(detail) + impact + "</td>" +
          "<td>" + refsHtml(it.evidence) + snippetsHtml(it.evidence) + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  /* ------------------------------ questions ------------------------------ */

  function renderQuestions() {
    var s = sc();
    var items = s.findings.clarification_questions;
    var order = { Blocking: 0, High: 1, Medium: 2 };
    items = items.slice().sort(function (a, b) {
      return (order[a.priority] || 9) - (order[b.priority] || 9);
    });
    $("questions").innerHTML = '<div class="table-wrap"><table><thead><tr>' +
      "<th>Priority</th><th>Supplier</th><th>Question</th><th>Why it matters</th><th>Source evidence</th>" +
      "</tr></thead><tbody>" + items.map(function (q) {
        return "<tr><td>" + sevBadge(q.priority) + "</td>" +
          '<td class="row-head nowrap">' + esc(q.supplier) + "</td>" +
          "<td>" + esc(q.question) + "</td>" +
          '<td class="muted">' + esc(q.why) + "</td>" +
          "<td>" + refsHtml(q.evidence) + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  /* ------------------------------ evidence ------------------------------ */

  function evidenceKeysFor(code) {
    return Object.keys(D.evidence_index).filter(function (k) {
      if (code === "ALL") return true;
      if (code === "A") return k.indexOf("A.") === 0 || k.indexOf("N_A.") === 0;
      if (code === "B") return k.indexOf("B.") === 0 || k.indexOf("N_B.") === 0;
      return k.indexOf("C.") === 0;
    }).sort();
  }

  function renderEvidence() {
    var s = sc();
    var opts = [{ code: "ALL", label: "All" }].concat(s.suppliers.map(function (x) {
      return { code: x.code, label: x.short };
    }));
    $("evidenceSupplier").innerHTML = opts.map(function (o) {
      return '<button data-evsup="' + o.code + '" aria-pressed="' + (state.evidenceSupplier === o.code) + '">' +
        esc(o.label) + "</button>";
    }).join("");

    var docs = s.suppliers.map(function (sup) {
      var active = state.evidenceSupplier === sup.code;
      return '<div class="doc-card' + (active ? " is-active" : "") + '">' +
        '<div class="doc-name">' + esc(sup.name) + "</div>" +
        '<div class="doc-meta">' +
          "<div>Format: " + esc(sup.doc_format) + "</div>" +
          "<div>Reference: " + (sup.quote_ref ? esc(sup.quote_ref) : '<span class="pill pill-bad">Not stated</span>') + "</div>" +
          "<div>Quoted: " + esc(sup.quote_date) + " · valid to " + esc(sup.valid_until) + "</div>" +
        "</div>" +
        '<a class="doc-link" href="../' + esc(sup.doc) + '" target="_blank" rel="noopener">Open source document →</a>' +
      "</div>";
    }).join("");

    var extra = (s.meta.evidence_docs || []).map(function (d) {
      return '<div class="doc-card is-active"><div class="doc-name">New evidence — ' + esc(s.meta.label) + "</div>" +
        '<div class="doc-meta"><div>Introduced for this scenario</div></div>' +
        '<a class="doc-link" href="../' + esc(d) + '" target="_blank" rel="noopener">Open source document →</a></div>';
    }).join("");

    $("evidenceDocs").innerHTML = '<div class="doc-grid">' +
      '<div class="doc-card"><div class="doc-name">Buyer requirement note</div>' +
      '<div class="doc-meta"><div>Defines the evaluation baseline</div>' +
      "<div>Deadline " + esc(D.deadline_human) + " · PO " + esc(D.po_date_human) + "</div></div>" +
      '<a class="doc-link" href="../source/00_buyer_requirement.md" target="_blank" rel="noopener">Open source document →</a></div>' +
      docs + extra + "</div>";

    var keys = evidenceKeysFor(state.evidenceSupplier);
    $("evidenceTable").innerHTML = "<table><thead><tr>" +
      "<th>Reference</th><th>File</th><th>Verbatim source snippet</th></tr></thead><tbody>" +
      keys.map(function (k) {
        var e = D.evidence_index[k];
        return "<tr><td class=\"row-head\"><span class=\"evref\">" + esc(e.ref) + "</span></td>" +
          '<td class="mono">' + esc(e.file) + "</td>" +
          '<td class="muted">' + esc(e.snippet) + "</td></tr>";
      }).join("") + "</tbody></table>";
  }

  /* ------------------------------ evidence drawer ------------------------------ */

  function openDrawer(code) {
    var s = sc();
    var sup = byCode(s, code);
    if (!sup) return;
    state.drawerSupplier = code;
    state.lastFocus = document.activeElement;

    var keys = evidenceKeysFor(code);
    var findings = [];
    s.findings.hidden_costs.filter(function (x) { return x.supplier === code; })
      .forEach(function (x) { findings.push({ sev: x.severity, title: x.title, detail: x.detail, ev: x.evidence }); });
    s.findings.conflicting_terms.filter(function (x) { return x.supplier === code; })
      .forEach(function (x) { findings.push({ sev: x.severity, title: "Conflict: " + x.title, detail: x.detail, ev: x.evidence }); });
    s.findings.missing_information.filter(function (x) { return x.supplier === code; })
      .forEach(function (x) { findings.push({ sev: "Medium", title: "Missing: " + x.item, detail: x.detail, ev: x.evidence }); });

    var extracted = [
      ["Advertised unit price", money(sup.advertised_unit_price) + " " + esc(sup.advertised_unit_basis)],
      ["Advertised headline total", money(sup.advertised_headline_total) + " " + esc(sup.advertised_headline_basis)],
      ["Net comparable cost", "<strong>" + money(sup.costs.net_comparable_cost) + "</strong>"],
      ["GST-inclusive cash outflow", money(sup.costs.total_incl_gst)],
      ["Quotation reference", sup.quote_ref ? esc(sup.quote_ref) : '<span class="pill pill-bad">Not stated</span>'],
      ["Quoted / valid until", esc(sup.quote_date) + " · " + esc(sup.valid_until)],
      ["UEN", sup.uen ? esc(sup.uen) : '<span class="pill pill-bad">Not stated</span>'],
      ["GST registration", sup.gst_reg ? esc(sup.gst_reg) : '<span class="pill pill-bad">Not evidenced</span>'],
      ["Payment terms", esc(sup.payment_terms)],
      ["Earliest delivery", esc(sup.delivery_detail.earliest_eta_human)],
      ["Weighted total", score(sup.weighted_total) + " of 5.000 · rank " + sup.rank]
    ];

    $("drawerTitle").textContent = sup.name;
    $("drawerBody").innerHTML =
      '<div class="drawer-section">' +
        '<div class="drawer-doc">' +
          '<div class="doc-meta"><div>Format: ' + esc(sup.doc_format) + "</div>" +
          "<div>" + esc(sup.doc) + "</div></div>" +
          '<a class="doc-link" href="../' + esc(sup.doc) + '" target="_blank" rel="noopener">Open source document →</a>' +
          '<button class="btn btn-outline btn-sm" type="button" data-goto-evidence="' + esc(code) + '">Open in Source Evidence</button>' +
        "</div>" +
      "</div>" +
      '<div class="drawer-section"><h3>Extracted values</h3>' +
        '<table class="drawer-table"><tbody>' + extracted.map(function (r) {
          return '<tr><td class="row-head">' + r[0] + "</td><td>" + r[1] + "</td></tr>";
        }).join("") + "</tbody></table></div>" +
      '<div class="drawer-section"><h3>Findings for this supplier (' + findings.length + ")</h3>" +
        (findings.length
          ? findings.map(function (f) {
              return '<div class="block" style="margin-bottom:10px"><div class="block-title">' +
                sevBadge(f.sev) + " " + esc(f.title) + "</div>" +
                '<div class="block-body">' + esc(f.detail) + "</div>" +
                '<div class="block-body">' + refsHtml(f.ev) + snippetsHtml(f.ev) + "</div></div>";
            }).join("")
          : '<div class="muted">No findings recorded for this supplier in this scenario.</div>') +
      "</div>" +
      '<div class="drawer-section"><h3>Verbatim source references (' + keys.length + ")</h3>" +
        '<table class="drawer-table"><thead><tr><th>Reference</th><th>Snippet</th></tr></thead><tbody>' +
        keys.map(function (k) {
          var e = D.evidence_index[k];
          return '<tr><td class="row-head"><span class="evref">' + esc(e.ref) + "</span>" +
            '<div class="mono tiny" style="margin-top:3px">' + esc(e.file) + "</div></td>" +
            '<td class="muted">' + esc(e.snippet) + "</td></tr>";
        }).join("") + "</tbody></table></div>";

    $("drawer").hidden = false;
    $("drawerClose").focus();
  }

  function closeDrawer() {
    if ($("drawer").hidden) return;
    $("drawer").hidden = true;
    state.drawerSupplier = null;
    if (state.lastFocus && state.lastFocus.focus) state.lastFocus.focus();
  }

  /* ------------------------------ approval ------------------------------ */

  function loadApproval() {
    try { return JSON.parse(localStorage.getItem("procureiq.approval") || "null"); }
    catch (e) { return null; }
  }
  function saveApproval(a) {
    try { localStorage.setItem("procureiq.approval", JSON.stringify(a)); } catch (e) { /* ignore */ }
    if (window.PIQCloud && PIQCloud.enabled) PIQCloud.save(a).catch(function () { /* surfaced in the status panel */ });
  }

  /* Supabase transaction status panel. Distinguishes database persistence from the browser-local copy. */
  function fmtTime(iso) { return iso ? new Date(iso).toLocaleString("en-SG") : "—"; }
  function cloudPanelHtml() {
    var C = window.PIQCloud;
    var row = function (k, v) { return '<div class="dr-row"><span class="dr-key">' + k + "</span><span>" + v + "</span></div>"; };
    if (!C || !C.enabled) {
      return '<div class="cloud-banner is-warn"><strong>Local only.</strong> Supabase is not configured in this build; decisions are held in this browser (localStorage) and are not in a database.</div>';
    }
    var st = C.status, banner, conn;
    if (st.lastSave && st.lastSave.ok) {
      banner = '<div class="cloud-banner is-ok"><strong>Persisted to Supabase.</strong> The database confirmed this record and returned its ID.</div>';
    } else if (st.lastSave && !st.lastSave.ok) {
      banner = '<div class="cloud-banner is-bad"><strong>Browser-local fallback only.</strong> The database write failed (' + esc(st.lastSave.error) + "). This decision is in this browser's localStorage and is <strong>not</strong> in Supabase.</div>";
    } else if (st.record && state.approval && state.approval._cloud) {
      banner = '<div class="cloud-banner is-ok"><strong>Loaded from Supabase.</strong> The record shown was read back from the database.</div>';
    } else {
      banner = '<div class="cloud-banner">No decision saved in this session yet. A saved decision is written to Supabase and confirmed here.</div>';
    }
    conn = st.connected === true ? '<span class="pill pill-good">Connected</span>'
         : st.connected === false ? '<span class="pill pill-bad">Unreachable</span>'
         : '<span class="pill pill-warn">Checking…</span>';
    return banner + '<div class="decision-record cloud-rows">' +
      row("Backend", conn + ' <span class="tiny muted">' + esc((window.PROCUREIQ_CLOUD.url || "").replace("https://", "")) + "</span>") +
      row("Last successful DB operation", st.lastOkOp ? esc(st.lastOkOp.op) + " · " + esc(fmtTime(st.lastOkOp.at)) : "none yet") +
      (st.lastOp && !st.lastOp.ok ? row("Last operation", '<span class="pill pill-bad">failed</span> ' + esc(st.lastOp.op) + " · " + esc(st.lastOp.error)) : "") +
      row("Saved record ID", st.record ? '<code class="cloud-id">' + esc(st.record.id) + "</code>" : "—") +
      row("Saved at (database time)", st.record ? esc(fmtTime(st.record.savedAt)) : "—") +
      "</div>";
  }
  function updateCloudPanel() { var el = document.getElementById("cloudPanel"); if (el) el.innerHTML = cloudPanelHtml(); }
  if (window.PIQCloud && PIQCloud.enabled) {
    PIQCloud.onChange(updateCloudPanel);
    PIQCloud.latest().then(function (a) {
      if (a) { state.approval = a; var el = document.getElementById("approval"); if (el && el.children.length) renderApproval(); }
    }, function () { /* status panel shows the failure */ });
  }

  function renderApproval() {
    var s = sc();
    var rec = s.recommendation;
    var best = byCode(s, rec.preferred);
    var blocking = blockingQuestions();
    var a = state.approval;

    var recordHtml = a
      ? '<div class="decision-record">' +
          '<div class="dr-row"><span class="dr-key">Scenario</span><span>' + esc(a.scenarioLabel) + "</span></div>" +
          '<div class="dr-row"><span class="dr-key">Supplier</span><span>' + esc(a.supplier) + "</span></div>" +
          '<div class="dr-row"><span class="dr-key">Decision</span><span><strong>' + esc(a.decision) + "</strong></span></div>" +
          '<div class="dr-row"><span class="dr-key">Recorded by</span><span>' + esc(a.name) + " · " + esc(a.role) + "</span></div>" +
          '<div class="dr-row"><span class="dr-key">Recorded at</span><span>' + esc(a.at) + "</span></div>" +
          (a.notes ? '<div class="dr-row"><span class="dr-key">Notes</span><span>' + esc(a.notes) + "</span></div>" : "") +
        "</div>" +
        '<div class="gate-actions" style="margin-top:12px">' +
          '<button class="btn btn-outline" id="btnClearApproval" type="button">Clear this record</button></div>'
      : '<div class="muted">No decision has been recorded for this demonstration.</div>';

    $("approval").innerHTML =
      '<div class="approval-head"><div class="approval-icon" aria-hidden="true">!</div><div>' +
        '<h2>Human approval checkpoint</h2>' +
        '<p class="card-sub" style="max-width:none">No purchasing commitment is made by this workspace or by the agent. ' +
        "No Purchase Order is issued, no supplier is contacted, no external system is called and nothing is deployed. " +
        "The decision below is reserved for a human with the appropriate authority.</p></div></div>" +
      '<div class="approval-current">' +
        '<div><div class="approval-current-label">Current recommendation · ' + esc(s.meta.label) + "</div>" +
        '<div class="approval-current-name">' + esc(best.name) + "</div>" +
        '<div class="tiny muted">' + esc(rec.headline) + "</div></div>" +
        '<div class="approval-current-cost"><div class="approval-current-label">Net comparable cost</div>' +
        '<div class="approval-current-value">' + money(best.costs.net_comparable_cost) + "</div>" +
        '<div class="tiny muted">' + esc(rec.decision) + "</div></div>" +
      "</div>" +
      '<div class="gate">' +
        '<div class="gate-box"><h3>Blocking questions that must be answered first</h3>' +
          (blocking.length
            ? '<ol class="cond">' + blocking.map(function (q) {
                return "<li><strong>" + esc(q.supplier) + ".</strong> " + esc(q.question) + "</li>";
              }).join("") + "</ol>"
            : '<div class="muted">None for this scenario.</div>') +
          '<div class="field" style="margin-top:12px">' +
            '<label class="ack"><input type="checkbox" id="ackBlocking"> I have read the blocking questions above and understand that the recommendation is conditional on them.</label>' +
          "</div>" +
        "</div>" +
        '<div class="gate-box"><h3>Record a decision (' + (window.PIQCloud && PIQCloud.enabled ? "saved to Supabase" : "stored in this browser only") + ')</h3>' +
          '<div class="field"><label for="apName">Name</label><input id="apName" type="text" placeholder="e.g. Mei Ling Tan"></div>' +
          '<div class="field"><label for="apRole">Role</label><input id="apRole" type="text" placeholder="e.g. Procurement Manager"></div>' +
          '<div class="field"><label for="apSupplier">Supplier</label><select id="apSupplier">' +
            s.suppliers.map(function (x) {
              return '<option value="' + esc(x.name) + '"' + (x.code === rec.preferred ? " selected" : "") + ">" +
                esc(x.name) + (x.code === rec.preferred ? " (recommended)" : "") + "</option>";
            }).join("") + "</select></div>" +
          '<div class="field"><label for="apNotes">Conditions or notes</label><textarea id="apNotes" placeholder="Optional"></textarea></div>' +
          '<div class="gate-actions">' +
            '<button class="btn btn-primary" id="btnApprove" type="button" disabled>Approve recommendation</button>' +
            '<button class="btn btn-danger" id="btnReject" type="button">Reject</button>' +
            '<button class="btn btn-outline" id="btnClarify" type="button">Request clarification</button>' +
          "</div>" +
          '<div class="gate-status" id="gateStatus" role="status" aria-live="polite"></div>' +
        "</div>" +
      "</div>" +
      '<div class="gate-box" style="margin-top:16px"><h3>Supabase transaction status</h3><div id="cloudPanel">' + cloudPanelHtml() + "</div></div>" +
      '<div class="gate-box" style="margin-top:16px"><h3>Decision record</h3>' + recordHtml + "</div>" +
      '<div class="approval-foot">No purchase order, supplier contact or external commitment occurs as a result of anything on this page.</div>';

    if (window.PIQCloud && PIQCloud.enabled) PIQCloud.probe();
    var ack = $("ackBlocking");
    var btnApprove = $("btnApprove");
    function sync() { btnApprove.disabled = !ack.checked; }
    ack.addEventListener("change", sync);
    sync();

    function record(decision) {
      var name = $("apName").value.trim();
      var role = $("apRole").value.trim();
      if (!name || !role) {
        $("gateStatus").innerHTML = '<span class="pill pill-bad">Enter a name and role before recording a decision.</span>';
        return;
      }
      var entry = {
        scenario: state.scenario,
        scenarioLabel: s.meta.label,
        supplier: $("apSupplier").value,
        decision: decision,
        name: name,
        role: role,
        notes: $("apNotes").value.trim(),
        at: new Date().toLocaleString("en-SG")
      };
      state.approval = entry;
      saveApproval(entry);
      renderApproval();
      $("gateStatus").innerHTML = (window.PIQCloud && PIQCloud.enabled
        ? '<span class="pill pill-warn">Saving to Supabase…</span> The database result is shown in the status panel below. '
        : '<span class="pill pill-good">Decision recorded locally.</span> Nothing was sent anywhere. ') +
        "No Purchase Order was created.";
    }

    btnApprove.addEventListener("click", function () { record("Approved, subject to the stated conditions"); });
    $("btnReject").addEventListener("click", function () { record("Rejected"); });
    $("btnClarify").addEventListener("click", function () { record("Clarification requested"); });
    var clr = $("btnClearApproval");
    if (clr) clr.addEventListener("click", function () {
      state.approval = null;
      try { localStorage.removeItem("procureiq.approval"); } catch (e) { /* ignore */ }
      if (window.PIQCloud && PIQCloud.enabled) PIQCloud.clear().catch(function () {});
      renderApproval();
    });
  }

  /* ------------------------------ verification ------------------------------ */

  function renderVerify() {
    var v = D.verification;
    var w = D.workbook_verification;
    $("verifyBody").innerHTML =
      '<div class="verify-grid">' +
        '<div class="verify-item"><div class="verify-num">' + v.passed + " / " + v.total + "</div>" +
          '<div class="verify-label">Source-extraction checks passed — every extracted value and verbatim snippet was found in the PDF, Excel workbooks and email text.</div></div>' +
        (w ? '<div class="verify-item"><div class="verify-num">' + w.passed + " / " + w.checks + "</div>" +
          '<div class="verify-label">Workbook formula checks passed — the Excel cost build-ups were recalculated by an independent engine and matched the model.</div></div>' : "") +
        '<div class="verify-item"><div class="verify-num">3</div>' +
          '<div class="verify-label">Source documents inspected: one PDF, one Excel workbook, one email-style text, plus the buyer requirement note.</div></div>' +
        '<div class="verify-item"><div class="verify-num">0</div>' +
          '<div class="verify-label">External API calls, paid services, databases or network requests used to produce these results.</div></div>' +
      "</div>";
  }

  /* ------------------------------ modal ------------------------------ */

  var LIMITATIONS = [
    "Term extraction, conflict detection, gap identification and the drafting of clarification questions were performed by the AI agent. They are supported by automated checks against the source text, but they have not been reviewed by a second independent analyst.",
    "The evaluation weights are illustrative. They were chosen by the agent because no weighting was supplied by the buyer. Different weights can change the ranking, and the cost criterion carries the largest single weight at 35%.",
    "Costs that the evidence does not quantify are not estimated. Imaging, asset tagging and deployment are excluded by Supplier A and not offered by Supplier B, so their totals are understated by an unknown amount.",
    "Supplier C's GST registration is not evidenced. Its cost advantage depends on input GST being recoverable. The sensitivity shown tests this, but the underlying fact remains unverified.",
    "Only one public holiday inside the evaluation window is modelled: Christmas Day, 25 December 2026. This is an assumption.",
    "No approved budget ceiling was supplied, so no budget test has been applied.",
    "The model-year difference between the offers (2025 versus 2026) is flagged but not scored, because the requirement note does not specify a model year.",
    "No supplier due diligence was performed. Financial standing, references, sanctions screening and business continuity are outside the scope of the documents provided.",
    "Scenarios A and B are precomputed demonstrations produced by re-running the same deterministic engine over amended inputs. They are not live AI execution and are labelled as such throughout.",
    "The split-award contingency in Scenario A rests on three assumptions that no source document confirms."
  ];

  function openMethod() {
    var critRows = Object.keys(D.criteria).map(function (k) {
      var c = D.criteria[k];
      return "<tr><td class=\"row-head\">" + esc(c.label) + "</td><td>" + esc(c.weight) + "</td>" +
        "<td>" + esc(c.measure) + "</td><td>" + esc(c.rule) + "</td></tr>";
    }).join("");

    $("modalBody").innerHTML =
      "<section><h3>Evaluation framework</h3>" +
      '<div class="table-wrap"><table><thead><tr><th>Criterion</th><th>Weight</th><th>What is measured</th><th>Scoring rule</th></tr></thead><tbody>' +
      critRows + "</tbody></table></div></section>" +
      "<section><h3>Method notes</h3><ul class=\"plain\">" +
      D.method_notes.map(function (m) { return "<li>" + esc(m) + "</li>"; }).join("") + "</ul></section>" +
      "<section><h3>Working-day basis</h3><ul class=\"plain\">" +
      "<li>Purchase Order date: " + esc(D.po_date_human) + "</li>" +
      "<li>Delivery deadline: " + esc(D.deadline_human) + "</li>" +
      "<li>Working days available: " + D.available_working_days + ", excluding weekends and Christmas Day (25 December 2026).</li>" +
      "</ul></section>" +
      "<section><h3>Provenance</h3><ul class=\"plain\">" +
      "<li><strong>AI-generated.</strong> " + esc(D.provenance.investigation) + "</li>" +
      "<li><strong>Deterministic.</strong> " + esc(D.provenance.arithmetic) + "</li>" +
      "<li><strong>Scenarios.</strong> " + esc(D.provenance.scenarios) + "</li>" +
      "<li><strong>External calls.</strong> " + esc(D.provenance.no_external_calls) + "</li>" +
      "</ul></section>" +
      "<section><h3>Limitations</h3><ol class=\"cond\">" +
      LIMITATIONS.map(function (l) { return "<li>" + esc(l) + "</li>"; }).join("") + "</ol></section>";
    $("modal").hidden = false;
    $("modalClose").focus();
  }

  /* ------------------------------ view routing ------------------------------ */

  function setView(view, opts) {
    if (VIEWS.indexOf(view) < 0) return;
    state.view = view;
    VIEWS.forEach(function (v) {
      var panel = document.querySelector('[data-view-panel="' + v + '"]');
      if (panel) panel.hidden = v !== view;
    });
    document.querySelectorAll("#navList .nav-item").forEach(function (b) {
      var active = b.getAttribute("data-view") === view;
      if (active) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    // The scenario selection is deliberately NOT reset here.
    var ws = $("workspace");
    if (ws) ws.scrollTop = 0;
    if (!opts || !opts.keepScroll) window.scrollTo(0, 0);
  }

  /* ------------------------------ render all ------------------------------ */

  function renderAll() {
    renderHeader();
    renderScenarioTabs();
    renderProvenance();
    renderExec();
    renderKpis();
    renderCostChart();
    renderScoreChart();
    renderMatrix();
    renderChange();
    renderExplain();
    renderBlocking();
    renderRisks();
    renderFindings();
    renderQuestions();
    renderEvidence();
    renderApproval();
    renderVerify();
    if (state.drawerSupplier) openDrawer(state.drawerSupplier);
  }

  /* ------------------------------ events ------------------------------ */

  document.addEventListener("click", function (e) {
    var t = e.target.closest(
      "[data-view],[data-scenario],[data-costview],[data-scope],[data-finding],[data-evsup]," +
      "[data-goto],[data-evidence],[data-goto-evidence],[data-close],[data-drawer-close]");
    if (!t) return;

    if (t.hasAttribute("data-view")) {
      setView(t.getAttribute("data-view"));
    } else if (t.hasAttribute("data-goto")) {
      setView(t.getAttribute("data-goto"));
    } else if (t.hasAttribute("data-scenario")) {
      state.scenario = t.getAttribute("data-scenario");
      state.evidenceSupplier = "ALL";
      renderAll();
    } else if (t.hasAttribute("data-costview")) {
      state.costView = t.getAttribute("data-costview"); renderCostChart();
    } else if (t.hasAttribute("data-scope")) {
      state.matrixScope = t.getAttribute("data-scope"); renderMatrix();
    } else if (t.hasAttribute("data-finding")) {
      state.findingTab = t.getAttribute("data-finding"); renderFindings();
    } else if (t.hasAttribute("data-evsup")) {
      state.evidenceSupplier = t.getAttribute("data-evsup"); renderEvidence();
    } else if (t.hasAttribute("data-evidence")) {
      openDrawer(t.getAttribute("data-evidence"));
    } else if (t.hasAttribute("data-goto-evidence")) {
      var code = t.getAttribute("data-goto-evidence");
      state.evidenceSupplier = code;
      closeDrawer();
      renderEvidence();
      setView("evidence");
    } else if (t.hasAttribute("data-close")) {
      $("modal").hidden = true;
    } else if (t.hasAttribute("data-drawer-close")) {
      closeDrawer();
    }
  });

  $("btnMethod").addEventListener("click", openMethod);
  $("modalClose").addEventListener("click", function () { $("modal").hidden = true; });
  $("drawerClose").addEventListener("click", closeDrawer);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      if (!$("drawer").hidden) closeDrawer();
      else $("modal").hidden = true;
    }
  });

  renderAll();
  setView("overview");
})();
