"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  Check,
  Download,
  Plus,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { useInvestCore } from "@/context/InvestCoreContext";
import { evaluateConsolidatedTreasury } from "@/lib/finance-engine";
import {
  convertAmount,
  formatAxisCurrency,
  formatCurrency,
} from "@/lib/currency";
import { NumericInput } from "@/components/NumericInput";

const emptySubscribe = () => () => {};

export default function TreasuryPage() {
  const {
    projects,
    displayCurrency: displayMode,
    exchangeRates,
  } = useInvestCore();

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [initialCashUsd, setInitialCashUsd] = useState<number>(350_000);

  const commonCurrency = displayMode === "ORIGINAL" ? "USD" : displayMode;
  const initialCash = convertAmount(
    initialCashUsd,
    "USD",
    commonCurrency,
    exchangeRates
  );

  const effectiveSelectedIds = useMemo(() => {
    if (selectedIds.length === 0) {
      return projects.map((p) => p.id);
    }
    const valid = selectedIds.filter((id) =>
      projects.some((p) => p.id === id)
    );
    return valid.length > 0 ? valid : projects.map((p) => p.id);
  }, [selectedIds, projects]);

  const includedProjects = useMemo(
    () => projects.filter((p) => effectiveSelectedIds.includes(p.id)),
    [projects, effectiveSelectedIds]
  );

  const treasury = useMemo(
    () =>
      evaluateConsolidatedTreasury(
        includedProjects,
        commonCurrency,
        exchangeRates,
        initialCash
      ),
    [includedProjects, commonCurrency, exchangeRates, initialCash]
  );

  const toggleProject = (id: string) => {
    setSelectedIds((prev) => {
      const base = prev.length === 0 ? projects.map((p) => p.id) : prev;
      if (base.includes(id)) {
        if (base.length === 1) return base;
        return base.filter((x) => x !== id);
      }
      return [...base, id];
    });
  };

  const chartData = useMemo(
    () =>
      treasury.months.map((m) => ({
        label: m.label,
        totalNet: m.totalNet,
        treasuryBalance: m.treasuryBalance,
      })),
    [treasury.months]
  );

  const exportTreasuryCsv = () => {
    const fmt = (n: number) =>
      commonCurrency === "PYG" ? String(Math.round(n)) : n.toFixed(2);
    const headers = [
      "Mes",
      ...includedProjects.map((p) => `"${p.name.replace(/"/g, '""')} (${commonCurrency})"`),
      `Flujo Neto Consolidado (${commonCurrency})`,
      `Saldo Tesoreria (${commonCurrency})`,
      "Tipo",
    ];
    const rows = treasury.months.map((m) => [
      `"${m.label}"`,
      ...includedProjects.map((p) => fmt(m.byProject[p.id] ?? 0)),
      fmt(m.totalNet),
      fmt(m.treasuryBalance),
      m.isShortfall
        ? "DEFICIT CAJA"
        : m.isCashCall
          ? "Cash Call"
          : "Excedente",
    ]);
    const csv =
      "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `investcore-tesoreria-${commonCurrency}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const hasShortfall = treasury.maxCashShortfall > 0.01;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E5E7EB] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-950 sm:text-2xl">
            Tesorería Consolidada y Cash Calls
          </h1>
          <p className="mt-1 text-xs text-zinc-500 sm:text-sm">
            Calendario real mes a mes (YYYY-MM) alineando todos los proyectos en{" "}
            <strong className="font-semibold text-zinc-800">
              {commonCurrency}
            </strong>{" "}
            para anticipar necesidades máximas de capital.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportTreasuryCsv}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-[#FAFAFA]"
          >
            <Download className="h-3.5 w-3.5 text-zinc-500" />
            Exportar CSV
          </button>

          <Link
            href="/nuevo-proyecto"
            className="inline-flex items-center gap-1.5 rounded-md bg-[#2563EB] px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo Proyecto
          </Link>
        </div>
      </div>

      {/* Controls: Project Filter Chips + Editable Initial Cash */}
      <div className="flex flex-col gap-4 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-zinc-500 mr-1">
            Proyectos en Tesorería:
          </span>
          {projects.map((proj) => {
            const active = effectiveSelectedIds.includes(proj.id);
            return (
              <button
                key={proj.id}
                type="button"
                onClick={() => toggleProject(proj.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-[#2563EB] bg-white text-[#2563EB]"
                    : "border-[#E5E7EB] bg-white/60 text-zinc-500 hover:text-zinc-900"
                }`}
              >
                {active && <Check className="h-3 w-3" />}
                <span>{proj.name}</span>
                <span className="font-mono text-[10px] opacity-70">
                  {proj.currency}
                </span>
              </button>
            );
          })}
        </div>

        <label className="flex items-center gap-2.5 shrink-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700">
            <Wallet className="h-3.5 w-3.5 text-zinc-400" />
            Caja Inicial ({commonCurrency}):
          </span>
          <NumericInput
            value={initialCash}
            currency={commonCurrency}
            min={0}
            ariaLabel={`Caja inicial en ${commonCurrency}`}
            onChange={(val) =>
              setInitialCashUsd(
                convertAmount(val, commonCurrency, "USD", exchangeRates)
              )
            }
            className="w-44 rounded-md border border-[#E5E7EB] bg-white px-3 py-1.5 text-right text-xs font-semibold text-zinc-950 focus:border-[#2563EB] focus:outline-none"
          />
        </label>
      </div>

      {/* Liquidity Alert Banner */}
      {hasShortfall ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50/50 px-4 py-3 text-xs text-zinc-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
          <div>
            <strong className="font-semibold text-[#EF4444]">
              Alerta de Déficit de Liquidez:
            </strong>{" "}
            con tu caja inicial de{" "}
            <strong className="tabular-nums text-zinc-900">
              {formatCurrency(initialCash, commonCurrency)}
            </strong>
            , tu portafolio presenta un faltante máximo de{" "}
            <strong className="tabular-nums text-[#EF4444]">
              {formatCurrency(treasury.maxCashShortfall, commonCurrency)}
            </strong>{" "}
            en <strong>{treasury.lowestBalanceMonth}</strong>. Necesitarás
            inyectar capital adicional o escalonar el inicio de proyectos.
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/40 px-4 py-3 text-xs text-zinc-700">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
          <div>
            <strong className="font-semibold text-[#10B981]">
              Cobertura de Liquidez Saludable:
            </strong>{" "}
            tu caja inicial cubre el 100% del pico máximo de necesidad de
            capital ({formatCurrency(treasury.peakFundingRequired, commonCurrency)}{" "}
            en {treasury.peakFundingMonth ?? "—"}), manteniendo un saldo mínimo
            positivo de{" "}
            <strong className="tabular-nums text-zinc-900">
              {formatCurrency(treasury.lowestTreasuryBalance, commonCurrency)}
            </strong>
            .
          </div>
        </div>
      )}

      {/* 4 Treasury KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
          <div className="text-xs font-medium text-zinc-500">
            Pico Máximo de Capital (Peak Funding)
          </div>
          <div className="mt-2 text-lg font-semibold tabular-nums text-zinc-950">
            {formatCurrency(treasury.peakFundingRequired, commonCurrency)}
          </div>
          <div className="mt-1 text-[11px] text-zinc-400">
            Ocurre en: {treasury.peakFundingMonth ?? "Sin valle negativo"}
          </div>
        </div>

        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
          <div className="text-xs font-medium text-zinc-500">
            {hasShortfall
              ? "Déficit Máximo de Caja"
              : "Saldo Mínimo de Tesorería"}
          </div>
          <div
            className={`mt-2 text-lg font-semibold tabular-nums ${
              hasShortfall ? "text-[#EF4444]" : "text-[#10B981]"
            }`}
          >
            {formatCurrency(treasury.lowestTreasuryBalance, commonCurrency, {
              signed: true,
            })}
          </div>
          <div className="mt-1 text-[11px] text-zinc-400">
            Punto más bajo: {treasury.lowestBalanceMonth ?? "—"}
          </div>
        </div>

        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
          <div className="text-xs font-medium text-zinc-500">
            Total Cash Calls (Meses Negativos)
          </div>
          <div className="mt-2 text-lg font-semibold tabular-nums text-zinc-950">
            {formatCurrency(treasury.totalCashCalls, commonCurrency)}
          </div>
          <div className="mt-1 text-[11px] text-zinc-400">
            Salidas netas consolidadas del portafolio
          </div>
        </div>

        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
          <div className="text-xs font-medium text-zinc-500">
            Saldo Final de Tesorería
          </div>
          <div
            className={`mt-2 text-lg font-semibold tabular-nums ${
              treasury.endingTreasuryBalance >= initialCash
                ? "text-[#10B981]"
                : "text-[#EF4444]"
            }`}
          >
            {formatCurrency(treasury.endingTreasuryBalance, commonCurrency)}
          </div>
          <div className="mt-1 text-[11px] text-zinc-400 tabular-nums">
            Excedentes totales:{" "}
            {formatCurrency(treasury.totalSurplusDistributions, commonCurrency, {
              compact: true,
            })}
          </div>
        </div>
      </section>

      {/* Consolidated Treasury Chart */}
      <section className="rounded-lg border border-[#E5E7EB] bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950">
              Curva de Liquidez y Flujos Mensuales Consolidados ({commonCurrency})
            </h2>
            <p className="text-xs text-zinc-500">
              Barras rojas indican meses de Cash Call; la línea azul muestra tu
              saldo disponible en caja partiendo de{" "}
              {formatCurrency(initialCash, commonCurrency)}.
            </p>
          </div>
        </div>

        <div className="h-[290px] w-full min-w-0">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={chartData}
                margin={{ top: 8, right: 16, left: 4, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#F1F5F9"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: "#71717A" }}
                  axisLine={{ stroke: "#E5E7EB" }}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tickFormatter={(v: number) =>
                    formatAxisCurrency(v, commonCurrency)
                  }
                  tick={{ fontSize: 11, fill: "#71717A" }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                />
                <Tooltip
                  formatter={(val) =>
                    typeof val === "number"
                      ? formatCurrency(val, commonCurrency, { signed: true })
                      : "—"
                  }
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    border: "1px solid #E5E7EB",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <ReferenceLine
                  y={0}
                  stroke="#EF4444"
                  strokeDasharray="4 4"
                  strokeWidth={1.25}
                />
                <Bar
                  dataKey="totalNet"
                  name="Flujo Neto Mensual"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={24}
                >
                  {chartData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={entry.totalNet >= 0 ? "#10B981" : "#EF4444"}
                      fillOpacity={0.75}
                    />
                  ))}
                </Bar>
                <Line
                  type="monotone"
                  dataKey="treasuryBalance"
                  name="Saldo de Tesorería"
                  stroke="#2563EB"
                  strokeWidth={2.5}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full w-full animate-pulse rounded bg-[#FAFAFA]" />
          )}
        </div>
      </section>

      {/* Month x Project Calendar Matrix */}
      <section className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
        <div className="border-b border-[#E5E7EB] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-zinc-950">
            Calendario Mensual Mes × Proyecto ({treasury.months.length} meses)
          </h2>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Calendario mensual de tesorería por proyecto"
          className="investcore-scroll max-h-[440px] overflow-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30"
        >
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-[#FAFAFA] border-b border-[#E5E7EB] text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="sticky left-0 z-20 border-r border-[#E5E7EB] bg-[#FAFAFA] px-4 py-2.5 whitespace-nowrap">
                  Mes Calendario
                </th>
                {includedProjects.map((p) => (
                  <th
                    key={p.id}
                    className="px-3 py-2.5 text-right whitespace-nowrap max-w-[160px] truncate"
                    title={p.name}
                  >
                    {p.name.length > 20 ? `${p.name.slice(0, 20)}…` : p.name}
                  </th>
                ))}
                <th className="px-3 py-2.5 text-right whitespace-nowrap">
                  Neto Mensual
                </th>
                <th className="px-4 py-2.5 text-right whitespace-nowrap">
                  Saldo en Caja
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {treasury.months.map((row) => (
                <tr
                  key={row.monthKey}
                  className={
                    row.isShortfall
                      ? "bg-[#FEF2F2] hover:bg-red-100/60"
                      : "bg-white hover:bg-[#FAFAFA]"
                  }
                >
                  <td
                    className={`sticky left-0 z-10 border-r border-[#E5E7EB] px-4 py-2 font-medium text-zinc-900 whitespace-nowrap ${
                      row.isShortfall ? "bg-[#FEF2F2]" : "bg-white"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span>{row.label}</span>
                      {row.isShortfall ? (
                        <span className="rounded bg-red-100 px-1.5 py-0.5 text-[9px] font-semibold text-[#EF4444]">
                          DÉFICIT
                        </span>
                      ) : row.isCashCall ? (
                        <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[9px] font-medium text-zinc-600">
                          Cash Call
                        </span>
                      ) : null}
                    </div>
                  </td>

                  {includedProjects.map((p) => {
                    const val = row.byProject[p.id];
                    return (
                      <td
                        key={p.id}
                        className="px-3 py-2 text-right tabular-nums text-zinc-600 whitespace-nowrap"
                      >
                        {val !== undefined
                          ? formatCurrency(val, commonCurrency, {
                              signed: true,
                            })
                          : "—"}
                      </td>
                    );
                  })}

                  <td
                    className={`px-3 py-2 text-right tabular-nums font-semibold whitespace-nowrap ${
                      row.totalNet >= 0 ? "text-[#10B981]" : "text-[#EF4444]"
                    }`}
                  >
                    {formatCurrency(row.totalNet, commonCurrency, {
                      signed: true,
                    })}
                  </td>

                  <td
                    className={`px-4 py-2 text-right tabular-nums font-semibold whitespace-nowrap ${
                      row.isShortfall ? "text-[#EF4444]" : "text-zinc-950"
                    }`}
                  >
                    {formatCurrency(row.treasuryBalance, commonCurrency, {
                      signed: true,
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
