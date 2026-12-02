"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  Calendar,
  Globe2,
  SlidersHorizontal,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useInvestCore } from "@/context/InvestCoreContext";
import { evaluateProject } from "@/lib/finance-engine";
import {
  COUNTRIES,
  convertAmount,
  formatCurrency,
  formatMonths,
  formatPercent,
  resolveDisplayCurrency,
} from "@/lib/currency";
import { TEMPLATE_CATALOG } from "@/lib/templates";
import { FinanceTerm } from "@/components/FinanceTerm";
import { ProjectCharts } from "@/components/ProjectCharts";
import { ExecutionTable } from "@/components/ExecutionTable";

function ProjectDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const {
    getProjectById,
    displayCurrency: displayMode,
    exchangeRates,
    updateProject,
    updatePeriod,
    togglePeriodStatus,
    addPeriodToProject,
    deleteProject,
  } = useInvestCore();

  const [showAssumptions, setShowAssumptions] = useState(false);

  const project = getProjectById(params.id);

  const evaluation = useMemo(
    () => (project ? evaluateProject(project) : null),
    [project]
  );

  if (!project || !evaluation) {
    return (
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-10 text-center">
        <h1 className="text-base font-semibold text-zinc-900">
          Proyecto no encontrado
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Es posible que el proyecto haya sido eliminado o el enlace no exista.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex items-center gap-1.5 rounded-md bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Volver al Dashboard
        </Link>
      </div>
    );
  }

  const activeCurrency = resolveDisplayCurrency(project.currency, displayMode);
  const countryCfg = COUNTRIES[project.country];
  const templateMeta = TEMPLATE_CATALOG.find(
    (t) => t.type === project.templateType
  );

  const conv = (amount: number) =>
    convertAmount(amount, project.currency, activeCurrency, exchangeRates);

  const toDateFavorable = evaluation.toDateVariance >= 0;
  const irrDeltaBps =
    evaluation.irrVariancePts !== null
      ? evaluation.irrVariancePts * 100
      : null;
  const irrFavorable = irrDeltaBps !== null ? irrDeltaBps >= 0 : true;
  const npvFavorable = evaluation.forecastNPV >= 0;
  const capexOverrun = evaluation.capexExecutionPct > 100.05;

  const handleDelete = () => {
    if (
      typeof window !== "undefined" &&
      window.confirm(
        `¿Eliminar el proyecto "${project.name}"? Esta acción no se puede deshacer.`
      )
    ) {
      deleteProject(project.id);
      router.push("/");
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Header */}
      <div className="flex flex-col gap-4 border-b border-[#E5E7EB] pb-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-900 transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Proyectos
            </Link>
            <span className="text-zinc-300">/</span>
            <span className="inline-flex items-center gap-1 rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-0.5 text-[11px] font-medium text-zinc-700">
              <Building2 className="h-3 w-3 text-zinc-400" />
              {templateMeta?.shortTitle ?? project.templateType}
            </span>
            <span className="inline-flex items-center gap-1 rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-0.5 text-[11px] font-medium text-zinc-600">
              <Globe2 className="h-3 w-3 text-zinc-400" />
              {countryCfg.name} · {project.currency}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
              <Calendar className="h-3 w-3" />
              Inicio {project.startDate}
            </span>
          </div>

          <h1 className="text-xl font-semibold tracking-tight text-zinc-950 sm:text-2xl">
            {project.name}
          </h1>
          {project.description && (
            <p className="max-w-3xl text-xs leading-relaxed text-zinc-500 sm:text-sm">
              {project.description}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowAssumptions((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
              showAssumptions
                ? "border-[#2563EB] bg-blue-50/40 text-[#2563EB]"
                : "border-[#E5E7EB] bg-white text-zinc-700 hover:bg-[#FAFAFA]"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Supuestos ({project.discountRateAnnual}% desc.)
          </button>

          <Link
            href="/comparador"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-[#FAFAFA] transition-colors"
          >
            Comparar
            <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400" />
          </Link>

          <button
            type="button"
            onClick={handleDelete}
            title="Eliminar proyecto"
            className="inline-flex items-center justify-center rounded-md border border-[#E5E7EB] bg-white p-1.5 text-zinc-400 hover:border-red-200 hover:bg-red-50 hover:text-[#EF4444] transition-colors"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Collapsible Live Sensitivity & Regional Tax Strip */}
      {showAssumptions && (
        <div className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600">
                <FinanceTerm
                  termKey="wacc"
                  label="Tasa de Descuento Anual (%)"
                />
              </span>
              <input
                type="number"
                step="0.25"
                min="0"
                max="100"
                value={project.discountRateAnnual}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val) && val >= 0) {
                    updateProject(project.id, (p) => ({
                      ...p,
                      discountRateAnnual: val,
                    }));
                  }
                }}
                className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs tabular-nums text-zinc-900 focus:border-[#2563EB] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600">
                Inflación Anual Estimada (%)
              </span>
              <input
                type="number"
                step="0.1"
                min="0"
                max="200"
                value={project.inflationRateAnnual ?? 0}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val) && val >= 0) {
                    updateProject(project.id, (p) => ({
                      ...p,
                      inflationRateAnnual: val,
                    }));
                  }
                }}
                className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs tabular-nums text-zinc-900 focus:border-[#2563EB] focus:outline-none"
              />
            </label>

            <div className="space-y-1">
              <span className="block text-[11px] font-medium text-zinc-600">
                Referencia Fiscal ({countryCfg.name})
              </span>
              <div className="rounded-md border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs text-zinc-700 tabular-nums">
                IVA {project.vatRateReference}% · Renta{" "}
                {project.taxRateReference}%
              </div>
              <p className="text-[10px] text-zinc-400">
                {countryCfg.incomeTaxNote}
              </p>
            </div>

            <div className="space-y-1">
              <span className="block text-[11px] font-medium text-zinc-600">
                Tasa Mensual Equivalente
              </span>
              <div className="rounded-md border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium tabular-nums text-zinc-900">
                {formatPercent(evaluation.monthlyDiscountRate, { decimals: 3 })}{" "}
                / mes
              </div>
              <p className="text-[10px] text-zinc-400">
                Conversión efectiva: (1 + rₐ)^(1/12) - 1
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 4 Primary Comparative KPI Cards */}
      <section
        aria-label="Indicadores clave comparativos"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {/* KPI 1: Capital Invertido (CAPEX) */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-500">
              <FinanceTerm
                termKey="capex"
                label="Capital Invertido (CAPEX)"
              />
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                capexOverrun
                  ? "bg-red-50 text-[#EF4444]"
                  : "bg-zinc-100 text-zinc-700"
              }`}
            >
              {evaluation.capexExecutionPct.toFixed(1)}% ejec.
            </span>
          </div>

          <div className="mt-3">
            <div className="text-xl font-semibold tracking-tight tabular-nums text-zinc-950">
              {formatCurrency(conv(evaluation.capexActual), activeCurrency)}
            </div>
            <div className="mt-1 flex items-center justify-between text-xs text-zinc-500">
              <span>Presupuestado</span>
              <span className="tabular-nums font-medium text-zinc-700">
                {formatCurrency(conv(evaluation.capexPlanned), activeCurrency)}
              </span>
            </div>
          </div>

          {/* Minimal execution progress bar */}
          <div className="mt-3.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
              <div
                className={`h-full rounded-full transition-all ${
                  capexOverrun ? "bg-[#EF4444]" : "bg-[#2563EB]"
                }`}
                style={{
                  width: `${Math.min(100, Math.max(2, evaluation.capexExecutionPct))}%`,
                }}
              />
            </div>
          </div>
        </div>

        {/* KPI 2: Flujo Neto Acumulado a la Fecha */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-500">
              <FinanceTerm
                termKey="fcf"
                label="Flujo Neto Acum. (a la fecha)"
              />
            </span>
            {evaluation.executedPeriodsCount > 0 && (
              <span
                className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                  toDateFavorable
                    ? "bg-emerald-50 text-[#10B981]"
                    : "bg-red-50 text-[#EF4444]"
                }`}
              >
                {toDateFavorable ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                )}
                {formatPercent(evaluation.toDateVariancePct, {
                  isAlreadyPercent: true,
                  signed: true,
                })}
              </span>
            )}
          </div>

          <div className="mt-3">
            <div className="text-xl font-semibold tracking-tight tabular-nums text-zinc-950">
              {evaluation.executedPeriodsCount > 0
                ? formatCurrency(
                    conv(evaluation.toDateActualNet),
                    activeCurrency,
                    { signed: true }
                  )
                : "Sin cierres"}
            </div>
            <div className="mt-1 flex items-center justify-between text-xs text-zinc-500">
              <span>Proyectado a la fecha</span>
              <span className="tabular-nums font-medium text-zinc-700">
                {formatCurrency(
                  conv(evaluation.toDatePlannedNet),
                  activeCurrency,
                  { signed: true }
                )}
              </span>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[#E5E7EB] pt-2.5 text-[11px]">
            <span className="text-zinc-500">Desviación neta</span>
            <span
              className={`font-semibold tabular-nums ${
                Math.abs(evaluation.toDateVariance) < 0.01
                  ? "text-zinc-500"
                  : toDateFavorable
                    ? "text-[#10B981]"
                    : "text-[#EF4444]"
              }`}
            >
              {formatCurrency(conv(evaluation.toDateVariance), activeCurrency, {
                signed: true,
              })}
            </span>
          </div>
        </div>

        {/* KPI 3: TIR (Original Baseline vs Updated Forecast) */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-500">
              <FinanceTerm termKey="tir" label="TIR Anual (Actualizada)" />
            </span>
            {irrDeltaBps !== null && (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                  Math.abs(irrDeltaBps) < 0.05
                    ? "bg-zinc-100 text-zinc-600"
                    : irrFavorable
                      ? "bg-emerald-50 text-[#10B981]"
                      : "bg-red-50 text-[#EF4444]"
                }`}
              >
                {irrDeltaBps > 0 ? "+" : ""}
                {irrDeltaBps.toFixed(2)} pp
              </span>
            )}
          </div>

          <div className="mt-3">
            <div
              className={`text-xl font-semibold tracking-tight tabular-nums ${
                evaluation.forecastIRRAnnual !== null &&
                evaluation.forecastIRRAnnual * 100 >= project.discountRateAnnual
                  ? "text-[#10B981]"
                  : evaluation.forecastIRRAnnual !== null &&
                      evaluation.forecastIRRAnnual < 0
                    ? "text-[#EF4444]"
                    : "text-zinc-950"
              }`}
            >
              {formatPercent(evaluation.forecastIRRAnnual)}
            </div>
            <div className="mt-1 flex items-center justify-between text-xs text-zinc-500">
              <span>TIR Original (Baseline)</span>
              <span className="tabular-nums font-medium text-zinc-700">
                {formatPercent(evaluation.baselineIRRAnnual)}
              </span>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[#E5E7EB] pt-2.5 text-[11px]">
            <span className="text-zinc-500">
              Spread vs.{" "}
              <FinanceTerm termKey="wacc" label="WACC" showIcon={false} /> (
              {project.discountRateAnnual}%)
            </span>
            <span
              className={`font-semibold tabular-nums ${
                evaluation.forecastIRRAnnual !== null &&
                evaluation.forecastIRRAnnual * 100 -
                  project.discountRateAnnual >=
                  0
                  ? "text-[#10B981]"
                  : "text-[#EF4444]"
              }`}
            >
              {evaluation.forecastIRRAnnual !== null
                ? `${
                    evaluation.forecastIRRAnnual * 100 -
                      project.discountRateAnnual >=
                    0
                      ? "+"
                      : ""
                  }${(
                    evaluation.forecastIRRAnnual * 100 -
                    project.discountRateAnnual
                  ).toFixed(1)} pp`
                : "N/D"}
            </span>
          </div>
        </div>

        {/* KPI 4: VAN (NPV) & Payback */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-500">
              <FinanceTerm termKey="van" label="VAN (NPV) Actualizado" />
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                npvFavorable
                  ? "bg-emerald-50 text-[#10B981]"
                  : "bg-red-50 text-[#EF4444]"
              }`}
            >
              {npvFavorable ? "Crea valor" : "VAN < 0"}
            </span>
          </div>

          <div className="mt-3">
            <div
              className={`text-xl font-semibold tracking-tight tabular-nums ${
                npvFavorable ? "text-zinc-950" : "text-[#EF4444]"
              }`}
            >
              {formatCurrency(conv(evaluation.forecastNPV), activeCurrency, {
                signed: true,
              })}
            </div>
            <div className="mt-1 flex items-center justify-between text-xs text-zinc-500">
              <span>VAN Original</span>
              <span className="tabular-nums font-medium text-zinc-700">
                {formatCurrency(conv(evaluation.baselineNPV), activeCurrency, {
                  signed: true,
                })}
              </span>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[#E5E7EB] pt-2.5 text-[11px]">
            <span className="text-zinc-500">
              <FinanceTerm
                termKey="payback-simple"
                label="Payback"
                showIcon={false}
              />{" "}
              /{" "}
              <FinanceTerm
                termKey="payback-descontado"
                label="Desc."
                showIcon={false}
              />
            </span>
            <span className="font-semibold tabular-nums text-zinc-800">
              {formatMonths(evaluation.forecastSimplePayback)} ·{" "}
              <span className="text-zinc-500 font-normal">
                {formatMonths(evaluation.forecastDiscountedPayback)}
              </span>
            </span>
          </div>
        </div>
      </section>

      {/* Secondary Quantitative Metrics Strip (ROI, Cap Rate, Cash-on-Cash, NOI, Break-even, Nominal vs Real) */}
      <section className="grid grid-cols-2 gap-3 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-4 sm:grid-cols-3 lg:grid-cols-6">
        <div className="space-y-0.5">
          <div className="text-[11px] font-medium text-zinc-500">
            <FinanceTerm termKey="roi" label="ROI Total" />
          </div>
          <div className="text-sm font-semibold tabular-nums text-zinc-900">
            {formatPercent(evaluation.forecastTotalROI)}
          </div>
          <div className="text-[10px] tabular-nums text-zinc-400">
            Anualizado: {formatPercent(evaluation.forecastAnnualizedROI)}
          </div>
        </div>

        {evaluation.capRate !== null && (
          <div className="space-y-0.5">
            <div className="text-[11px] font-medium text-zinc-500">
              <FinanceTerm termKey="cap-rate" label="Cap Rate" />
            </div>
            <div className="text-sm font-semibold tabular-nums text-zinc-900">
              {formatPercent(evaluation.capRate)}
            </div>
            <div className="text-[10px] tabular-nums text-zinc-400">
              Sobre valor total
            </div>
          </div>
        )}

        {evaluation.noiAnnual !== null && (
          <div className="space-y-0.5">
            <div className="text-[11px] font-medium text-zinc-500">
              <FinanceTerm termKey="noi" label="NOI Anual" />
            </div>
            <div className="text-sm font-semibold tabular-nums text-zinc-900">
              {formatCurrency(conv(evaluation.noiAnnual), activeCurrency)}
            </div>
            <div className="text-[10px] tabular-nums text-zinc-400">
              Ingreso operativo neto
            </div>
          </div>
        )}

        {evaluation.cashOnCash !== null && (
          <div className="space-y-0.5">
            <div className="text-[11px] font-medium text-zinc-500">
              <FinanceTerm termKey="cash-on-cash" label="Cash-on-Cash" />
            </div>
            <div className="text-sm font-semibold tabular-nums text-zinc-900">
              {formatPercent(evaluation.cashOnCash)}
            </div>
            <div className="text-[10px] tabular-nums text-zinc-400">
              Sobre equity propio
            </div>
          </div>
        )}

        {evaluation.breakEvenMonthlyRevenue !== null && (
          <div className="space-y-0.5">
            <div className="text-[11px] font-medium text-zinc-500">
              <FinanceTerm
                termKey="punto-equilibrio"
                label="Punto Equilibrio"
              />
            </div>
            <div className="text-sm font-semibold tabular-nums text-zinc-900">
              {formatCurrency(
                conv(evaluation.breakEvenMonthlyRevenue),
                activeCurrency
              )}
            </div>
            <div className="text-[10px] text-zinc-400">Ingreso mensual mín.</div>
          </div>
        )}

        {evaluation.ltv !== null && (
          <div className="space-y-0.5">
            <div className="text-[11px] font-medium text-zinc-500">
              <FinanceTerm termKey="ltv" label="LTV" />
            </div>
            <div className="text-sm font-semibold tabular-nums text-zinc-900">
              {formatPercent(evaluation.ltv)}
            </div>
            <div className="text-[10px] text-zinc-400">Deuda / Activo</div>
          </div>
        )}

        {evaluation.realAnnualReturn !== null && (
          <div className="space-y-0.5">
            <div className="text-[11px] font-medium text-zinc-500">
              Rend. Real (vs. Infl.)
            </div>
            <div
              className={`text-sm font-semibold tabular-nums ${
                evaluation.realAnnualReturn >= 0
                  ? "text-[#10B981]"
                  : "text-[#EF4444]"
              }`}
            >
              {formatPercent(evaluation.realAnnualReturn)}
            </div>
            <div className="text-[10px] tabular-nums text-zinc-400">
              Inflación ref.: {project.inflationRateAnnual}%
            </div>
          </div>
        )}

        <div className="space-y-0.5">
          <div className="text-[11px] font-medium text-zinc-500">
            Flujo Neto Proyectado
          </div>
          <div
            className={`text-sm font-semibold tabular-nums ${
              evaluation.forecastTotalNet >= 0
                ? "text-[#10B981]"
                : "text-[#EF4444]"
            }`}
          >
            {formatCurrency(conv(evaluation.forecastTotalNet), activeCurrency, {
              signed: true,
            })}
          </div>
          <div className="text-[10px] tabular-nums text-zinc-400">
            Plan: {formatCurrency(conv(evaluation.baselineTotalNet), activeCurrency)}
          </div>
        </div>
      </section>

      {/* Comparative Recharts Section */}
      <ProjectCharts
        project={project}
        evaluation={evaluation}
        displayCurrency={activeCurrency}
        exchangeRates={exchangeRates}
      />

      {/* Master Execution Table */}
      <ExecutionTable
        project={project}
        evaluation={evaluation}
        displayCurrency={activeCurrency}
        exchangeRates={exchangeRates}
        onUpdatePeriod={(periodId, patch) =>
          updatePeriod(project.id, periodId, patch)
        }
        onToggleStatus={(periodId) => togglePeriodStatus(project.id, periodId)}
        onAddPeriod={() => addPeriodToProject(project.id)}
      />
    </div>
  );
}

export default function ProjectDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-14 w-80 animate-pulse rounded bg-[#FAFAFA]" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="h-32 animate-pulse rounded-lg bg-[#FAFAFA]" />
            <div className="h-32 animate-pulse rounded-lg bg-[#FAFAFA]" />
            <div className="h-32 animate-pulse rounded-lg bg-[#FAFAFA]" />
            <div className="h-32 animate-pulse rounded-lg bg-[#FAFAFA]" />
          </div>
        </div>
      }
    >
      <ProjectDetailContent />
    </Suspense>
  );
}
