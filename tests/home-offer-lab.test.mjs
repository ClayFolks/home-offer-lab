// Made by Farbod Yekta.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "../api/server.js";

const calcModule = { exports: {} };
vm.runInNewContext(readFileSync(new URL("../web/calc.js", import.meta.url), "utf8"), { module: calcModule, exports: calcModule.exports });
const Calc = calcModule.exports;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const json = (p) => JSON.parse(readFileSync(path.join(root, p), "utf8"));

test("monthly P&I matches the standard $300k / 6% / 30yr payment", () => {
  assert.ok(Math.abs(Calc.monthlyPI(300000, 6, 360) - 1798.65) < 0.01);
  assert.equal(Calc.monthlyPI(360000, 0, 360), 1000);
});

test("loan amortizes to zero at the end of the term", () => {
  const r = Calc.simulate({ horizonYears: 30, loanTermYears: 30 });
  assert.equal(r.summary.remainingBalance, 0);
  assert.equal(r.summary.loanPaidOffMonth, 360);
  assert.ok(Math.abs(r.summary.totalPrincipalPaid - r.summary.loanAmount) < 1);
});

test("PMI applies below 20% down and drops at 78% LTV", () => {
  const low = Calc.simulate({ downPaymentPct: 10 });
  assert.equal(low.summary.pmiApplies, true);
  assert.ok(low.summary.pmiDropMonth > 12);
  const dropRow = low.series; // balances decrease
  for (let i = 1; i < dropRow.length; i++) assert.ok(dropRow[i].balance <= dropRow[i - 1].balance + 1e-6 || low.summary.refinance);
  const high = Calc.simulate({ downPaymentPct: 20 });
  assert.equal(high.summary.pmiApplies, false);
  assert.equal(high.summary.totalPMI, 0);
});

test("refinance lowers P&I when the new rate is lower", () => {
  const r = Calc.simulate({ refiEnabled: true, refiYear: 5, refiRate: 4.5, mortgageRate: 7 });
  assert.ok(r.summary.refinance);
  assert.equal(r.summary.refinance.year, 5);
  assert.ok(r.summary.refinance.newPI < r.summary.refinance.oldPI);
});

test("higher rent favors buying; inputs are clamped", () => {
  const a = Calc.simulate({ monthlyRent: 1500 });
  const b = Calc.simulate({ monthlyRent: 4500 });
  assert.ok(b.summary.netWorthAdvantage > a.summary.netWorthAdvantage);
  const c = Calc.simulate({ horizonYears: 99, homePrice: "abc" });
  assert.equal(c.scenario.horizonYears, 30);
  assert.ok(c.warnings.length >= 1);
});

test("data files are valid and synced", () => {
  const p = json("data/presets.json");
  assert.ok(p.presets.length >= 5);
  for (const id of ["sterling-nova", "austin", "seattle", "chicago", "raleigh"]) assert.ok(p.presets.some((x) => x.id === id), id);
  for (const f of ["presets.json", "tax_and_cost_defaults.json"]) {
    assert.equal(readFileSync(path.join(root, "data", f), "utf8"), readFileSync(path.join(root, "web/data", f), "utf8"));
    assert.equal(readFileSync(path.join(root, "data", f), "utf8"), readFileSync(path.join(root, "mobile/data", f), "utf8"));
  }
  assert.equal(readFileSync(path.join(root, "web/calc.js"), "utf8"), readFileSync(path.join(root, "mobile/src/calc.js"), "utf8"));
});

test("PWA files exist and manifest carries required fields", () => {
  for (const f of ["web/index.html", "web/styles.css", "web/app.js", "web/calc.js", "web/sw.js", "web/manifest.webmanifest", "web/icons/icon-192.png", "web/icons/icon-512.png"]) {
    assert.ok(existsSync(path.join(root, f)), f);
  }
  const m = json("web/manifest.webmanifest");
  assert.equal(m.start_url, "./");
  assert.ok(m.icons.length >= 2);
});

test("REST API endpoints", async () => {
  const server = createServer();
  await new Promise((r) => server.listen(0, r));
  const baseUrl = "http://127.0.0.1:" + server.address().port;
  try {
    const health = await (await fetch(baseUrl + "/api/health")).json();
    assert.equal(health.ok, true);
    const presets = await (await fetch(baseUrl + "/api/presets")).json();
    assert.ok(presets.count >= 5);
    const one = await fetch(baseUrl + "/api/presets/austin");
    assert.equal(one.status, 200);
    const sim = await fetch(baseUrl + "/api/simulate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ presetId: "rate-drop-refi" }) });
    assert.equal(sim.status, 200);
    const body = await sim.json();
    assert.equal(body.amortization.length, 30);
    assert.ok(body.summary.refinance);
    assert.ok(Array.isArray(body.series));
    const bad = await fetch(baseUrl + "/api/simulate", { method: "POST", body: "{bad" });
    assert.equal(bad.status, 400);
    const missing = await fetch(baseUrl + "/api/simulate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ presetId: "nope" }) });
    assert.equal(missing.status, 404);
    const page = await fetch(baseUrl + "/");
    assert.equal(page.status, 200);
  } finally {
    server.close();
  }
});
