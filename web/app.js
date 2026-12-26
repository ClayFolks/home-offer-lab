// Made by Farbod Yekta.
/* Home Offer Lab web app: controls, charts, table, presets, and JSON import/export. */
(function () {
  "use strict";

  var Calc = window.HomeOfferCalc;
  var STORAGE_KEY = "home-offer-lab:scenario";
  var THEME_KEY = "home-offer-lab:theme";

  var FIELDS = [
    { key: "homePrice", label: "Home price", min: 50000, max: 3000000, step: 5000, fmt: "money" },
    { key: "downPaymentPct", label: "Down payment", min: 0, max: 60, step: 0.5, fmt: "pct" },
    { key: "mortgageRate", label: "Mortgage rate", min: 0, max: 15, step: 0.05, fmt: "pct2" },
    { key: "propertyTaxRate", label: "Property tax rate", min: 0, max: 3.5, step: 0.01, fmt: "pct2" },
    { key: "hoaMonthly", label: "HOA / month", min: 0, max: 1500, step: 5, fmt: "money" },
    { key: "insuranceAnnual", label: "Homeowners insurance / yr", min: 0, max: 12000, step: 50, fmt: "money" },
    { key: "maintenancePct", label: "Maintenance / yr (% of value)", min: 0, max: 4, step: 0.1, fmt: "pct" },
    { key: "pmiRatePct", label: "PMI rate / yr (if < 20% down)", min: 0, max: 2.5, step: 0.01, fmt: "pct2" },
    { key: "closingCostPct", label: "Buyer closing costs", min: 0, max: 8, step: 0.1, fmt: "pct" },
    { key: "sellingCostPct", label: "Selling costs (at horizon)", min: 0, max: 10, step: 0.5, fmt: "pct" },
    { key: "monthlyRent", label: "Monthly rent", min: 300, max: 12000, step: 25, fmt: "money" },
    { key: "rentGrowthPct", label: "Annual rent growth", min: -2, max: 10, step: 0.1, fmt: "pct" },
    { key: "appreciationPct", label: "Home appreciation / yr", min: -5, max: 10, step: 0.1, fmt: "pct" },
    { key: "investmentReturnPct", label: "Investment return / yr", min: 0, max: 15, step: 0.1, fmt: "pct" },
    { key: "horizonYears", label: "Time horizon", min: 5, max: 30, step: 1, fmt: "years" },
    { key: "marginalTaxRatePct", label: "Marginal tax rate", min: 0, max: 50, step: 1, fmt: "pct" },
    { key: "refiYear", label: "Refinance in year", min: 2, max: 30, step: 1, fmt: "year" },
    { key: "refiRate", label: "New refinance rate", min: 0, max: 15, step: 0.05, fmt: "pct2" },
    { key: "refiCostPct", label: "Refi closing cost (% of balance)", min: 0, max: 6, step: 0.1, fmt: "pct" }
  ];

  var BREAKDOWN = [
    { key: "principalAndInterest", label: "Principal & interest", color: "#4f8cff" },
    { key: "propertyTax", label: "Property tax", color: "#a78bfa" },
    { key: "insurance", label: "Insurance", color: "#22d3ee" },
    { key: "hoa", label: "HOA", color: "#f472b6" },
    { key: "pmi", label: "PMI", color: "#fb7185" },
    { key: "maintenance", label: "Maintenance", color: "#fbbf24" }
  ];

  var state = Object.assign({}, Calc.DEFAULTS);
  var dataDefaults = null;
  var presets = [];
  var activePreset = null;
  var lastResult = null;
  var controls = {};

  // ---------- ClayFolks Pro gate ----------
  var pro = null;
  var FREE_PRESETS = ["sterling-nova", "austin"];
  function isPro() { return Boolean(pro && pro.isUnlocked()); }
  function needPro(name) { return pro ? pro.requirePro(name) : false; }
  function gatePanel(host, title, text) {
    if (!host || !window.ClayFolksGate) return;
    if (isPro()) window.ClayFolksGate.removeOverlay(host);
    else window.ClayFolksGate.overlay(host, title, text);
  }
  function applyProGating() {
    var locked = !isPro();
    // Refinance stress test
    var refi = document.querySelector("fieldset.refi");
    if (refi) {
      var lg = refi.querySelector("legend");
      window.ClayFolksGate && window.ClayFolksGate.markTab(lg, locked);
      $("refiEnabled").disabled = locked;
      if (locked) {
        $("refiFields").hidden = true;
        if (!refi.querySelector(".cf-pro-note")) {
          var n = document.createElement("p");
          n.className = "note cf-pro-note";
          n.innerHTML = 'Refinance stress tests are a Pro feature. <button type="button" class="cf-unlock-btn" data-cf-pro-open>Unlock Pro</button>';
          refi.appendChild(n);
        }
      } else {
        var note = refi.querySelector(".cf-pro-note");
        if (note) note.remove();
        $("refiFields").hidden = !state.refiEnabled;
      }
    }
    // Presets beyond the 2 free ones
    document.querySelectorAll("#presetChips .chip").forEach(function (c) {
      var l = locked && FREE_PRESETS.indexOf(c.dataset.id) === -1;
      window.ClayFolksGate && window.ClayFolksGate.markTab(c, l);
      c.classList.toggle("cf-locked-item", l);
    });
    // Year-by-year table
    var tablePanel = $("amortTable") && $("amortTable").closest("section");
    gatePanel(tablePanel, "Year-by-Year Amortization & Equity", "See every year of home value, loan balance, equity, LTV, interest, principal and net worth with Pro.");
    // Benchmarks
    var bench = $("benchmarks") && $("benchmarks").closest("section");
    gatePanel(bench, "Cost & Tax Benchmarks", "Compare PMI by down payment and property-tax benchmarks with Pro.");
    // Export / import
    ["exportBtn", "importBtn"].forEach(function (id) {
      var b = $(id);
      if (!b) return;
      window.ClayFolksGate && window.ClayFolksGate.markTab(b, locked);
    });
  }

  var $ = function (id) { return document.getElementById(id); };

  var usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var usdCompact = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });

  function fmtValue(v, fmt) {
    if (fmt === "money") return usd0.format(v);
    if (fmt === "pct") return (Math.round(v * 10) / 10) + "%";
    if (fmt === "pct2") return Number(v).toFixed(2) + "%";
    if (fmt === "years") return v + " yrs";
    if (fmt === "year") return "Year " + v;
    return String(v);
  }
  function money(v) { return usd0.format(Math.round(v)); }
  function signedMoney(v) { return (v > 0 ? "+" : v < 0 ? "−" : "") + usd0.format(Math.abs(Math.round(v))); }

  function fetchJSON(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  function loadData() {
    // Always read the bundled JSON copy so the app is standalone on GitHub Pages and offline.
    // The REST API (api/server.js) exposes the same data and calculations to other clients.
    return Promise.all([
      fetchJSON("data/presets.json").catch(function () { return null; }),
      fetchJSON("data/tax_and_cost_defaults.json").catch(function () { return null; })
    ]).then(function (res) {
      var p = res[0];
      var d = res[1];
      presets = p && Array.isArray(p.presets) ? p.presets : [];
      dataDefaults = d && d.defaults ? d.defaults : null;
      return d;
    });
  }

  function baseDefaults() {
    return Object.assign({}, Calc.DEFAULTS, dataDefaults || {});
  }

  // ---------- Controls ----------
  function buildControls() {
    FIELDS.forEach(function (f) {
      var host = document.querySelector('.field[data-key="' + f.key + '"]');
      if (!host) return;
      var id = "f_" + f.key;
      host.innerHTML =
        '<div class="field-top"><label for="' + id + '">' + f.label + '</label>' +
        '<input class="num" type="text" inputmode="decimal" id="' + id + '_n" aria-label="' + f.label + ' value"></div>' +
        '<input type="range" id="' + id + '" min="' + f.min + '" max="' + f.max + '" step="' + f.step + '" aria-label="' + f.label + '">';
      var range = $(id);
      var numEl = $(id + "_n");
      controls[f.key] = { f: f, range: range, num: numEl };
      range.addEventListener("input", function () {
        setValue(f.key, Number(range.value), true);
      });
      numEl.addEventListener("change", function () {
        var raw = numEl.value.replace(/[$,%\s]/g, "").replace(/yrs?|Year/gi, "");
        var v = Number(raw);
        if (Number.isFinite(v)) setValue(f.key, v, true); else syncControls();
      });
      numEl.addEventListener("focus", function () { numEl.select(); });
    });

    document.querySelectorAll("[data-term]").forEach(function (b) {
      b.addEventListener("click", function () { setValue("loanTermYears", Number(b.dataset.term), true); });
    });
    document.querySelectorAll("[data-refiterm]").forEach(function (b) {
      b.addEventListener("click", function () { setValue("refiTermYears", Number(b.dataset.refiterm), true); });
    });
    $("itemizeDeductions").addEventListener("change", function (e) { setValue("itemizeDeductions", e.target.checked, true); });
    $("refiEnabled").addEventListener("change", function (e) {
      if (!isPro()) { e.target.checked = false; needPro("Refinance stress test"); return; }
      setValue("refiEnabled", e.target.checked, true);
    });
  }

  function setValue(key, value, fromUser) {
    state[key] = value;
    state = Calc.normalizeScenario(state).scenario;
    if (fromUser) activePreset = null;
    update();
  }

  function syncControls() {
    FIELDS.forEach(function (f) {
      var c = controls[f.key];
      if (!c) return;
      var v = state[f.key];
      c.range.min = Math.min(Number(c.range.min), v);
      c.range.max = Math.max(Number(c.range.max), v);
      c.range.value = v;
      var pct = (v - Number(c.range.min)) / (Number(c.range.max) - Number(c.range.min)) * 100;
      c.range.style.setProperty("--pct", Math.max(0, Math.min(100, pct)) + "%");
      if (document.activeElement !== c.num) c.num.value = fmtValue(v, f.fmt);
    });
    document.querySelectorAll("[data-term]").forEach(function (b) {
      var on = Number(b.dataset.term) === state.loanTermYears;
      b.classList.toggle("active", on);
      b.setAttribute("aria-checked", on ? "true" : "false");
    });
    document.querySelectorAll("[data-refiterm]").forEach(function (b) {
      var on = Number(b.dataset.refiterm) === state.refiTermYears;
      b.classList.toggle("active", on);
      b.setAttribute("aria-checked", on ? "true" : "false");
    });
    $("itemizeDeductions").checked = !!state.itemizeDeductions;
    $("refiEnabled").checked = !!state.refiEnabled;
    $("refiFields").hidden = !state.refiEnabled;
  }

  // ---------- Presets ----------
  function renderPresets() {
    var host = $("presetChips");
    host.innerHTML = "";
    presets.forEach(function (p) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.textContent = p.name;
      b.title = p.blurb || "";
      b.dataset.id = p.id;
      b.setAttribute("role", "listitem");
      b.addEventListener("click", function () { applyPreset(p.id); });
      host.appendChild(b);
    });
  }

  function applyPreset(id) {
    var p = presets.find(function (x) { return x.id === id; });
    if (!p) return;
    if (!isPro() && FREE_PRESETS.indexOf(id) === -1) { needPro("The " + p.name + " preset"); return; }
    state = Calc.normalizeScenario(p.scenario || {}, baseDefaults()).scenario;
    activePreset = id;
    update();
    setStatus("Loaded preset: " + p.name + (p.blurb ? " — " + p.blurb : ""));
  }

  function markActivePreset() {
    document.querySelectorAll(".chip").forEach(function (c) {
      c.classList.toggle("active", c.dataset.id === activePreset);
    });
  }

  // ---------- KPIs & verdict ----------
  function renderKPIs(res) {
    var s = res.summary;
    $("kpiMonthly").textContent = money(s.monthlyOwnershipCost);
    $("kpiMonthlySub").textContent = s.monthlyTaxSavings > 0
      ? money(s.monthlyOwnershipCostAfterTax) + "/mo after tax savings"
      : "P&I + tax + insurance + HOA + PMI + maintenance";

    $("kpiBreakEven").textContent = s.breakEvenYear === null ? "Never" : "Year " + s.breakEvenYear;
    $("kpiBreakEvenSub").textContent = s.breakEvenYear === null
      ? "Renting stays ahead through year " + s.horizonYears
      : "Buying pulls ahead in month " + s.breakEvenMonth;

    var adv = $("kpiAdvantage");
    adv.textContent = signedMoney(s.netWorthAdvantage);
    adv.classList.toggle("pos", s.netWorthAdvantage > 0);
    adv.classList.toggle("neg", s.netWorthAdvantage < 0);
    $("kpiAdvantageSub").textContent = "After " + s.horizonYears + " yrs: buy " + money(s.buyerNetWorth) + " vs rent " + money(s.renterNetWorth);

    $("kpiInterest").textContent = money(s.totalInterestPaid);
    $("kpiInterestSub").textContent = "Loan " + money(s.loanAmount) + " · balance " + money(s.remainingBalance) + " at year " + s.horizonYears;

    var vp = $("verdictPanel");
    var vt = $("verdictText");
    vp.classList.remove("buy", "rent");
    if (s.breakEvenYear === null) {
      vp.classList.add("rent");
      vt.innerHTML = "<strong>Renting + investing comes out ahead</strong> by " + money(-s.netWorthAdvantage) + " after " + s.horizonYears + " years in this scenario.";
    } else if (s.netWorthAdvantage >= 0) {
      vp.classList.add("buy");
      vt.innerHTML = "<strong>Buying pulls ahead in year " + s.breakEvenYear + "</strong> and ends " + money(s.netWorthAdvantage) + " ahead of renting + investing after " + s.horizonYears + " years.";
    } else {
      vt.innerHTML = "<strong>Buying leads for a while (from year " + s.breakEvenYear + ")</strong> but renting + investing is " + money(-s.netWorthAdvantage) + " ahead by year " + s.horizonYears + ".";
    }

    var pmi = "";
    if (s.pmiApplies) {
      pmi = "PMI: " + money(s.pmiMonthly) + "/mo until the balance reaches 78% of the original price" +
        (s.pmiDropMonth ? " (month " + s.pmiDropMonth + ", year " + s.pmiDropYear + ")" : " (not reached within the loan)") +
        ". Total PMI paid: " + money(s.totalPMI) + ".";
    } else {
      pmi = "No PMI: down payment is 20% or more.";
    }
    if (s.refinance) {
      var rf = s.refinance;
      pmi += " Refinance in year " + rf.year + ": " + rf.oldRate.toFixed(2) + "% → " + rf.newRate.toFixed(2) + "%, P&I " +
        money(rf.oldPI) + " → " + money(rf.newPI) + "/mo (" + signedMoney(rf.monthlyPIChange) + "), closing cost " + money(rf.closingCost) + ".";
    }
    $("pmiText").textContent = pmi;

    var note = $("refiNote");
    if (state.refiEnabled) {
      note.textContent = s.refinance
        ? "Refi cost " + money(s.refinance.closingCost) + " paid in cash at the start of year " + s.refinance.year + "."
        : "Refinance year is beyond the horizon or the loan is already paid off.";
    }
  }

  // ---------- Breakdown ----------
  function renderBreakdown(res) {
    var b = res.summary.breakdown;
    var total = BREAKDOWN.reduce(function (a, x) { return a + b[x.key]; }, 0);
    var bar = $("stackBar");
    var legend = $("stackLegend");
    bar.innerHTML = "";
    legend.innerHTML = "";
    BREAKDOWN.forEach(function (x) {
      var v = b[x.key];
      if (v > 0) {
        var seg = document.createElement("span");
        seg.style.width = (v / total * 100) + "%";
        seg.style.background = x.color;
        seg.title = x.label + ": " + money(v);
        bar.appendChild(seg);
      }
      var li = document.createElement("li");
      li.innerHTML = '<i style="background:' + x.color + '"></i><span>' + x.label + '</span><span class="amt">' + money(v) + "</span>";
      legend.appendChild(li);
    });
    $("breakdownTotal").textContent = money(total) + " / month";
    $("rentCompare").textContent = money(res.summary.monthlyRent) + " / month";
  }

  // ---------- Table ----------
  function renderTable(res) {
    var tb = $("amortTable").querySelector("tbody");
    tb.innerHTML = "";
    res.yearly.forEach(function (y) {
      var tr = document.createElement("tr");
      if (y.refi) tr.classList.add("refi-row");
      if (res.summary.breakEvenYear === y.year) tr.classList.add("breakeven");
      var cells = [
        y.year, money(y.homeValue), money(y.balance), money(y.equity), y.ltvPct.toFixed(1) + "%",
        money(y.interestYear), money(y.principalYear), money(y.ownerMonthlyCost), money(y.rent),
        money(y.buyerNetWorth), money(y.renterNetWorth), signedMoney(y.advantage)
      ];
      cells.forEach(function (c, i) {
        var td = document.createElement("td");
        td.textContent = c;
        if (i === 11) td.className = y.advantage >= 0 ? "pos" : "neg";
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
  }

  // ---------- Chart ----------
  var chartGeom = null;
  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function niceStep(range, ticks) {
    var raw = range / ticks;
    var mag = Math.pow(10, Math.floor(Math.log10(raw)));
    var norm = raw / mag;
    var step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
    return step * mag;
  }

  function drawChart(res, hoverMonth) {
    var canvas = $("nwChart");
    var dpr = window.devicePixelRatio || 1;
    var w = canvas.clientWidth;
    var h = canvas.clientHeight;
    if (!w || !h) return;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    var pts = [{ month: 0 }].concat(res.series);
    // Start-of-ownership values: buyer equity after selling costs minus closing costs; renter holds upfront cash.
    var sc = res.scenario;
    var upfront = res.summary.upfrontCash;
    pts[0].buyerNetWorth = sc.homePrice * (1 - sc.sellingCostPct / 100) - res.summary.loanAmount;
    pts[0].renterNetWorth = upfront;

    var padL = w < 480 ? 50 : 64, padR = 14, padT = 14, padB = 30;
    var minV = 0, maxV = 0;
    pts.forEach(function (p) {
      minV = Math.min(minV, p.buyerNetWorth, p.renterNetWorth);
      maxV = Math.max(maxV, p.buyerNetWorth, p.renterNetWorth);
    });
    var step = niceStep(maxV - minV || 1, 5);
    minV = Math.floor(minV / step) * step;
    maxV = Math.ceil(maxV / step) * step;
    if (maxV === minV) maxV = minV + step;

    var maxMonth = pts[pts.length - 1].month;
    var X = function (m) { return padL + (m / maxMonth) * (w - padL - padR); };
    var Y = function (v) { return padT + (1 - (v - minV) / (maxV - minV)) * (h - padT - padB); };
    chartGeom = { padL: padL, padR: padR, w: w, maxMonth: maxMonth, pts: pts };

    ctx.font = "12px system-ui, sans-serif";
    ctx.lineWidth = 1;
    for (var v = minV; v <= maxV + 1e-6; v += step) {
      var y = Y(v);
      ctx.strokeStyle = Math.abs(v) < 1e-6 ? cssVar("--muted") : cssVar("--grid");
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
      ctx.fillStyle = cssVar("--muted");
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      ctx.fillText(usdCompact.format(v), padL - 8, y);
    }
    var years = maxMonth / 12;
    var yStep = years > 20 ? 5 : years > 10 ? 2 : 1;
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    for (var yr = 0; yr <= years; yr += yStep) {
      var x = X(yr * 12);
      ctx.fillStyle = cssVar("--muted");
      ctx.fillText(yr === 0 ? "Now" : yr + "y", x, h - padB + 8);
    }

    var buyColor = cssVar("--buy");
    var rentColor = cssVar("--rent");

    // Shade advantage region.
    ctx.beginPath();
    pts.forEach(function (p, i) { var xx = X(p.month), yy = Y(p.buyerNetWorth); if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy); });
    for (var j = pts.length - 1; j >= 0; j--) ctx.lineTo(X(pts[j].month), Y(pts[j].renterNetWorth));
    ctx.closePath();
    ctx.fillStyle = cssVar("--accent-soft");
    ctx.fill();

    function line(key, color) {
      ctx.beginPath();
      pts.forEach(function (p, i) { var xx = X(p.month), yy = Y(p[key]); if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy); });
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.lineJoin = "round";
      ctx.stroke();
    }
    line("renterNetWorth", rentColor);
    line("buyerNetWorth", buyColor);

    // Break-even marker.
    var be = res.summary.breakEvenMonth;
    if (be !== null) {
      var bx = X(be);
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = cssVar("--muted");
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(bx, padT); ctx.lineTo(bx, h - padB); ctx.stroke();
      ctx.restore();
      var p = pts[be];
      ctx.fillStyle = buyColor;
      ctx.beginPath(); ctx.arc(bx, Y(p.buyerNetWorth), 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = cssVar("--text");
      ctx.textAlign = bx > w - 110 ? "right" : "left";
      ctx.textBaseline = "top";
      ctx.fillText("Break-even · yr " + res.summary.breakEvenYear, bx + (bx > w - 110 ? -6 : 6), padT + 2);
    }

    // Refinance marker.
    if (res.summary.refinance && res.summary.refinance.month <= maxMonth) {
      var rx = X(res.summary.refinance.month);
      ctx.save();
      ctx.setLineDash([2, 4]);
      ctx.strokeStyle = cssVar("--accent");
      ctx.beginPath(); ctx.moveTo(rx, padT); ctx.lineTo(rx, h - padB); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = cssVar("--accent");
      ctx.textAlign = "left"; ctx.textBaseline = "bottom";
      ctx.fillText("Refi", rx + 4, h - padB - 2);
    }

    if (hoverMonth !== undefined && hoverMonth !== null && pts[hoverMonth]) {
      var hp = pts[hoverMonth];
      var hx = X(hp.month);
      ctx.strokeStyle = cssVar("--muted");
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(hx, padT); ctx.lineTo(hx, h - padB); ctx.stroke();
      [[hp.buyerNetWorth, buyColor], [hp.renterNetWorth, rentColor]].forEach(function (pair) {
        ctx.fillStyle = pair[1];
        ctx.beginPath(); ctx.arc(hx, Y(pair[0]), 4.5, 0, Math.PI * 2); ctx.fill();
      });
    }
  }

  function bindChartHover() {
    var canvas = $("nwChart");
    var tip = $("chartTip");
    function move(ev) {
      if (!chartGeom || !lastResult) return;
      var rect = canvas.getBoundingClientRect();
      var cx = (ev.touches ? ev.touches[0].clientX : ev.clientX) - rect.left;
      var g = chartGeom;
      var m = Math.round((cx - g.padL) / (g.w - g.padL - g.padR) * g.maxMonth);
      m = Math.max(0, Math.min(g.maxMonth, m));
      drawChart(lastResult, m);
      var p = g.pts[m];
      var label = m === 0 ? "At purchase" : "Year " + (Math.floor((m - 1) / 12) + 1) + " · month " + m;
      tip.innerHTML = "<b>" + label + "</b>Buy: " + money(p.buyerNetWorth) + "<br>Rent + invest: " + money(p.renterNetWorth) +
        "<br>Advantage: " + signedMoney(p.buyerNetWorth - p.renterNetWorth);
      tip.hidden = false;
      var tw = tip.offsetWidth;
      var left = Math.min(Math.max(0, cx + 12), rect.width - tw);
      tip.style.left = left + "px";
      tip.style.top = "8px";
    }
    function leave() { tip.hidden = true; if (lastResult) drawChart(lastResult); }
    canvas.addEventListener("mousemove", move);
    canvas.addEventListener("mouseleave", leave);
    canvas.addEventListener("touchstart", move, { passive: true });
    canvas.addEventListener("touchmove", move, { passive: true });
    canvas.addEventListener("touchend", leave);
  }

  // ---------- Benchmarks ----------
  function renderBenchmarks(d) {
    var host = $("benchmarks");
    if (!d || !d.benchmarks) { host.innerHTML = '<p class="note">Benchmarks unavailable.</p>'; return; }
    var b = d.benchmarks;
    var pmiRows = b.pmi.byDownPayment.map(function (r) {
      return "<tr><td>" + r.downPaymentPct + "%</td><td>" + r.excellent.toFixed(2) + "%</td><td>" + r.good.toFixed(2) + "%</td><td>" + r.fair.toFixed(2) + "%</td></tr>";
    }).join("");
    var taxRows = b.propertyTaxEffectiveRates.map(function (r) {
      return "<tr><td>" + r.area + "</td><td>" + r.ratePct.toFixed(2) + "%</td></tr>";
    }).join("");
    host.innerHTML =
      '<div class="bench"><h3>PMI by down payment &amp; credit</h3><table><thead><tr><th>Down</th><th>Excellent</th><th>Good</th><th>Fair</th></tr></thead><tbody>' +
      pmiRows + '</tbody></table><p>' + b.pmi.note + "</p></div>" +
      '<div class="bench"><h3>Effective property-tax rates</h3><table><tbody>' + taxRows + "</tbody></table>" +
      "<p>Maintenance: typically " + b.maintenance.typicalAnnualPctOfValue + "% of value per year (range " + b.maintenance.rangePct.join("–") + "%). " +
      "Buyer closing costs " + b.closingCosts.buyerPctRange.join("–") + "%, selling costs about " + b.sellingCosts.typicalPct + "%.</p></div>";
  }

  // ---------- Import / export ----------
  function setStatus(msg) { $("ioStatus").textContent = msg || ""; }

  function exportJSON() {
    if (!isPro()) { needPro("Export JSON"); return; }
    var payload = {
      app: "home-offer-lab",
      version: 1,
      exportedAt: new Date().toISOString(),
      scenario: state,
      summary: lastResult ? lastResult.summary : undefined
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "home-offer-lab-scenario.json";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    setStatus("Scenario exported as home-offer-lab-scenario.json");
  }

  function importJSON(file) {
    if (!isPro()) { needPro("Import JSON"); return; }
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var obj = JSON.parse(String(reader.result));
        var sc = obj && obj.scenario && typeof obj.scenario === "object" ? obj.scenario : obj;
        if (!sc || typeof sc !== "object") throw new Error("No scenario found");
        var norm = Calc.normalizeScenario(sc, baseDefaults());
        state = norm.scenario;
        activePreset = null;
        update();
        setStatus("Imported " + file.name + (norm.warnings.length ? " (" + norm.warnings.join("; ") + ")" : ""));
      } catch (e) {
        setStatus("Could not import: " + e.message);
      }
    };
    reader.readAsText(file);
  }

  // ---------- Theme ----------
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    document.querySelector(".theme-icon").textContent = theme === "dark" ? "☀" : "☾";
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#0b1220" : "#f4f6fb");
    if (lastResult) drawChart(lastResult);
  }

  // ---------- Update loop ----------
  function update() {
    syncControls();
    markActivePreset();
    var simState = state;
    if (!isPro() && state.refiEnabled) { simState = Object.assign({}, state, { refiEnabled: false }); }
    lastResult = Calc.simulate(simState);
    renderKPIs(lastResult);
    renderBreakdown(lastResult);
    renderTable(lastResult);
    drawChart(lastResult);
    applyProGating();
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ scenario: state, preset: activePreset })); } catch (e) { /* ignore */ }
  }

  function initPro() {
    if (window.ClayFolksPro && window.ClayFolksProConfig) {
      var cfg = window.ClayFolksProConfig;
      pro = window.ClayFolksPro.init({
        app: cfg.slug,
        buyBundleUrl: cfg.buyBundleUrl,
        buyAllUrl: cfg.buyAllUrl,
        mount: ".top-actions",
        freeLabel: "Free Mode",
        onChange: function () { update(); }
      });
      var slot = pro.badge;
      if (slot && slot.parentNode && slot.parentNode.firstChild !== slot) slot.parentNode.insertBefore(slot, slot.parentNode.firstChild);
    }
  }

  function init() {
    initPro();
    buildControls();
    var savedTheme = null;
    try { savedTheme = localStorage.getItem(THEME_KEY); } catch (e) { /* ignore */ }
    if (!savedTheme && window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) savedTheme = "light";
    applyTheme(savedTheme || "dark");
    $("themeToggle").addEventListener("click", function () {
      var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
      try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* ignore */ }
    });

    $("resetBtn").addEventListener("click", function () {
      state = Calc.normalizeScenario({}, baseDefaults()).scenario;
      activePreset = null;
      update();
      setStatus("Reset to defaults.");
    });
    $("exportBtn").addEventListener("click", exportJSON);
    $("importBtn").addEventListener("click", function () { $("importFile").click(); });
    $("importFile").addEventListener("change", function (e) {
      if (e.target.files && e.target.files[0]) importJSON(e.target.files[0]);
      e.target.value = "";
    });
    $("tableToggle").addEventListener("click", function () {
      var wrap = $("tableWrap");
      var hide = !wrap.hidden;
      wrap.hidden = hide;
      $("tableToggle").textContent = hide ? "Show table" : "Hide table";
      $("tableToggle").setAttribute("aria-expanded", hide ? "false" : "true");
    });
    bindChartHover();
    var rt;
    window.addEventListener("resize", function () {
      clearTimeout(rt);
      rt = setTimeout(function () { if (lastResult) drawChart(lastResult); }, 80);
    });

    loadData().then(function (d) {
      state = Calc.normalizeScenario({}, baseDefaults()).scenario;
      renderPresets();
      renderBenchmarks(d);
      var saved = null;
      try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch (e) { saved = null; }
      var q = new URLSearchParams(location.search).get("preset");
      if (q && presets.some(function (p) { return p.id === q; })) {
        applyPreset(q);
      } else {
        if (saved && saved.scenario) {
          state = Calc.normalizeScenario(saved.scenario, baseDefaults()).scenario;
          activePreset = saved.preset || null;
        }
        update();
      }
    });

    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register("sw.js").catch(function () { /* offline support optional */ });
      });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.HomeOfferLab = { getState: function () { return state; }, getResult: function () { return lastResult; }, applyPreset: applyPreset };
})();
