// Made by Farbod Yekta.
/**
 * Home Offer Lab - React Native (Expo) app.
 * Shares the rent-vs-buy engine (src/calc.js) and JSON presets (data/) with the web app.
 */
import React, { useMemo, useState } from "react";
import {
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TextInput,
  Pressable,
  Switch,
  StyleSheet,
  StatusBar,
  useColorScheme,
} from "react-native";
import { StatusBar as ExpoStatusBar } from "expo-status-bar";
import Calc from "./src/calc";
import presetsData from "./data/presets.json";
import defaultsData from "./data/tax_and_cost_defaults.json";

const BASE = Object.assign({}, Calc.DEFAULTS, defaultsData.defaults || {});

const FIELDS = [
  { key: "homePrice", label: "Home price ($)", step: 5000 },
  { key: "downPaymentPct", label: "Down payment (%)", step: 1 },
  { key: "mortgageRate", label: "Mortgage rate (%)", step: 0.125 },
  { key: "propertyTaxRate", label: "Property tax rate (%)", step: 0.05 },
  { key: "hoaMonthly", label: "HOA / month ($)", step: 10 },
  { key: "insuranceAnnual", label: "Insurance / year ($)", step: 100 },
  { key: "maintenancePct", label: "Maintenance (% of value / yr)", step: 0.1 },
  { key: "monthlyRent", label: "Monthly rent ($)", step: 50 },
  { key: "rentGrowthPct", label: "Rent growth (% / yr)", step: 0.25 },
  { key: "appreciationPct", label: "Home appreciation (% / yr)", step: 0.25 },
  { key: "investmentReturnPct", label: "Investment return (% / yr)", step: 0.25 },
  { key: "horizonYears", label: "Horizon (years, 5–30)", step: 1 },
];

const REFI_FIELDS = [
  { key: "refiYear", label: "Refinance in year", step: 1 },
  { key: "refiRate", label: "New rate (%)", step: 0.125 },
  { key: "refiCostPct", label: "Refi closing cost (% of balance)", step: 0.25 },
];

const PARTS = [
  { key: "principalAndInterest", label: "Principal & interest", color: "#4f8cff" },
  { key: "propertyTax", label: "Property tax", color: "#a78bfa" },
  { key: "insurance", label: "Insurance", color: "#22d3ee" },
  { key: "hoa", label: "HOA", color: "#f472b6" },
  { key: "pmi", label: "PMI", color: "#fb7185" },
  { key: "maintenance", label: "Maintenance", color: "#fbbf24" },
];

const money = (n) =>
  (n < 0 ? "-$" : "$") + Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const signed = (n) => (n > 0 ? "+" : "") + money(n);

function theme(dark) {
  return dark
    ? { bg: "#0b1220", panel: "#131d33", panel2: "#18243f", border: "#23314f", text: "#e8edf7", muted: "#93a1bd", accent: "#4f8cff" }
    : { bg: "#f4f6fb", panel: "#ffffff", panel2: "#f1f4fa", border: "#dde3ef", text: "#14203a", muted: "#5b6884", accent: "#2f6fe0" };
}

function Stepper({ field, value, onChange, t }) {
  const [draft, setDraft] = useState(null);
  const commit = () => {
    if (draft === null) return;
    const n = Number(String(draft).replace(/[$,%\s]/g, ""));
    if (Number.isFinite(n)) onChange(n);
    setDraft(null);
  };
  const bump = (dir) => onChange(Math.round((Number(value) + dir * field.step) * 1000) / 1000);
  return (
    <View style={styles.row}>
      <Text style={[styles.label, { color: t.text }]}>{field.label}</Text>
      <View style={styles.stepper}>
        <Pressable onPress={() => bump(-1)} style={[styles.stepBtn, { borderColor: t.border, backgroundColor: t.panel2 }]}>
          <Text style={[styles.stepTxt, { color: t.text }]}>−</Text>
        </Pressable>
        <TextInput
          value={draft === null ? String(value) : draft}
          onChangeText={setDraft}
          onBlur={commit}
          onSubmitEditing={commit}
          keyboardType="decimal-pad"
          style={[styles.input, { color: t.text, borderColor: t.border, backgroundColor: t.panel2 }]}
        />
        <Pressable onPress={() => bump(1)} style={[styles.stepBtn, { borderColor: t.border, backgroundColor: t.panel2 }]}>
          <Text style={[styles.stepTxt, { color: t.text }]}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Segmented({ options, value, onChange, t, suffix }) {
  return (
    <View style={[styles.segment, { backgroundColor: t.panel2, borderColor: t.border }]}>
      {options.map((o) => {
        const on = o === value;
        return (
          <Pressable key={o} onPress={() => onChange(o)} style={[styles.segBtn, on && { backgroundColor: t.accent }]}>
            <Text style={{ color: on ? "#fff" : t.muted, fontWeight: on ? "700" : "500" }}>
              {o}
              {suffix || ""}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Simple net-worth comparison drawn with Views (no chart library). */
function NetWorthBars({ yearly, t }) {
  const max = Math.max(1, ...yearly.map((y) => Math.max(y.buyerNetWorth, y.renterNetWorth)));
  const stride = yearly.length > 15 ? 2 : 1;
  return (
    <View>
      {yearly
        .filter((y, i) => i % stride === stride - 1 || i === yearly.length - 1)
        .map((y) => (
          <View key={y.year} style={styles.barRow}>
            <Text style={[styles.barYear, { color: t.muted }]}>{y.year}</Text>
            <View style={{ flex: 1 }}>
              <View style={[styles.bar, { width: Math.max(1, (Math.max(0, y.buyerNetWorth) / max) * 100) + "%", backgroundColor: "#34d399" }]} />
              <View style={[styles.bar, { width: Math.max(1, (Math.max(0, y.renterNetWorth) / max) * 100) + "%", backgroundColor: "#f59e0b" }]} />
            </View>
            <Text style={[styles.barAdv, { color: y.advantage >= 0 ? "#34d399" : "#f87171" }]}>{signed(y.advantage)}</Text>
          </View>
        ))}
      <View style={styles.legendRow}>
        <Text style={{ color: "#34d399" }}>■ Buy</Text>
        <Text style={{ color: "#f59e0b" }}>■ Rent + invest</Text>
      </View>
    </View>
  );
}

export default function App() {
  const dark = useColorScheme() !== "light";
  const t = theme(dark);
  const [scenario, setScenario] = useState(() => Calc.normalizeScenario({}, BASE).scenario);
  const [presetId, setPresetId] = useState(null);
  const [showTable, setShowTable] = useState(false);

  const result = useMemo(() => Calc.simulate(scenario), [scenario]);
  const s = result.summary;

  const set = (key, value) => {
    setPresetId(null);
    setScenario((prev) => Calc.normalizeScenario(Object.assign({}, prev, { [key]: value })).scenario);
  };
  const applyPreset = (p) => {
    setPresetId(p.id);
    setScenario(Calc.normalizeScenario(p.scenario || {}, BASE).scenario);
  };

  const totalParts = PARTS.reduce((a, p) => a + s.breakdown[p.key], 0);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.bg }]}>
      <ExpoStatusBar style={dark ? "light" : "dark"} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.h1, { color: t.text }]}>Home Offer Lab</Text>
        <Text style={{ color: t.muted, marginBottom: 12 }}>Rent vs. Buy & Mortgage Stress Tester</Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
          {presetsData.presets.map((p) => {
            const on = p.id === presetId;
            return (
              <Pressable
                key={p.id}
                onPress={() => applyPreset(p)}
                style={[styles.chip, { borderColor: on ? t.accent : t.border, backgroundColor: on ? t.panel2 : t.panel }]}
              >
                <Text style={{ color: on ? t.accent : t.text }}>{p.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.kpiGrid}>
          <View style={[styles.kpi, { backgroundColor: t.panel, borderColor: t.border }]}>
            <Text style={[styles.kpiLabel, { color: t.muted }]}>Monthly ownership</Text>
            <Text style={[styles.kpiValue, { color: t.text }]}>{money(s.monthlyOwnershipCost)}</Text>
          </View>
          <View style={[styles.kpi, { backgroundColor: t.panel, borderColor: t.border }]}>
            <Text style={[styles.kpiLabel, { color: t.muted }]}>Break-even</Text>
            <Text style={[styles.kpiValue, { color: t.text }]}>{s.breakEvenYear === null ? "Never" : "Year " + s.breakEvenYear}</Text>
          </View>
          <View style={[styles.kpi, { backgroundColor: t.panel, borderColor: t.border }]}>
            <Text style={[styles.kpiLabel, { color: t.muted }]}>NW advantage ({s.horizonYears}y)</Text>
            <Text style={[styles.kpiValue, { color: s.netWorthAdvantage >= 0 ? "#34d399" : "#f87171" }]}>{signed(s.netWorthAdvantage)}</Text>
          </View>
          <View style={[styles.kpi, { backgroundColor: t.panel, borderColor: t.border }]}>
            <Text style={[styles.kpiLabel, { color: t.muted }]}>Total interest</Text>
            <Text style={[styles.kpiValue, { color: t.text }]}>{money(s.totalInterestPaid)}</Text>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: t.panel, borderColor: t.border }]}>
          <Text style={[styles.h2, { color: t.text }]}>Monthly payment breakdown</Text>
          <View style={styles.stack}>
            {PARTS.filter((p) => s.breakdown[p.key] > 0).map((p) => (
              <View key={p.key} style={{ flex: s.breakdown[p.key] / totalParts, backgroundColor: p.color }} />
            ))}
          </View>
          {PARTS.map((p) => (
            <View key={p.key} style={styles.legendItem}>
              <View style={[styles.swatch, { backgroundColor: p.color }]} />
              <Text style={{ color: t.text, flex: 1 }}>{p.label}</Text>
              <Text style={{ color: t.muted }}>{money(s.breakdown[p.key])}</Text>
            </View>
          ))}
          <Text style={{ color: t.muted, marginTop: 8 }}>
            Rent today: {money(s.monthlyRent)}/mo ·{" "}
            {s.pmiApplies
              ? s.pmiDropMonth
                ? "PMI drops in month " + s.pmiDropMonth
                : "PMI for life of comparison"
              : "No PMI (20%+ down)"}
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: t.panel, borderColor: t.border }]}>
          <Text style={[styles.h2, { color: t.text }]}>Net worth by year</Text>
          <NetWorthBars yearly={result.yearly} t={t} />
        </View>

        <View style={[styles.card, { backgroundColor: t.panel, borderColor: t.border }]}>
          <Text style={[styles.h2, { color: t.text }]}>Scenario</Text>
          {FIELDS.map((f) => (
            <Stepper key={f.key} field={f} value={scenario[f.key]} onChange={(v) => set(f.key, v)} t={t} />
          ))}
          <View style={styles.row}>
            <Text style={[styles.label, { color: t.text }]}>Loan term</Text>
            <Segmented options={[15, 20, 30]} value={scenario.loanTermYears} onChange={(v) => set("loanTermYears", v)} t={t} suffix=" yr" />
          </View>
          <View style={styles.row}>
            <Text style={[styles.label, { color: t.text }]}>Itemize interest & tax</Text>
            <Switch value={scenario.itemizeDeductions} onValueChange={(v) => set("itemizeDeductions", v)} />
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: t.panel, borderColor: t.border }]}>
          <View style={styles.row}>
            <Text style={[styles.h2, { color: t.text, marginBottom: 0 }]}>Rate drop / refinance</Text>
            <Switch value={scenario.refiEnabled} onValueChange={(v) => set("refiEnabled", v)} />
          </View>
          {scenario.refiEnabled && (
            <View style={{ marginTop: 8 }}>
              {REFI_FIELDS.map((f) => (
                <Stepper key={f.key} field={f} value={scenario[f.key]} onChange={(v) => set(f.key, v)} t={t} />
              ))}
              <View style={styles.row}>
                <Text style={[styles.label, { color: t.text }]}>New term</Text>
                <Segmented options={[15, 30]} value={scenario.refiTermYears} onChange={(v) => set("refiTermYears", v)} t={t} suffix=" yr" />
              </View>
              {s.refinance && (
                <Text style={{ color: t.muted }}>
                  Year {s.refinance.year}: P&I {money(s.refinance.oldPI)} → {money(s.refinance.newPI)}/mo, cost {money(s.refinance.closingCost)}
                </Text>
              )}
            </View>
          )}
        </View>

        <View style={[styles.card, { backgroundColor: t.panel, borderColor: t.border }]}>
          <Pressable onPress={() => setShowTable((v) => !v)} style={styles.row}>
            <Text style={[styles.h2, { color: t.text, marginBottom: 0 }]}>Amortization & equity</Text>
            <Text style={{ color: t.accent }}>{showTable ? "Hide" : "Show"}</Text>
          </Pressable>
          {showTable &&
            result.yearly.map((y) => (
              <View key={y.year} style={[styles.tableRow, { borderColor: t.border }]}>
                <Text style={{ color: t.text, width: 54 }}>Yr {y.year}{y.refi ? " ↻" : ""}</Text>
                <Text style={{ color: t.muted, flex: 1 }}>Bal {money(y.balance)}</Text>
                <Text style={{ color: t.muted, flex: 1 }}>Eq {money(y.equity)}</Text>
                <Text style={{ color: y.advantage >= 0 ? "#34d399" : "#f87171" }}>{signed(y.advantage)}</Text>
              </View>
            ))}
        </View>

        <Pressable
          onPress={() => {
            setPresetId(null);
            setScenario(Calc.normalizeScenario({}, BASE).scenario);
          }}
          style={[styles.reset, { borderColor: t.border }]}
        >
          <Text style={{ color: t.accent }}>Reset to defaults</Text>
        </Pressable>

        <Text style={[styles.footer, { color: t.muted }]}>Estimates for education only, not financial advice.{"\n"}Copyright (c) 2026 ClayFolks</Text>
      </ScrollView>
      <StatusBar hidden={false} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 16, paddingBottom: 32 },
  h1: { fontSize: 24, fontWeight: "700" },
  h2: { fontSize: 16, fontWeight: "700", marginBottom: 10 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, marginRight: 8 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  kpi: { width: "48.5%", borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 10 },
  kpiLabel: { fontSize: 12, textTransform: "uppercase", letterSpacing: 0.5 },
  kpiValue: { fontSize: 20, fontWeight: "700", marginTop: 4 },
  card: { borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 },
  stack: { flexDirection: "row", height: 22, borderRadius: 6, overflow: "hidden", marginBottom: 8 },
  legendItem: { flexDirection: "row", alignItems: "center", paddingVertical: 3 },
  swatch: { width: 12, height: 12, borderRadius: 3, marginRight: 8 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginVertical: 5 },
  label: { flex: 1, fontSize: 14, paddingRight: 8 },
  stepper: { flexDirection: "row", alignItems: "center" },
  stepBtn: { width: 34, height: 34, borderWidth: 1, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  stepTxt: { fontSize: 18, fontWeight: "600" },
  input: { width: 92, height: 34, borderWidth: 1, borderRadius: 8, marginHorizontal: 6, textAlign: "right", paddingHorizontal: 8 },
  segment: { flexDirection: "row", borderWidth: 1, borderRadius: 10, padding: 3 },
  segBtn: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 8 },
  barRow: { flexDirection: "row", alignItems: "center", marginBottom: 5 },
  barYear: { width: 24, fontSize: 11 },
  bar: { height: 5, borderRadius: 3, marginVertical: 1 },
  barAdv: { width: 84, textAlign: "right", fontSize: 11 },
  legendRow: { flexDirection: "row", justifyContent: "space-around", marginTop: 6 },
  tableRow: { flexDirection: "row", paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  reset: { borderWidth: 1, borderRadius: 10, padding: 10, alignItems: "center" },
  footer: { textAlign: "center", fontSize: 12, marginTop: 16 },
});
