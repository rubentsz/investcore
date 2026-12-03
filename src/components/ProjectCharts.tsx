"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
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
  ProjectEvaluation,
} from "@/types/investcore";
import {
  convertAmount,
  formatAxisCurrency,
  formatCurrency,
  formatMonths,
} from "@/lib/currency";
import { FinanceTerm } from "./FinanceTerm";

interface ProjectChartsProps {
  project: InvestmentProject;
  evaluation: ProjectEvaluation;
  displayCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
}

interface ChartPoint {
  shortLabel: string;
  fullLabel: string;
  plannedNet: number;
  actualNet: number | null;
  plannedCumulative: number;
  forecastCumulative: number;
  actualCumulative: number | null;
  remainingLoanEscrow: number;
  availableCashBalance: number;
}

const emptySubscribe = () => () => {};

export function ProjectCharts({
  project,
  evaluation,
  displayCurrency,
  exchangeRates,
}: ProjectChartsProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [viewMode, setViewMode] = useState<"split" | "monthly" | "cumulative">(
    "split"
  );
  const hasDebt = Boolean(project.debtAmount && project.debtAmount > 0);
  const hasLoanEscrow =
    hasDebt && (evaluation.periods[0]?.remainingLoanEscrow ?? 0) > 0.01;

  const data = useMemo<ChartPoint[]>(() => {
    const conv = (v: number) =>
      convertAmount(v, project.currency, displayCurrency, exchangeRates);

    return evaluation.periods.map((p) => ({
      shortLabel: `M${p.periodIndex}`,
      fullLabel: p.label,
      plannedNet: conv(p.plannedNet),
      actualNet: p.actualNet !== null ? conv(p.actualNet) : null,
      plannedCumulative: conv(p.plannedCumulative),
      forecastCumulative: conv(p.forecastCumulative),
      actualCumulative:
        p.actualCumulative !== null ? conv(p.actualCumulative) : null,
      remainingLoanEscrow: conv(p.remainingLoanEscrow),
      availableCashBalance: conv(p.availableCashBalance),
    }));
  }, [evaluation.periods, project.currency, displayCurrency, exchangeRates]);

  const formatTooltipValue = (
    value: number | string | readonly (number | string)[] | undefined
  ) => {
    if (typeof value === "number") {
      return formatCurrency(value, displayCurrency);
    }
    return "—";
  };

  return (
    <section className="rounded-lg border border-[#E5E7EB] bg-white">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3 sm:px-5">
        <div>
          <h2 className="text-sm font-semibold text-zinc-950">
            Dinámica de Flujos y Recuperación
          </h2>
          <p className="text-xs text-zinc-500">
            Comparativa mensual de{" "}
            <FinanceTerm termKey="fcf" label="flujo de caja neto" showIcon={false} />{" "}
            y curva acumulada de{" "}
            <FinanceTerm
              termKey="payback-simple"
              label="Payback"
              showIcon={false}
            />{" "}
            {hasDebt ? "y Caja Disponible " : ""}en {displayCurrency}.
          </p>
        </div>

        <div className="inline-flex items-center rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-0.5 text-xs">
          {(
            [
              { id: "split", label: "Vista Dual" },
              { id: "monthly", label: "Flujo Mensual" },
              { id: "cumulative", label: "Curva Acumulada" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setViewMode(tab.id)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-all ${
                viewMode === tab.id
                  ? "bg-white text-zinc-950 shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                  : "text-zinc-500 hover:text-zinc-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Charts Grid */}
      <div
        className={`grid gap-px bg-[#E5E7EB] ${
          viewMode === "split" ? "grid-cols-1 xl:grid-cols-2" : "grid-cols-1"
        }`}
      >
        {/* Chart 1: Monthly Net Cashflow (Planned vs Real) */}
        {(viewMode === "split" || viewMode === "monthly") && (
          <div className="bg-white p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-700">
                Flujo Neto Mensual (Proyectado vs. Real)
              </span>
              <span className="text-[11px] tabular-nums text-zinc-400">
                {evaluation.executedPeriodsCount}/{evaluation.totalPeriodsCount}{" "}
                períodos con ejecución real
              </span>
            </div>

            <div className="h-[270px] w-full min-w-0">
              {mounted ? (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={data}
                    margin={{ top: 8, right: 12, left: 6, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#F1F5F9"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="shortLabel"
                      minTickGap={24}
                      tick={{ fontSize: 11, fill: "#71717A" }}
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
                      width={72}
                    />
                    <Tooltip
                      formatter={formatTooltipValue}
                      labelFormatter={(_label, payload) => {
                        const row = payload?.[0]?.payload as
                          | ChartPoint
                          | undefined;
                        return row?.fullLabel ?? "";
                      }}
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        border: "1px solid #E5E7EB",
                        borderRadius: "8px",
                        fontSize: "12px",
                        boxShadow: "0 8px 24px -8px rgba(9,9,11,0.12)",
                      }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }}
                    />
                    <ReferenceLine y={0} stroke="#D4D4D8" strokeWidth={1} />
                    <Bar
                      dataKey="plannedNet"
                      name="Proyectado"
                      fill="#CBD5E1"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={22}
                    />
                    <Bar
                      dataKey="actualNet"
                      name="Real Ejecutado"
                      fill="#2563EB"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={22}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full w-full animate-pulse rounded bg-[#FAFAFA]" />
              )}
            </div>
          </div>
        )}

        {/* Chart 2: Cumulative Curve & Payback Crossover + Available Cash */}
        {(viewMode === "split" || viewMode === "cumulative") && (
          <div className="bg-white p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-700">
                {hasDebt
                  ? "Flujo Acumulado y Efectivo Disponible en Caja"
                  : "Curva de Flujo Acumulado (Cruce de Payback en 0)"}
              </span>
              <span className="inline-flex flex-wrap items-center gap-2 text-[11px] tabular-nums text-zinc-500">
                <span>
                  Plan:{" "}
                  <strong className="font-medium text-zinc-800">
                    {formatMonths(evaluation.baselineSimplePayback)}
                  </strong>
                </span>
                <span className="text-zinc-300">·</span>
                <span>
                  Actualizado:{" "}
                  <strong className="font-medium text-[#2563EB]">
                    {formatMonths(evaluation.forecastSimplePayback)}
                  </strong>
                </span>
              </span>
            </div>

            <div className="h-[270px] w-full min-w-0">
              {mounted ? (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={data}
                    margin={{ top: 8, right: 12, left: 6, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#F1F5F9"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="shortLabel"
                      minTickGap={24}
                      tick={{ fontSize: 11, fill: "#71717A" }}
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
                      width={72}
                    />
                    <Tooltip
                      formatter={formatTooltipValue}
                      labelFormatter={(_label, payload) => {
                        const row = payload?.[0]?.payload as
                          | ChartPoint
                          | undefined;
                        return row?.fullLabel ?? "";
                      }}
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        border: "1px solid #E5E7EB",
                        borderRadius: "8px",
                        fontSize: "12px",
                        boxShadow: "0 8px 24px -8px rgba(9,9,11,0.12)",
                      }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }}
                    />
                    <ReferenceLine
                      y={0}
                      stroke="#10B981"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                    />
                    <Line
                      type="monotone"
                      dataKey="plannedCumulative"
                      name="Acumulado Plan (Baseline)"
                      stroke="#94A3B8"
                      strokeWidth={1.75}
                      strokeDasharray="5 4"
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="forecastCumulative"
                      name="Acumulado Proyectado Actualizado"
                      stroke="#2563EB"
                      strokeWidth={2.25}
                      dot={{ r: 2.5, fill: "#2563EB", strokeWidth: 0 }}
                      activeDot={{ r: 4.5 }}
                    />
                    {hasLoanEscrow && (
                      <Line
                        type="monotone"
                        dataKey="remainingLoanEscrow"
                        name="Saldo Remanente del Préstamo"
                        stroke="#6366F1"
                        strokeWidth={1.75}
                        strokeDasharray="4 3"
                        dot={false}
                      />
                    )}
                    {hasDebt && (
                      <Line
                        type="monotone"
                        dataKey="availableCashBalance"
                        name="Caja Disponible (Tesorería)"
                        stroke="#0284C7"
                        strokeWidth={2.25}
                        dot={{ r: 2.5, fill: "#0284C7", strokeWidth: 0 }}
                        activeDot={{ r: 4.5 }}
                      />
                    )}
                    <Line
                      type="monotone"
                      dataKey="actualCumulative"
                      name="Real Acumulado a la Fecha"
                      stroke="#10B981"
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: "#10B981", strokeWidth: 0 }}
                      connectNulls={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full w-full animate-pulse rounded bg-[#FAFAFA]" />
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
