// Made by Farbod Yekta.
/*
 * Home Offer Lab - rent-vs-buy and mortgage calculation engine.
 * Pure functions, zero dependencies. Runs in the browser (window.HomeOfferCalc),
 * Node.js (module.exports, used by the REST API and tests) and React Native.
 *
 * Model summary
 *  - Mortgage: standard fixed-rate amortization, monthly steps.
 *  - PMI: applies when the down payment is below 20% of the price; auto-terminates
 *    at the first month the scheduled balance is <= 78% of the original price.
 *  - Property tax: rate x current (appreciated) home value. Maintenance: % of value.
 *  - Insurance and HOA inflate at the general inflation rate.
 *  - Refinance: at the start of refinance year X the remaining balance is refinanced
 *    at the new rate for the chosen new term; the refi closing cost is paid in cash.
 *  - Rent vs buy: both sides start with the same cash (down payment + buyer closing
 *    costs). The renter invests it; each month whichever side spends less on housing
 *    invests the difference at the alternative investment return (after tax drag).
 *  - Buyer net worth  = home value - selling costs - loan balance + buyer side portfolio.
 *  - Renter net worth = invested down payment/closing costs + accumulated savings.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.HomeOfferCalc = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var DEFAULTS = {
    homePrice: 675000,
    downPaymentPct: 10,
    mortgageRate: 6.4,
    loanTermYears: 30,
    propertyTaxRate: 0.89,
    hoaMonthly: 75,
    insuranceAnnual: 1650,
    maintenancePct: 1,
    closingCostPct: 3,
    sellingCostPct: 6,
    monthlyRent: 2850,
    rentGrowthPct: 3.5,
    appreciationPct: 3.2,
    investmentReturnPct: 6,
    inflationPct: 2.5,
    pmiRatePct: 0.6,
    horizonYears: 30,
    marginalTaxRatePct: 24,
    itemizeDeductions: true,
    investmentTaxDragPct: 15,
    refiEnabled: false,
    refiYear: 5,
    refiRate: 5,
    refiCostPct: 2,
    refiTermYears: 30
  };

  var LIMITS = {
    homePrice: [25000, 20000000],
    downPaymentPct: [0, 100],
    mortgageRate: [0, 20],
    propertyTaxRate: [0, 5],
    hoaMonthly: [0, 5000],
    insuranceAnnual: [0, 100000],
    maintenancePct: [0, 10],
    closingCostPct: [0, 15],
    sellingCostPct: [0, 15],
    monthlyRent: [0, 100000],
    rentGrowthPct: [-10, 20],
    appreciationPct: [-15, 20],
    investmentReturnPct: [-10, 25],
    inflationPct: [-5, 20],
    pmiRatePct: [0, 5],
    horizonYears: [5, 30],
    marginalTaxRatePct: [0, 55],
    investmentTaxDragPct: [0, 50],
    refiYear: [2, 30],
    refiRate: [0, 20],
    refiCostPct: [0, 10],
    refiTermYears: [5, 40]
  };

  function num(v) {
    if (typeof v === "string") v = v.replace(/[$,%\s]/g, "");
    var n = Number(v);
    return Number.isFinite(n) ? n : NaN;
  }

  function bool(v) {
    if (typeof v === "string") return /^(true|1|yes|on)$/i.test(v.trim());
    return !!v;
  }

  /**
   * Merge user input over defaults, clamping numeric values to sane limits.
   * Returns { scenario, warnings }.
   */
  function normalizeScenario(input, base) {
    var src = input && typeof input === "object" ? input : {};
    var out = {};
    var warnings = [];
    var d = Object.assign({}, DEFAULTS, base || {});
    Object.keys(DEFAULTS).forEach(function (k) {
      var def = d[k];
      if (typeof def === "boolean") {
        out[k] = src[k] === undefined || src[k] === null ? def : bool(src[k]);
        return;
      }
      var v = src[k] === undefined || src[k] === null || src[k] === "" ? def : num(src[k]);
      if (!Number.isFinite(v)) {
        warnings.push(k + " was not a number; used default " + def);
        v = def;
      }
      var lim = LIMITS[k];
      if (lim) {
        if (v < lim[0]) { warnings.push(k + " raised to minimum " + lim[0]); v = lim[0]; }
        if (v > lim[1]) { warnings.push(k + " lowered to maximum " + lim[1]); v = lim[1]; }
      }
      if (k === "loanTermYears") {
        var t = Math.round(v);
        if (t !== 15 && t !== 20 && t !== 30) {
          t = t < 18 ? 15 : t < 25 ? 20 : 30;
          if (src[k] !== undefined) warnings.push("loanTermYears snapped to " + t);
        }
        v = t;
      }
      if (k === "horizonYears" || k === "refiYear" || k === "refiTermYears") v = Math.round(v);
      out[k] = v;
    });
    return { scenario: out, warnings: warnings };
  }

  /** Fixed-rate monthly principal & interest payment. Rates are annual percentages. */
  function monthlyPI(principal, annualRatePct, months) {
    if (principal <= 0 || months <= 0) return 0;
    var r = annualRatePct / 100 / 12;
    if (r === 0) return principal / months;
    var f = Math.pow(1 + r, months);
    return principal * r * f / (f - 1);
  }

  function round2(n) { return Math.round(n * 100) / 100; }

  /**
   * Run the full monthly simulation.
   * @param {object} input scenario (partial allowed)
   * @returns {object} result with summary, monthly series, yearly rows, schedule
   */
  function simulate(input) {
    var norm = normalizeScenario(input);
    var s = norm.scenario;
    var price = s.homePrice;
    var down = price * s.downPaymentPct / 100;
    var loan0 = price - down;
    var closing = price * s.closingCostPct / 100;
    var upfront = down + closing;
    var termMonths = s.loanTermYears * 12;
    var horizonMonths = s.horizonYears * 12;

    var balance = loan0;
    var rate = s.mortgageRate;
    var monthsLeft = termMonths;
    var pi = monthlyPI(balance, rate, monthsLeft);

    var hasPMI = s.downPaymentPct < 20 && loan0 > 0;
    var pmiMonthly = hasPMI ? loan0 * s.pmiRatePct / 100 / 12 : 0;
    var pmiDropMonth = hasPMI ? null : 0;

    var apprM = Math.pow(1 + s.appreciationPct / 100, 1 / 12) - 1;
    var rentM = Math.pow(1 + s.rentGrowthPct / 100, 1 / 12) - 1;
    var inflM = Math.pow(1 + s.inflationPct / 100, 1 / 12) - 1;
    var netReturn = s.investmentReturnPct / 100 * (1 - s.investmentTaxDragPct / 100);
    var invM = Math.pow(1 + netReturn, 1 / 12) - 1;
    var taxRate = s.marginalTaxRatePct / 100;

    var renterPortfolio = upfront;
    var buyerPortfolio = 0;

    var totalInterest = 0, totalPrincipal = 0, totalPMI = 0, totalTax = 0;
    var totalMaint = 0, totalIns = 0, totalHoa = 0, totalRent = 0, totalTaxSavings = 0;
    var refiEvent = null;
    var refiMonth = s.refiEnabled ? (s.refiYear - 1) * 12 + 1 : -1;

    var monthly = [];
    var yearly = [];
    var breakEvenMonth = null;
    var firstMonth = null;

    for (var m = 1; m <= horizonMonths; m++) {
      var yearIndex = Math.ceil(m / 12);
      var refiCostThisMonth = 0;
      var refiThisMonth = false;

      if (m === refiMonth && balance > 0.005) {
        var oldPI = pi;
        var oldRate = rate;
        refiCostThisMonth = balance * s.refiCostPct / 100;
        rate = s.refiRate;
        monthsLeft = s.refiTermYears * 12;
        pi = monthlyPI(balance, rate, monthsLeft);
        refiThisMonth = true;
        refiEvent = {
          year: s.refiYear,
          month: m,
          balance: round2(balance),
          oldRate: oldRate,
          newRate: rate,
          oldPI: round2(oldPI),
          newPI: round2(pi),
          monthlyPIChange: round2(pi - oldPI),
          closingCost: round2(refiCostThisMonth),
          newTermYears: s.refiTermYears
        };
      }

      // PMI auto-termination: scheduled balance at or below 78% of original value.
      if (hasPMI && pmiDropMonth === null && balance <= price * 0.78 + 1e-6) {
        pmiDropMonth = m;
      }
      var pmi = hasPMI && pmiDropMonth === null ? pmiMonthly : 0;

      var interest = balance * rate / 100 / 12;
      var principal = 0;
      var piPaid = 0;
      if (balance > 0.005) {
        principal = Math.min(balance, pi - interest);
        if (principal < 0) principal = 0;
        piPaid = interest + principal;
        balance -= principal;
        if (balance < 0.005) balance = 0;
        monthsLeft -= 1;
      } else {
        interest = 0;
      }

      var value = price * Math.pow(1 + apprM, m);
      var tax = value * s.propertyTaxRate / 100 / 12;
      var maint = value * s.maintenancePct / 100 / 12;
      var ins = s.insuranceAnnual / 12 * Math.pow(1 + inflM, m - 1);
      var hoa = s.hoaMonthly * Math.pow(1 + inflM, m - 1);

      var taxSavings = s.itemizeDeductions ? (interest + tax) * taxRate : 0;
      var ownerCost = piPaid + tax + ins + hoa + pmi + maint + refiCostThisMonth;
      var ownerNet = ownerCost - taxSavings;
      var rent = s.monthlyRent * Math.pow(1 + rentM, m - 1);

      var diff = ownerNet - rent;
      if (diff > 0) renterPortfolio += diff; else buyerPortfolio += -diff;
      renterPortfolio *= 1 + invM;
      buyerPortfolio *= 1 + invM;

      totalInterest += interest;
      totalPrincipal += principal;
      totalPMI += pmi;
      totalTax += tax;
      totalMaint += maint;
      totalIns += ins;
      totalHoa += hoa;
      totalRent += rent;
      totalTaxSavings += taxSavings;

      var saleProceeds = value * (1 - s.sellingCostPct / 100) - balance;
      var buyerNW = saleProceeds + buyerPortfolio;
      var renterNW = renterPortfolio;

      var row = {
        month: m,
        year: yearIndex,
        homeValue: value,
        balance: balance,
        equity: value - balance,
        paymentPI: piPaid,
        interest: interest,
        principal: principal,
        tax: tax,
        insurance: ins,
        hoa: hoa,
        pmi: pmi,
        maintenance: maint,
        refiCost: refiCostThisMonth,
        taxSavings: taxSavings,
        ownerMonthlyCost: ownerCost,
        rent: rent,
        buyerNetWorth: buyerNW,
        renterNetWorth: renterNW,
        advantage: buyerNW - renterNW,
        rate: rate,
        refi: refiThisMonth
      };
      monthly.push(row);
      if (m === 1) firstMonth = row;
      if (breakEvenMonth === null && buyerNW >= renterNW) breakEvenMonth = m;

      if (m % 12 === 0) {
        var y = {
          year: yearIndex,
          homeValue: round2(value),
          balance: round2(balance),
          equity: round2(value - balance),
          ltvPct: value > 0 ? round2(balance / value * 100) : 0,
          rate: rate,
          paymentPI: round2(piPaid),
          ownerMonthlyCost: round2(ownerCost - refiCostThisMonth),
          rent: round2(rent),
          pmi: round2(pmi),
          buyerNetWorth: round2(buyerNW),
          renterNetWorth: round2(renterNW),
          advantage: round2(buyerNW - renterNW),
          interestYear: 0,
          principalYear: 0,
          refi: false
        };
        for (var k = m - 12; k < m; k++) {
          y.interestYear += monthly[k].interest;
          y.principalYear += monthly[k].principal;
          if (monthly[k].refi) y.refi = true;
        }
        y.interestYear = round2(y.interestYear);
        y.principalYear = round2(y.principalYear);
        y.cumulativeInterest = round2(totalInterest);
        yearly.push(y);
      }
    }

    var last = monthly[monthly.length - 1];
    var fm = firstMonth;
    var breakdown = {
      principalAndInterest: round2(fm.paymentPI),
      propertyTax: round2(fm.tax),
      insurance: round2(fm.insurance),
      hoa: round2(fm.hoa),
      pmi: round2(fm.pmi),
      maintenance: round2(fm.maintenance)
    };
    var grossMonthly = fm.paymentPI + fm.tax + fm.insurance + fm.hoa + fm.pmi + fm.maintenance;

    var beYear = breakEvenMonth === null ? null : Math.ceil(breakEvenMonth / 12);
    var verdict;
    if (breakEvenMonth === null) verdict = "rent";
    else if (last.advantage >= 0) verdict = "buy";
    else verdict = "mixed";

    return {
      scenario: s,
      warnings: norm.warnings,
      summary: {
        homePrice: round2(price),
        downPayment: round2(down),
        loanAmount: round2(loan0),
        closingCosts: round2(closing),
        upfrontCash: round2(upfront),
        monthlyPI: round2(pi0(loan0, s)),
        monthlyOwnershipCost: round2(grossMonthly),
        monthlyOwnershipCostAfterTax: round2(grossMonthly - fm.taxSavings),
        monthlyTaxSavings: round2(fm.taxSavings),
        monthlyRent: round2(s.monthlyRent),
        breakdown: breakdown,
        breakEvenMonth: breakEvenMonth,
        breakEvenYear: beYear,
        breakEvenLabel: breakEvenMonth === null
          ? "Not within " + s.horizonYears + " yrs"
          : (breakEvenMonth === 1 && yearly[0].advantage >= 0 && breakEvenMonth <= 12 && beYear === 1 ? "Year 1" : "Year " + beYear),
        verdict: verdict,
        netWorthAdvantage: round2(last.advantage),
        buyerNetWorth: round2(last.buyerNetWorth),
        renterNetWorth: round2(last.renterNetWorth),
        totalInterestPaid: round2(totalInterest),
        totalPrincipalPaid: round2(totalPrincipal),
        remainingBalance: round2(last.balance),
        finalHomeValue: round2(last.homeValue),
        finalEquity: round2(last.equity),
        totalPMI: round2(totalPMI),
        totalPropertyTax: round2(totalTax),
        totalMaintenance: round2(totalMaint),
        totalInsurance: round2(totalIns),
        totalHOA: round2(totalHoa),
        totalRentPaid: round2(totalRent),
        totalTaxSavings: round2(totalTaxSavings),
        pmiApplies: hasPMI,
        pmiDropMonth: pmiDropMonth,
        pmiDropYear: pmiDropMonth ? Math.ceil(pmiDropMonth / 12) : null,
        pmiMonthly: round2(pmiMonthly),
        loanPaidOffMonth: (function () {
          for (var i = 0; i < monthly.length; i++) if (monthly[i].balance <= 0) return i + 1;
          return null;
        })(),
        refinance: refiEvent,
        horizonYears: s.horizonYears
      },
      yearly: yearly,
      series: monthly.map(function (r) {
        return {
          month: r.month,
          buyerNetWorth: round2(r.buyerNetWorth),
          renterNetWorth: round2(r.renterNetWorth),
          homeValue: round2(r.homeValue),
          balance: round2(r.balance)
        };
      })
    };
  }

  function pi0(loan0, s) { return monthlyPI(loan0, s.mortgageRate, s.loanTermYears * 12); }

  /**
   * Full amortization schedule grouped by year, with the refinance applied.
   */
  function amortizationSchedule(input) {
    var res = simulate(input);
    return res.yearly;
  }

  return {
    DEFAULTS: DEFAULTS,
    LIMITS: LIMITS,
    normalizeScenario: normalizeScenario,
    monthlyPI: monthlyPI,
    simulate: simulate,
    amortizationSchedule: amortizationSchedule
  };
});
