"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowUpRight, Check, Plus, Trophy } from "lucide-react";
import { useInvestCore } from "@/context/InvestCoreContext";
import { evaluateProject } from "@/lib/finance-engine";
import {
  COUNTRIES,
  convertAmount,
  formatAxisCurrency,
  formatCurrency,
  formatMonths,
  formatPercent,
} from "@/lib/currency";
import { TEMPLATE_CATALOG } from "@/lib/templates";
import { FinanceTerm } from "@/components/FinanceTerm";

const emptySubscribe = () => () => {};

export default function ComparatorPage() {
  const {
    projects,
    displayCurrency: displayMode,
    exchangeRates,
  } = useInvestCore();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  // Ensure default selection includes all existing projects cleanly
  const effectiveSelectedIds = useMemo(() => {
    if (selectedIds.length === 0) {
      return projects.map((p) => p.id);
    }
    const valid = selectedIds.filter((id) =>
      projects.some((p) => p.id === id)
    );
    return valid.length > 0 ? valid : projects.map((p) => p.id);
  }, [selectedIds, projects]);

  const commonCurrency = displayMode === "ORIGINAL" ? "USD" : displayMode;

  const compared = useMemo(() => {
    return projects
      .filter((p) => effectiveSelectedIds.includes(p.id))
      .map((project) => {
        const evaluation = evaluateProject(project);
        const conv = (val: number) =>
          convertAmount(val, project.currency, commonCurrency, exchangeRates);
        return {
          project,
          evaluation,
          capexPlannedNorm: conv(evaluation.capexPlanned),
          capexActualNorm: conv(evaluation.capexActual),
          forecastNPVNorm: conv(evaluation.forecastNPV),
          baselineNPVNorm: conv(evaluation.baselineNPV),
          toDateVarianceNorm: conv(evaluation.toDateVariance),
        };
      });
  }, [projects, effectiveSelectedIds, commonCurrency, exchangeRates]);

  const bestIrrId = useMemo(() => {
    let bestId: string | null = null;
    let bestVal = -Infinity;
    for (const item of compared) {
      if (
        item.evaluation.forecastIRRAnnual !== null &&
        item.evaluation.forecastIRRAnnual > bestVal
      ) {
        bestVal = item.evaluation.forecastIRRAnnual;
        bestId = item.project.id;
      }
    }
    return bestId;
  }, [compared]);

  const bestNpvId = useMemo(() => {
    let bestId: string | null = null;
    let bestVal = -Infinity;
    for (const item of compared) {
      if (item.forecastNPVNorm > bestVal) {
        bestVal = item.forecastNPVNorm;
        bestId = item.project.id;
      }
    }
    return bestId;
  }, [compared]);

  const bestPaybackId = useMemo(() => {
    let bestId: string | null = null;
    let bestVal = Infinity;
    for (const item of compared) {
      const pb = item.evaluation.forecastSimplePayback;
      if (pb !== null && pb < bestVal) {
        bestVal = pb;
        bestId = item.project.id;
      }
    }
    return bestId;
  }, [compared]);

  const chartData = useMemo(() => {
    return compared.map((item) => ({
      name:
        item.project.name.length > 22
          ? `${item.project.name.slice(0, 22)}…`
          : item.project.name,
      tirBaseline:
        item.evaluation.baselineIRRAnnual !== null
          ? Number((item.evaluation.baselineIRRAnnual * 100).toFixed(2))
          : 0,
      tirActualizada:
        item.evaluation.forecastIRRAnnual !== null
          ? Number((item.evaluation.forecastIRRAnnual * 100).toFixed(2))
          : 0,
      vanActualizado: Number(item.forecastNPVNorm.toFixed(2)),
      capexPlan: Number(item.capexPlannedNorm.toFixed(2)),
    }));
  }, [compared]);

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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[#E5E7EB] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-950 sm:text-2xl">
            Comparador Multi-Proyecto
          </h1>
          <p className="mt-1 text-xs text-zinc-500 sm:text-sm">
            Contrasta rentabilidad ajustada por riesgo, recuperación de capital
            y desviación real normalizados en{" "}
            <strong className="font-semibold text-zinc-800">
              {commonCurrency}
            </strong>
            .
          </p>
        </div>

        <Link
          href="/nuevo-proyecto"
          className="inline-flex items-center gap-1.5 self-start rounded-md bg-[#2563EB] px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          Nuevo Proyecto
        </Link>
      </div>

      {/* Project Selector Chips */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-zinc-500 mr-1">
          Proyectos incluidos:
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
                  ? "border-[#2563EB] bg-blue-50/50 text-[#2563EB]"
                  : "border-[#E5E7EB] bg-white text-zinc-500 hover:text-zinc-900"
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

      {/* Comparative Recharts */}
      {compared.length > 0 && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {/* TIR Comparison */}
          <div className="rounded-lg border border-[#E5E7EB] bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold text-zinc-900">
                Comparativa de{" "}
                <FinanceTerm termKey="tir" label="TIR Anual (%)" /> — Baseline
                vs. Actualizada
              </h2>
            </div>
            <div className="h-[250px] w-full min-w-0">
              {mounted ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#F1F5F9"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: "#52525B" }}
                      axisLine={{ stroke: "#E5E7EB" }}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v: number) => `${v}%`}
                      tick={{ fontSize: 11, fill: "#71717A" }}
                      axisLine={false}
                      tickLine={false}
                      width={46}
                    />
                    <Tooltip
                      formatter={(val) =>
                        typeof val === "number" ? `${val.toFixed(2)}%` : "—"
                      }
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        border: "1px solid #E5E7EB",
                        borderRadius: "8px",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar
                      dataKey="tirBaseline"
                      name="TIR Original (%)"
                      fill="#CBD5E1"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={36}
                    />
                    <Bar
                      dataKey="tirActualizada"
                      name="TIR Actualizada (%)"
                      fill="#2563EB"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={36}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full w-full animate-pulse rounded bg-[#FAFAFA]" />
              )}
            </div>
          </div>

          {/* VAN Comparison in Common Currency */}
          <div className="rounded-lg border border-[#E5E7EB] bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold text-zinc-900">
                <FinanceTerm termKey="van" label="VAN Actualizado" /> vs.{" "}
                <FinanceTerm termKey="capex" label="CAPEX" /> ({commonCurrency})
              </h2>
            </div>
            <div className="h-[250px] w-full min-w-0">
              {mounted ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#F1F5F9"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: "#52525B" }}
                      axisLine={{ stroke: "#E5E7EB" }}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v: number) =>
                        formatAxisCurrency(v, commonCurrency)
                      }
                      tick={{ fontSize: 11, fill: "#71717A" }}
                      axisLine={false}
                      tickLine={false}
                      width={60}
                    />
                    <Tooltip
                      formatter={(val) =>
                        typeof val === "number"
                          ? formatCurrency(val, commonCurrency)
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
                    <Bar
                      dataKey="capexPlan"
                      name={`CAPEX Plan (${commonCurrency})`}
                      fill="#CBD5E1"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={36}
                    />
                    <Bar
                      dataKey="vanActualizado"
                      name={`VAN Actualizado (${commonCurrency})`}
                      fill="#10B981"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={36}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full w-full animate-pulse rounded bg-[#FAFAFA]" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Side-by-side Comparison Matrix */}
      <section className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
        <div className="border-b border-[#E5E7EB] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-zinc-950">
            Matriz Comparativa Cuantitativa ({commonCurrency})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                <th className="px-4 py-3">Proyecto</th>
                <th className="px-3 py-3 text-right">
                  <FinanceTerm termKey="capex" label="CAPEX Plan" />
                </th>
                <th className="px-3 py-3 text-right">
                  <FinanceTerm termKey="tir" label="TIR Actual." />
                </th>
                <th className="px-3 py-3 text-right">
                  <FinanceTerm termKey="van" label="VAN Actual." />
                </th>
                <th className="px-3 py-3 text-right">
                  <FinanceTerm termKey="payback-simple" label="Payback" />
                </th>
                <th className="px-3 py-3 text-right">
                  <FinanceTerm termKey="roi" label="ROI Anual." />
                </th>
                <th className="px-3 py-3 text-right">
                  <FinanceTerm termKey="cap-rate" label="Cap Rate" />
                </th>
                <th className="px-3 py-3 text-right">Desv. Real</th>
                <th className="px-4 py-3 text-right">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {compared.map((item) => {
                const { project, evaluation } = item;
                const tpl = TEMPLATE_CATALOG.find(
                  (t) => t.type === project.templateType
                );
                const countryCfg = COUNTRIES[project.country];
                const isBestIrr =
                  compared.length > 1 && project.id === bestIrrId;
                const isBestNpv =
                  compared.length > 1 && project.id === bestNpvId;
                const isBestPb =
                  compared.length > 1 && project.id === bestPaybackId;

                return (
                  <tr
                    key={project.id}
                    className="hover:bg-[#FAFAFA] transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-zinc-950">
                        {project.name}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        {tpl?.shortTitle} · {countryCfg.name} (
                        {project.currency})
                      </div>
                    </td>

                    <td className="px-3 py-3 text-right tabular-nums text-zinc-800 whitespace-nowrap">
                      <div>
                        {formatCurrency(item.capexPlannedNorm, commonCurrency)}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        {evaluation.capexExecutionPct.toFixed(0)}% ejec.
                      </div>
                    </td>

                    <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                      <div className="inline-flex items-center gap-1 font-semibold text-zinc-950">
                        {isBestIrr && (
                          <Trophy className="h-3 w-3 text-[#10B981]" />
                        )}
                        {formatPercent(evaluation.forecastIRRAnnual)}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        Plan: {formatPercent(evaluation.baselineIRRAnnual)}
                      </div>
                    </td>

                    <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                      <div
                        className={`inline-flex items-center gap-1 font-semibold ${
                          item.forecastNPVNorm >= 0
                            ? "text-[#10B981]"
                            : "text-[#EF4444]"
                        }`}
                      >
                        {isBestNpv && (
                          <Trophy className="h-3 w-3 text-[#10B981]" />
                        )}
                        {formatCurrency(item.forecastNPVNorm, commonCurrency, {
                          signed: true,
                        })}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        WACC {project.discountRateAnnual}%
                      </div>
                    </td>

                    <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                      <div className="inline-flex items-center gap-1 font-medium text-zinc-900">
                        {isBestPb && (
                          <Trophy className="h-3 w-3 text-[#10B981]" />
                        )}
                        {formatMonths(evaluation.forecastSimplePayback)}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        Desc.:{" "}
                        {formatMonths(evaluation.forecastDiscountedPayback)}
                      </div>
                    </td>

                    <td className="px-3 py-3 text-right tabular-nums text-zinc-800 whitespace-nowrap">
                      <div className="font-medium">
                        {formatPercent(evaluation.forecastAnnualizedROI)}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        Total: {formatPercent(evaluation.forecastTotalROI)}
                      </div>
                    </td>

                    <td className="px-3 py-3 text-right tabular-nums text-zinc-700 whitespace-nowrap">
                      {evaluation.capRate !== null
                        ? formatPercent(evaluation.capRate)
                        : "—"}
                    </td>

                    <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          Math.abs(item.toDateVarianceNorm) < 0.01
                            ? "text-zinc-400"
                            : item.toDateVarianceNorm > 0
                              ? "text-[#10B981]"
                              : "text-[#EF4444]"
                        }`}
                      >
                        {formatCurrency(
                          item.toDateVarianceNorm,
                          commonCurrency,
                          { signed: true }
                        )}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <Link
                        href={`/proyectos/${project.id}`}
                        className="inline-flex items-center gap-1 rounded border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
                      >
                        Abrir
                        <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </td>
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
