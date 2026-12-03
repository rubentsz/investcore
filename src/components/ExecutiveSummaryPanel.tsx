"use client";

import React, { useMemo, useSyncExternalStore } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  TrendingUp,
} from "lucide-react";
import type {
  CurrencyCode,
  ExchangeRates,
  InvestmentProject,
  ProjectEvaluation,
} from "@/types/investcore";
import {
  calculateAlternativeBenchmark,
  calculateFourLevelBreakEven,
  calculateImpactLevers,
} from "@/lib/finance-engine";
import {
  convertAmount,
  formatAxisCurrency,
  formatCurrency,
  formatMonths,
  formatPercent,
} from "@/lib/currency";
import { FinanceTerm } from "./FinanceTerm";

interface ExecutiveSummaryPanelProps {
  project: InvestmentProject;
  evaluation: ProjectEvaluation;
  displayCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
}

const emptySubscribe = () => () => {};

export function ExecutiveSummaryPanel({
  project,
  evaluation,
  displayCurrency,
  exchangeRates,
}: ExecutiveSummaryPanelProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const benchmark = useMemo(
    () => calculateAlternativeBenchmark(project, evaluation),
    [project, evaluation]
  );

  const levers = useMemo(
    () => calculateImpactLevers(project, evaluation),
    [project, evaluation]
  );

  const be = useMemo(
    () => calculateFourLevelBreakEven(project, evaluation),
    [project, evaluation]
  );

  const conv = (amount: number) =>
    convertAmount(amount, project.currency, displayCurrency, exchangeRates);

  // Automatic Quantitative Verdict
  const dscrHealthy = evaluation.dscrMin === null || evaluation.dscrMin >= 1.25;
  const irrBeatsWacc =
    evaluation.forecastIRRAnnual !== null &&
    evaluation.forecastIRRAnnual * 100 >= project.discountRateAnnual;

  const verdict: {
    status: "viable" | "caution" | "reject";
    title: string;
    detail: string;
  } =
    evaluation.forecastNPV > 0 &&
    irrBeatsWacc &&
    dscrHealthy &&
    benchmark.outperformsBenchmark
      ? {
          status: "viable",
          title: "Proyecto Viable — Crea Valor sobre WACC y Benchmark",
          detail: `El proyecto genera un VAN positivo de ${formatCurrency(
            conv(evaluation.forecastNPV),
            displayCurrency,
            { compact: true, signed: true }
          )}, supera el costo de capital (${project.discountRateAnnual.toFixed(
            1
          )}%) y acumula ${formatCurrency(
            conv(benchmark.netAdvantage),
            displayCurrency,
            { compact: true, signed: true }
          )} más que invertir en una alternativa pasiva al ${benchmark.benchmarkRateAnnual.toFixed(
            1
          )}%.`,
        }
      : evaluation.forecastNPV >= 0 || evaluation.forecastTotalNet > 0
        ? {
            status: "caution",
            title: "Viabilidad Sensible — Revisar Margen, Deuda o Costo de Capital",
            detail: !dscrHealthy
              ? `El DSCR mínimo (${evaluation.dscrMin?.toFixed(
                  2
                )}x) está debajo del estándar bancario de 1.25x. Conviene reducir deuda, extender plazo o sumar meses de gracia.`
              : !benchmark.outperformsBenchmark
                ? `Aunque el proyecto es rentable en términos nominales, la alternativa pasiva al ${benchmark.benchmarkRateAnnual.toFixed(
                    1
                  )}% termina con mayor patrimonio acumulado.`
                : `La rentabilidad está cerca del umbral de WACC (${project.discountRateAnnual.toFixed(
                    1
                  )}%). Revisa las palancas de mayor impacto abajo antes de comprometer capital.`,
          }
        : {
            status: "reject",
            title: "No Recomendable con los Supuestos Actuales",
            detail: `Con el plan vigente el VAN es negativo (${formatCurrency(
              conv(evaluation.forecastNPV),
              displayCurrency,
              { compact: true }
            )}) y no recupera el costo de capital exigido. Ajusta precio, margen o estructura de costos.`,
          };

  const chartData = benchmark.series
    .filter(
      (_, idx) =>
        idx === 0 ||
        idx === benchmark.series.length - 1 ||
        idx % Math.max(1, Math.floor(benchmark.series.length / 24)) === 0
    )
    .map((pt) => ({
      periodo: `M${pt.periodIndex}`,
      proyecto: conv(pt.projectCumulativeWealth),
      benchmark: conv(pt.benchmarkCumulativeWealth),
    }));

  const maxAbsLever = Math.max(
    1,
    ...levers.map((l) => Math.abs(l.npvDelta))
  );

  return (
    <div className="space-y-5">
      {/* Automatic Verdict Banner */}
      <section
        className={`rounded-lg border p-4 flex items-start gap-3 ${
          verdict.status === "viable"
            ? "border-emerald-200 bg-emerald-50/40"
            : verdict.status === "caution"
              ? "border-amber-200 bg-amber-50/40"
              : "border-red-200 bg-red-50/40"
        }`}
      >
        {verdict.status === "viable" ? (
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#10B981]" />
        ) : verdict.status === "caution" ? (
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        ) : (
          <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#EF4444]" />
        )}
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-zinc-950">
            {verdict.title}
          </h3>
          <p className="text-xs leading-relaxed text-zinc-700">
            {verdict.detail}
          </p>
        </div>
      </section>

      {/* 4 Plain-Language Executive Q&A Cards */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
          <div className="text-[11px] font-medium text-zinc-500">
            1. ¿Cuánto se invierte y cuándo vuelve?
          </div>
          <div className="mt-1.5 text-sm font-semibold tabular-nums text-zinc-950">
            {formatCurrency(conv(evaluation.capexPlanned), displayCurrency, {
              compact: true,
            })}
            {evaluation.capexActual > 0 && (
              <span className="ml-1.5 text-[11px] font-normal text-zinc-500">
                ({evaluation.capexExecutionPct.toFixed(0)}% ejec.)
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
            Payback simple: {formatMonths(evaluation.forecastSimplePayback)} ·
            Desc.: {formatMonths(evaluation.forecastDiscountedPayback)}
          </p>
        </div>

        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
          <div className="text-[11px] font-medium text-zinc-500">
            2. ¿Rinde más que mi WACC?
          </div>
          <div
            className={`mt-1.5 text-sm font-semibold tabular-nums ${
              irrBeatsWacc ? "text-[#10B981]" : "text-[#EF4444]"
            }`}
          >
            TIR {formatPercent(evaluation.forecastIRRAnnual)}{" "}
            <span className="text-xs font-normal text-zinc-500">
              vs {project.discountRateAnnual.toFixed(1)}%
            </span>
          </div>
          <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
            <FinanceTerm termKey="tirm" label="TIRM" showIcon={false} />:{" "}
            {formatPercent(evaluation.forecastMIRRAnnual)}
          </p>
        </div>

        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
          <div className="text-[11px] font-medium text-zinc-500">
            3. ¿Qué colchón de riesgo tengo?
          </div>
          <div className="mt-1.5 text-sm font-semibold tabular-nums text-zinc-950">
            {be.safetyCajaPct !== null
              ? `${be.safetyCajaPct >= 0 ? "+" : ""}${be.safetyCajaPct.toFixed(1)}% margen`
              : evaluation.dscrMin !== null
                ? `DSCR ${evaluation.dscrMin.toFixed(2)}x`
                : project.debtAmount && project.debtAmount > 0
                  ? evaluation.ltv !== null
                    ? `LTV ${formatPercent(evaluation.ltv)}`
                    : "Con financiamiento"
                  : "Sin apalancamiento"}
          </div>
          <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
            {evaluation.dscrMin !== null
              ? `DSCR mín: ${evaluation.dscrMin.toFixed(2)}x (meta >= 1.25x)`
              : project.debtAmount && project.debtAmount > 0
                ? `Deuda: ${formatCurrency(conv(project.debtAmount), displayCurrency, { compact: true })} (${project.loanRateAnnual ?? 0}% anual)`
                : "100% financiado con capital propio"}
          </p>
        </div>

        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
          <div className="text-[11px] font-medium text-zinc-500">
            4. ¿Gana vs. alternativa pasiva?
          </div>
          <div
            className={`mt-1.5 text-sm font-semibold tabular-nums ${
              benchmark.outperformsBenchmark
                ? "text-[#10B981]"
                : "text-[#EF4444]"
            }`}
          >
            {formatCurrency(conv(benchmark.netAdvantage), displayCurrency, {
              compact: true,
              signed: true,
            })}
          </div>
          <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
            Frente a benchmark del {benchmark.benchmarkRateAnnual.toFixed(1)}%
            anual
          </p>
        </div>
      </section>

      {/* Bottom Split: Impact Levers (Left) + Benchmark Chart (Right) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Live Ranked Impact Levers */}
        <section className="lg:col-span-5 rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-3.5">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2.5">
            <div>
              <h3 className="text-xs font-semibold text-zinc-950 flex items-center gap-1.5">
                <TrendingUp className="h-3.5 w-3.5 text-[#2563EB]" />
                Palancas de Mayor Impacto en VAN
              </h3>
              <p className="text-[11px] text-zinc-500">
                Sensibilidad marginal ordenada de mayor a menor efecto real.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {levers.map((lever, idx) => {
              const barWidth = Math.max(
                8,
                (Math.abs(lever.npvDelta) / maxAbsLever) * 100
              );
              const positive = lever.npvDelta >= 0;
              const irrDeltaPctPts =
                lever.irrDeltaPts !== null ? lever.irrDeltaPts * 100 : null;
              return (
                <div key={lever.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-zinc-800 truncate">
                      <span className="mr-1.5 text-[10px] font-mono text-zinc-400">
                        #{idx + 1}
                      </span>
                      {lever.label}
                    </span>
                    <span
                      className={`tabular-nums font-semibold whitespace-nowrap ${
                        positive ? "text-[#10B981]" : "text-[#EF4444]"
                      }`}
                    >
                      {formatCurrency(conv(lever.npvDelta), displayCurrency, {
                        compact: true,
                        signed: true,
                      })}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-zinc-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        positive ? "bg-[#10B981]" : "bg-[#EF4444]"
                      }`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-zinc-400">
                    <span>{lever.changeDescription}</span>
                    {irrDeltaPctPts !== null && (
                      <span className="tabular-nums">
                        TIR {irrDeltaPctPts >= 0 ? "+" : ""}
                        {irrDeltaPctPts.toFixed(1)} pp
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Project vs. Alternative Benchmark Chart */}
        <section className="lg:col-span-7 rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2.5">
            <div>
              <h3 className="text-xs font-semibold text-zinc-950">
                Patrimonio Acumulado: Proyecto vs. Inversión Pasiva (
                {benchmark.benchmarkRateAnnual.toFixed(1)}% anual)
              </h3>
              <p className="text-[11px] text-zinc-500">
                Simula invertir el mismo capital aportado en un instrumento
                pasivo compuesto ({displayCurrency}).
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                benchmark.outperformsBenchmark
                  ? "bg-emerald-50 text-[#10B981]"
                  : "bg-red-50 text-[#EF4444]"
              }`}
            >
              {benchmark.outperformsBenchmark ? "Supera" : "Debajo"} por{" "}
              {formatCurrency(
                conv(Math.abs(benchmark.netAdvantage)),
                displayCurrency,
                { compact: true }
              )}
            </span>
          </div>

          <div className="h-[235px] w-full min-w-0">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chartData}
                  margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#F1F5F9"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="periodo"
                    minTickGap={24}
                    tick={{ fontSize: 10, fill: "#71717A" }}
                    axisLine={{ stroke: "#E5E7EB" }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v: number) =>
                      formatAxisCurrency(v, displayCurrency)
                    }
                    tick={{ fontSize: 10, fill: "#71717A" }}
                    axisLine={false}
                    tickLine={false}
                    width={72}
                  />
                  <Tooltip
                    formatter={(v) =>
                      typeof v === "number"
                        ? formatCurrency(v, displayCurrency)
                        : "—"
                    }
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      border: "1px solid #E5E7EB",
                      borderRadius: "8px",
                      fontSize: "11px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Area
                    type="monotone"
                    dataKey="proyecto"
                    name="Proyecto (Flujo Acumulado)"
                    stroke="#2563EB"
                    fill="#2563EB"
                    fillOpacity={0.14}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="benchmark"
                    name={`Alternativa Pasiva (${benchmark.benchmarkRateAnnual.toFixed(1)}%)`}
                    stroke="#71717A"
                    fill="#71717A"
                    fillOpacity={0.08}
                    strokeWidth={1.75}
                    strokeDasharray="4 3"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full animate-pulse rounded bg-[#FAFAFA]" />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
