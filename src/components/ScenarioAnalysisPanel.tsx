"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  CurrencyCode,
  ExchangeRates,
  InvestmentProject,
} from "@/types/investcore";
import {
  calculateSensitivityMatrix,
  evaluateScenarios,
} from "@/lib/finance-engine";
import {
  convertAmount,
  formatAxisCurrency,
  formatCurrency,
  formatMonths,
  formatPercent,
} from "@/lib/currency";
import { FinanceTerm } from "./FinanceTerm";

interface ScenarioAnalysisPanelProps {
  project: InvestmentProject;
  displayCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
}

const emptySubscribe = () => () => {};
const INFLOW_STEPS = [-20, -10, 0, 10, 20] as const;
const OUTFLOW_STEPS = [-10, -5, 0, 10, 20] as const;

export function ScenarioAnalysisPanel({
  project,
  displayCurrency,
  exchangeRates,
}: ScenarioAnalysisPanelProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [matrixMetric, setMatrixMetric] = useState<"npv" | "irr">("npv");

  const scenarios = useMemo(() => evaluateScenarios(project), [project]);
  const matrix = useMemo(
    () => calculateSensitivityMatrix(project, INFLOW_STEPS, OUTFLOW_STEPS),
    [project]
  );

  const conv = (amount: number) =>
    convertAmount(amount, project.currency, displayCurrency, exchangeRates);

  const chartData = useMemo(
    () =>
      scenarios.map((s) => ({
        name: s.key === "pessimistic" ? "Pesimista" : s.key === "base" ? "Base" : "Optimista",
        npv: conv(s.npv),
        irrPct: s.irrAnnual !== null ? Number((s.irrAnnual * 100).toFixed(2)) : 0,
        key: s.key,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scenarios, project.currency, displayCurrency, exchangeRates]
  );

  return (
    <div className="space-y-6">
      {/* 3 Scenario Comparison Cards */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {scenarios.map((sc) => {
          const isPositiveNpv = sc.npv >= 0;
          const borderClass =
            sc.key === "base"
              ? "border-[#2563EB] ring-1 ring-[#2563EB]/15"
              : "border-[#E5E7EB]";

          return (
            <div
              key={sc.key}
              className={`rounded-lg border bg-white p-5 flex flex-col justify-between ${borderClass}`}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-zinc-950">
                    {sc.label}
                  </h3>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                      sc.key === "pessimistic"
                        ? "bg-red-50 text-[#EF4444]"
                        : sc.key === "optimistic"
                          ? "bg-emerald-50 text-[#10B981]"
                          : "bg-blue-50 text-[#2563EB]"
                    }`}
                  >
                    {sc.key === "base"
                      ? "Vigente"
                      : `${sc.inflowDeltaPct > 0 ? "+" : ""}${sc.inflowDeltaPct}% ing / ${sc.outflowDeltaPct > 0 ? "+" : ""}${sc.outflowDeltaPct}% egr`}
                  </span>
                </div>
                <p className="mt-1 text-xs text-zinc-500">{sc.description}</p>

                <div className="mt-4 grid grid-cols-2 gap-3 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-3">
                  <div>
                    <span className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                      VAN ({displayCurrency})
                    </span>
                    <span
                      className={`mt-0.5 block text-sm font-semibold tabular-nums ${
                        isPositiveNpv ? "text-[#10B981]" : "text-[#EF4444]"
                      }`}
                    >
                      {formatCurrency(conv(sc.npv), displayCurrency, {
                        compact: true,
                        signed: true,
                      })}
                    </span>
                  </div>

                  <div>
                    <span className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                      TIR Anual
                    </span>
                    <span className="mt-0.5 block text-sm font-semibold tabular-nums text-zinc-950">
                      {formatPercent(sc.irrAnnual)}
                    </span>
                  </div>

                  <div>
                    <span className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                      Payback Simple
                    </span>
                    <span className="mt-0.5 block text-xs font-semibold tabular-nums text-zinc-800">
                      {formatMonths(sc.simplePayback)}
                    </span>
                  </div>

                  <div>
                    <span className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                      ROI Total
                    </span>
                    <span className="mt-0.5 block text-xs font-semibold tabular-nums text-zinc-800">
                      {formatPercent(sc.totalROI)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-[#E5E7EB] pt-2.5 text-xs">
                <span className="text-zinc-500">Flujo Neto Total</span>
                <span
                  className={`font-semibold tabular-nums ${
                    sc.totalNet >= 0 ? "text-zinc-900" : "text-[#EF4444]"
                  }`}
                >
                  {formatCurrency(conv(sc.totalNet), displayCurrency, {
                    signed: true,
                  })}
                </span>
              </div>
            </div>
          );
        })}
      </section>

      {/* Scenario Chart */}
      <section className="rounded-lg border border-[#E5E7EB] bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-zinc-950">
              Impacto por Escenario sobre <FinanceTerm termKey="van" label="VAN" /> ({displayCurrency})
            </h3>
            <p className="text-xs text-zinc-500">
              Los períodos ya cerrados se mantienen fijos; el estrés aplica
              exclusivamente sobre los períodos abiertos restantes.
            </p>
          </div>
        </div>

        <div className="h-[230px] w-full min-w-0">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 16, left: 4, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#F1F5F9"
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12, fill: "#52525B" }}
                  axisLine={{ stroke: "#E5E7EB" }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v: number) =>
                    formatAxisCurrency(v, displayCurrency)
                  }
                  tick={{ fontSize: 11, fill: "#71717A" }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                />
                <Tooltip
                  formatter={(v) =>
                    typeof v === "number"
                      ? formatCurrency(v, displayCurrency, { signed: true })
                      : "—"
                  }
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    border: "1px solid #E5E7EB",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <ReferenceLine y={0} stroke="#D4D4D8" />
                <Bar dataKey="npv" name="VAN" radius={[4, 4, 0, 0]} maxBarSize={64}>
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.key}
                      fill={
                        entry.npv < 0
                          ? "#EF4444"
                          : entry.key === "optimistic"
                            ? "#10B981"
                            : "#2563EB"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full w-full animate-pulse rounded bg-[#FAFAFA]" />
          )}
        </div>
      </section>

      {/* 5x5 Sensitivity Matrix */}
      <section className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-zinc-950">
              Matriz de Sensibilidad 5×5 (Ingresos vs. Egresos Futuros)
            </h3>
            <p className="text-xs text-zinc-500">
              Filas: variación de egresos abiertos · Columnas: variación de
              ingresos abiertos (tasa de descuento {project.discountRateAnnual}%).
            </p>
          </div>

          <div className="inline-flex items-center rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMatrixMetric("npv")}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-all ${
                matrixMetric === "npv"
                  ? "bg-white text-zinc-950 shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                  : "text-zinc-500 hover:text-zinc-900"
              }`}
            >
              Mostrar VAN
            </button>
            <button
              type="button"
              onClick={() => setMatrixMetric("irr")}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-all ${
                matrixMetric === "irr"
                  ? "bg-white text-zinc-950 shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                  : "text-zinc-500 hover:text-zinc-900"
              }`}
            >
              Mostrar TIR
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#FAFAFA] text-[11px] font-medium text-zinc-500">
                <th className="px-4 py-2.5 text-left">
                  Egresos \ Ingresos
                </th>
                {INFLOW_STEPS.map((inStep) => (
                  <th
                    key={inStep}
                    className={`px-3 py-2.5 text-right tabular-nums ${
                      inStep === 0 ? "text-zinc-950 font-semibold" : ""
                    }`}
                  >
                    {inStep > 0 ? `+${inStep}%` : `${inStep}%`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {matrix.map((row, rowIdx) => {
                const outStep = OUTFLOW_STEPS[rowIdx];
                return (
                  <tr key={outStep}>
                    <td
                      className={`bg-[#FAFAFA] px-4 py-2.5 font-medium tabular-nums whitespace-nowrap ${
                        outStep === 0 ? "text-zinc-950 font-semibold" : "text-zinc-600"
                      }`}
                    >
                      Egresos {outStep > 0 ? `+${outStep}%` : `${outStep}%`}
                    </td>
                    {row.map((cell) => {
                      const isBase =
                        cell.inflowDeltaPct === 0 && cell.outflowDeltaPct === 0;
                      const isPositive =
                        matrixMetric === "npv"
                          ? cell.npv >= 0
                          : cell.irrAnnual !== null &&
                            cell.irrAnnual * 100 >= project.discountRateAnnual;

                      return (
                        <td
                          key={`${cell.outflowDeltaPct}-${cell.inflowDeltaPct}`}
                          className={`px-3 py-2.5 text-right tabular-nums whitespace-nowrap transition-colors ${
                            isBase
                              ? "bg-blue-50/70 font-semibold text-zinc-950 ring-1 ring-inset ring-[#2563EB]/40"
                              : isPositive
                                ? "bg-emerald-50/35 text-[#10B981] font-medium"
                                : "bg-red-50/35 text-[#EF4444] font-medium"
                          }`}
                        >
                          {matrixMetric === "npv"
                            ? formatCurrency(conv(cell.npv), displayCurrency, {
                                compact: true,
                                signed: true,
                              })
                            : formatPercent(cell.irrAnnual)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
