"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Dices, RotateCcw } from "lucide-react";
import type {
  CurrencyCode,
  ExchangeRates,
  InvestmentProject,
} from "@/types/investcore";
import { runMonteCarloSimulation } from "@/lib/finance-engine";
import {
  convertAmount,
  formatAxisCurrency,
  formatCurrency,
  formatPercent,
} from "@/lib/currency";
import { FinanceTerm } from "./FinanceTerm";

interface MonteCarloPanelProps {
  project: InvestmentProject;
  displayCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
}

const emptySubscribe = () => () => {};

export function MonteCarloPanel({
  project,
  displayCurrency,
  exchangeRates,
}: MonteCarloPanelProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [inflowVol, setInflowVol] = useState(15);
  const [outflowVol, setOutflowVol] = useState(10);
  const [maxDelay, setMaxDelay] = useState(2);

  const result = useMemo(
    () =>
      runMonteCarloSimulation(project, {
        iterations: 1000,
        inflowVolatilityPct: inflowVol,
        outflowVolatilityPct: outflowVol,
        maxDelayMonths: maxDelay,
        seed: 20260701,
      }),
    [project, inflowVol, outflowVol, maxDelay]
  );

  const conv = (val: number) =>
    convertAmount(val, project.currency, displayCurrency, exchangeRates);

  const histogramData = useMemo(
    () =>
      result.histogram.map((bin) => ({
        label: formatAxisCurrency(conv(bin.midpoint), displayCurrency),
        rangeLabel: `${formatCurrency(conv(bin.binStart), displayCurrency, {
          compact: true,
        })} a ${formatCurrency(conv(bin.binEnd), displayCurrency, {
          compact: true,
        })}`,
        count: bin.count,
        pct: Number(((bin.count / result.iterations) * 100).toFixed(1)),
        isPositive: bin.isPositive,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [result, project.currency, displayCurrency, exchangeRates]
  );

  const resetParams = () => {
    setInflowVol(15);
    setOutflowVol(10);
    setMaxDelay(2);
  };

  return (
    <section className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-5 py-3.5">
        <div>
          <div className="flex items-center gap-2">
            <Dices className="h-4 w-4 text-[#2563EB]" />
            <h3 className="text-sm font-semibold text-zinc-950">
              <FinanceTerm
                termKey="monte-carlo"
                label="Simulación Monte Carlo"
              />{" "}
              (1.000 iteraciones determinísticas)
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-zinc-500">
            Evalúa la probabilidad real de crear valor frente a incertidumbre en
            ventas, sobrecostos y retrasos de cobro en períodos abiertos.
          </p>
        </div>

        <button
          type="button"
          onClick={resetParams}
          className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-600 hover:bg-[#FAFAFA] hover:text-zinc-900"
        >
          <RotateCcw className="h-3 w-3" />
          Restablecer
        </button>
      </div>

      {/* Controls Strip */}
      <div className="grid grid-cols-1 gap-4 border-b border-[#E5E7EB] bg-[#FAFAFA] px-5 py-4 sm:grid-cols-3">
        <label className="block space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-zinc-700">
              Volatilidad Ingresos (±1σ)
            </span>
            <span className="tabular-nums font-semibold text-zinc-950">
              ±{inflowVol}%
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="40"
            step="1"
            value={inflowVol}
            onChange={(e) => setInflowVol(Number(e.target.value))}
            className="w-full accent-[#2563EB]"
          />
        </label>

        <label className="block space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-zinc-700">
              Volatilidad Egresos (±1σ)
            </span>
            <span className="tabular-nums font-semibold text-zinc-950">
              ±{outflowVol}%
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="35"
            step="1"
            value={outflowVol}
            onChange={(e) => setOutflowVol(Number(e.target.value))}
            className="w-full accent-[#2563EB]"
          />
        </label>

        <label className="block space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-zinc-700">
              Riesgo Retraso en Cobros
            </span>
            <span className="tabular-nums font-semibold text-zinc-950">
              0 – {maxDelay} {maxDelay === 1 ? "mes" : "meses"}
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="6"
            step="1"
            value={maxDelay}
            onChange={(e) => setMaxDelay(Number(e.target.value))}
            className="w-full accent-[#2563EB]"
          />
        </label>
      </div>

      {/* Percentile & Probability KPIs */}
      <div className="grid grid-cols-2 gap-px bg-[#E5E7EB] sm:grid-cols-4 border-b border-[#E5E7EB]">
        <div className="bg-white p-4">
          <div className="text-[11px] font-medium text-zinc-500">
            Probabilidad VAN &gt; 0
          </div>
          <div
            className={`mt-1 text-xl font-semibold tabular-nums ${
              result.probPositiveNPV >= 75
                ? "text-[#10B981]"
                : result.probPositiveNPV >= 50
                  ? "text-zinc-950"
                  : "text-[#EF4444]"
            }`}
          >
            {result.probPositiveNPV.toFixed(1)}%
          </div>
          <div className="mt-0.5 text-[10px] text-zinc-400 tabular-nums">
            Supera WACC ({project.discountRateAnnual}%):{" "}
            {result.probBeatsWacc.toFixed(1)}%
          </div>
        </div>

        <div className="bg-white p-4">
          <div className="text-[11px] font-medium text-zinc-500">
            Percentil P10 (Pesimista)
          </div>
          <div
            className={`mt-1 text-base font-semibold tabular-nums ${
              result.npvP10 >= 0 ? "text-zinc-950" : "text-[#EF4444]"
            }`}
          >
            {formatCurrency(conv(result.npvP10), displayCurrency, {
              compact: true,
              signed: true,
            })}
          </div>
          <div className="mt-0.5 text-[10px] text-zinc-400 tabular-nums">
            TIR P10: {formatPercent(result.irrP10)}
          </div>
        </div>

        <div className="bg-white p-4">
          <div className="text-[11px] font-medium text-zinc-500">
            Percentil P50 (Mediana)
          </div>
          <div
            className={`mt-1 text-base font-semibold tabular-nums ${
              result.npvP50 >= 0 ? "text-[#10B981]" : "text-[#EF4444]"
            }`}
          >
            {formatCurrency(conv(result.npvP50), displayCurrency, {
              compact: true,
              signed: true,
            })}
          </div>
          <div className="mt-0.5 text-[10px] text-zinc-400 tabular-nums">
            TIR P50: {formatPercent(result.irrP50)}
          </div>
        </div>

        <div className="bg-white p-4">
          <div className="text-[11px] font-medium text-zinc-500">
            Percentil P90 (Optimista)
          </div>
          <div className="mt-1 text-base font-semibold tabular-nums text-[#10B981]">
            {formatCurrency(conv(result.npvP90), displayCurrency, {
              compact: true,
              signed: true,
            })}
          </div>
          <div className="mt-0.5 text-[10px] text-zinc-400 tabular-nums">
            TIR P90: {formatPercent(result.irrP90)}
          </div>
        </div>
      </div>

      {/* Distribution Histogram */}
      <div className="p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-zinc-700">
            Distribución de Frecuencia del VAN ({displayCurrency})
          </span>
          <div className="flex items-center gap-3 text-[11px] text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#10B981]" />
              VAN ≥ 0 (Crea valor)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#EF4444]" />
              VAN &lt; 0 (Riesgo)
            </span>
          </div>
        </div>

        <div className="h-[240px] w-full min-w-0">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={histogramData}
                margin={{ top: 6, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#F1F5F9"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  minTickGap={28}
                  tick={{ fontSize: 10, fill: "#71717A" }}
                  axisLine={{ stroke: "#E5E7EB" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#71717A" }}
                  axisLine={false}
                  tickLine={false}
                  width={46}
                />
                <Tooltip
                  formatter={(value, _name, props) => {
                    const pct = (props?.payload as { pct?: number })?.pct ?? 0;
                    return [`${value} escenarios (${pct}%)`, "Frecuencia"];
                  }}
                  labelFormatter={(_label, payload) => {
                    const row = payload?.[0]?.payload as
                      | { rangeLabel?: string }
                      | undefined;
                    return row?.rangeLabel ? `Rango VAN: ${row.rangeLabel}` : "";
                  }}
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    border: "1px solid #E5E7EB",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" radius={[3, 3, 0, 0]} maxBarSize={32}>
                  {histogramData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={entry.isPositive ? "#10B981" : "#EF4444"}
                      fillOpacity={0.85}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full w-full animate-pulse rounded bg-[#FAFAFA]" />
          )}
        </div>
      </div>
    </section>
  );
}
