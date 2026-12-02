"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Download,
  GitCompareArrows,
  Globe2,
  Plus,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  Upload,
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
import {
  exportProjectsJson,
  parseImportedProjectsJson,
} from "@/lib/storage";
import { FinanceTerm } from "@/components/FinanceTerm";

export default function DashboardPage() {
  const {
    projects,
    displayCurrency: displayMode,
    exchangeRates,
    addProject,
    resetDemoData,
  } = useInvestCore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importFeedback, setImportFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleExportJson = () => {
    exportProjectsJson(
      projects,
      `investcore-portafolio-${new Date().toISOString().slice(0, 10)}.json`
    );
  };

  const handleImportJsonFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const { projects: imported, error } = parseImportedProjectsJson(text);
      if (error || imported.length === 0) {
        setImportFeedback({
          type: "error",
          text: error ?? "No se pudieron importar proyectos desde el archivo.",
        });
        return;
      }
      for (const proj of imported) {
        addProject(proj);
      }
      setImportFeedback({
        type: "success",
        text: `Se ${imported.length === 1 ? "importó 1 proyecto" : `importaron ${imported.length} proyectos`} correctamente al portafolio.`,
      });
      setTimeout(() => setImportFeedback(null), 5000);
    } catch {
      setImportFeedback({
        type: "error",
        text: "Ocurrió un error al leer el archivo seleccionado.",
      });
    }
  };

  // For portfolio aggregate totals, normalize to USD if mode is ORIGINAL, else selected display currency
  const portfolioCurrency = displayMode === "ORIGINAL" ? "USD" : displayMode;

  const evaluatedList = useMemo(() => {
    return projects.map((project) => ({
      project,
      evaluation: evaluateProject(project),
    }));
  }, [projects]);

  const portfolioStats = useMemo(() => {
    let totalCapexPlanned = 0;
    let totalCapexActual = 0;
    let totalForecastNPV = 0;
    let totalToDateVariance = 0;
    let weightedIrrNumerator = 0;
    let weightedIrrWeight = 0;

    for (const { project, evaluation } of evaluatedList) {
      const capexPlanConv = convertAmount(
        evaluation.capexPlanned,
        project.currency,
        portfolioCurrency,
        exchangeRates
      );
      const capexActConv = convertAmount(
        evaluation.capexActual,
        project.currency,
        portfolioCurrency,
        exchangeRates
      );
      const npvConv = convertAmount(
        evaluation.forecastNPV,
        project.currency,
        portfolioCurrency,
        exchangeRates
      );
      const varConv = convertAmount(
        evaluation.toDateVariance,
        project.currency,
        portfolioCurrency,
        exchangeRates
      );

      totalCapexPlanned += capexPlanConv;
      totalCapexActual += capexActConv;
      totalForecastNPV += npvConv;
      totalToDateVariance += varConv;

      if (evaluation.forecastIRRAnnual !== null && capexPlanConv > 0) {
        weightedIrrNumerator += evaluation.forecastIRRAnnual * capexPlanConv;
        weightedIrrWeight += capexPlanConv;
      }
    }

    return {
      totalCapexPlanned,
      totalCapexActual,
      executionPct:
        totalCapexPlanned > 0
          ? (totalCapexActual / totalCapexPlanned) * 100
          : 0,
      totalForecastNPV,
      totalToDateVariance,
      weightedIRR:
        weightedIrrWeight > 0
          ? weightedIrrNumerator / weightedIrrWeight
          : null,
    };
  }, [evaluatedList, portfolioCurrency, exchangeRates]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 border-b border-[#E5E7EB] pb-5 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-zinc-950 sm:text-2xl">
            Portafolio de Inversiones
          </h1>
          <p className="mt-1 text-xs text-zinc-500 sm:text-sm">
            Evaluación cuantitativa y seguimiento en tiempo real de proyectos
            frente a su línea base proyectada.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleImportJsonFile}
            aria-label="Importar respaldo JSON"
          />

          <button
            type="button"
            onClick={handleExportJson}
            title="Descargar respaldo portable JSON de todo el portafolio"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-2 text-xs font-medium text-zinc-600 hover:bg-[#FAFAFA] hover:text-zinc-900 transition-colors"
          >
            <Download className="h-3.5 w-3.5 text-zinc-400" />
            Backup JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Importar uno o varios proyectos desde archivo JSON"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-2 text-xs font-medium text-zinc-600 hover:bg-[#FAFAFA] hover:text-zinc-900 transition-colors"
          >
            <Upload className="h-3.5 w-3.5 text-zinc-400" />
            Importar JSON
          </button>

          <button
            type="button"
            onClick={() => {
              if (
                typeof window !== "undefined" &&
                window.confirm(
                  "¿Restablecer los 2 proyectos de ejemplo iniciales (Asunción PYG y Renta USD)?"
                )
              ) {
                resetDemoData();
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-2 text-xs font-medium text-zinc-600 hover:bg-[#FAFAFA] hover:text-zinc-900 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5 text-zinc-400" />
            Demo
          </button>

          <Link
            href="/comparador"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-[#FAFAFA] transition-colors"
          >
            <GitCompareArrows className="h-3.5 w-3.5 text-zinc-500" />
            Comparar
          </Link>

          <Link
            href="/nuevo-proyecto"
            className="inline-flex items-center gap-1.5 rounded-md bg-[#2563EB] px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo Proyecto
          </Link>
        </div>
      </div>

      {importFeedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-xs font-medium ${
            importFeedback.type === "success"
              ? "border-emerald-200 bg-emerald-50/50 text-[#10B981]"
              : "border-red-200 bg-red-50/50 text-[#EF4444]"
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {importFeedback.text}
          </span>
          <button
            type="button"
            onClick={() => setImportFeedback(null)}
            className="text-[11px] underline"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Consolidated Portfolio KPIs */}
      <section aria-label="Resumen consolidado del portafolio">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Consolidado de Portafolio (normalizado en {portfolioCurrency})
          </span>
          <span className="text-[11px] text-zinc-400">
            {projects.length} {projects.length === 1 ? "proyecto" : "proyectos"}{" "}
            activos
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
            <div className="text-xs font-medium text-zinc-500">
              <FinanceTerm termKey="capex" label="CAPEX Ejecutado / Total" />
            </div>
            <div className="mt-2 text-lg font-semibold tabular-nums text-zinc-950">
              {formatCurrency(
                portfolioStats.totalCapexActual,
                portfolioCurrency
              )}
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] text-zinc-500">
              <span>
                de{" "}
                <span className="tabular-nums font-medium text-zinc-700">
                  {formatCurrency(
                    portfolioStats.totalCapexPlanned,
                    portfolioCurrency
                  )}
                </span>
              </span>
              <span className="tabular-nums font-medium text-zinc-700">
                {portfolioStats.executionPct.toFixed(1)}%
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
            <div className="text-xs font-medium text-zinc-500">
              <FinanceTerm
                termKey="van"
                label="VAN Consolidado Actualizado"
              />
            </div>
            <div
              className={`mt-2 text-lg font-semibold tabular-nums ${
                portfolioStats.totalForecastNPV >= 0
                  ? "text-[#10B981]"
                  : "text-[#EF4444]"
              }`}
            >
              {formatCurrency(
                portfolioStats.totalForecastNPV,
                portfolioCurrency,
                { signed: true }
              )}
            </div>
            <div className="mt-1 text-[11px] text-zinc-400">
              Valor presente neto combinado (Real + Proyectado)
            </div>
          </div>

          <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
            <div className="text-xs font-medium text-zinc-500">
              <FinanceTerm
                termKey="tir"
                label="TIR Ponderada del Portafolio"
              />
            </div>
            <div className="mt-2 text-lg font-semibold tabular-nums text-zinc-950">
              {formatPercent(portfolioStats.weightedIRR)}
            </div>
            <div className="mt-1 text-[11px] text-zinc-400">
              Ponderada por capital presupuestado (anual efectiva)
            </div>
          </div>

          <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
            <div className="text-xs font-medium text-zinc-500">
              <FinanceTerm
                termKey="fcf"
                label="Desviación Real vs. Plan"
              />
            </div>
            <div
              className={`mt-2 text-lg font-semibold tabular-nums ${
                Math.abs(portfolioStats.totalToDateVariance) < 0.01
                  ? "text-zinc-900"
                  : portfolioStats.totalToDateVariance > 0
                    ? "text-[#10B981]"
                    : "text-[#EF4444]"
              }`}
            >
              {formatCurrency(
                portfolioStats.totalToDateVariance,
                portfolioCurrency,
                { signed: true }
              )}
            </div>
            <div className="mt-1 text-[11px] text-zinc-400">
              Acumulada en períodos cerrados y ejecutados
            </div>
          </div>
        </div>
      </section>

      {/* Projects Grid */}
      <section aria-label="Listado de proyectos">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-900">
            Proyectos Activos
          </h2>
          <span className="text-xs text-zinc-400">
            Selecciona un proyecto para editar ejecución real mes a mes
          </span>
        </div>

        {evaluatedList.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#E5E7EB] bg-[#FAFAFA] p-12 text-center">
            <h3 className="text-sm font-semibold text-zinc-900">
              No hay proyectos cargados
            </h3>
            <p className="mt-1 text-xs text-zinc-500">
              Crea un nuevo modelo a partir de una plantilla o restablece los
              ejemplos demo.
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              <Link
                href="/nuevo-proyecto"
                className="inline-flex items-center gap-1.5 rounded-md bg-[#2563EB] px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Crear Proyecto
              </Link>
              <button
                type="button"
                onClick={resetDemoData}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-[#FAFAFA]"
              >
                Cargar Demo
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {evaluatedList.map(({ project, evaluation }) => {
              const targetCurr = resolveDisplayCurrency(
                project.currency,
                displayMode
              );
              const conv = (val: number) =>
                convertAmount(val, project.currency, targetCurr, exchangeRates);
              const countryCfg = COUNTRIES[project.country];
              const templateMeta = TEMPLATE_CATALOG.find(
                (t) => t.type === project.templateType
              );
              const irrDelta =
                evaluation.irrVariancePts !== null
                  ? evaluation.irrVariancePts * 100
                  : null;
              const toDateFav = evaluation.toDateVariance >= 0;

              return (
                <Link
                  key={project.id}
                  href={`/proyectos/${project.id}`}
                  className="group flex flex-col justify-between rounded-lg border border-[#E5E7EB] bg-white p-5 transition-all hover:border-zinc-300 hover:shadow-[0_6px_20px_-12px_rgba(9,9,11,0.14)]"
                >
                  <div>
                    {/* Top badges */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                          <Building2 className="h-3 w-3 text-zinc-400" />
                          {templateMeta?.shortTitle ?? project.templateType}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded border border-[#E5E7EB] bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-500">
                          <Globe2 className="h-3 w-3 text-zinc-400" />
                          {countryCfg.name} · {project.currency}
                        </span>
                      </div>

                      <span className="text-[11px] tabular-nums text-zinc-400">
                        {evaluation.closedPeriodsCount}/
                        {evaluation.totalPeriodsCount} meses cerrados
                      </span>
                    </div>

                    {/* Title & description */}
                    <div className="mt-3 flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-semibold tracking-tight text-zinc-950 group-hover:text-[#2563EB] transition-colors">
                          {project.name}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-500">
                          {project.description}
                        </p>
                      </div>
                      <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-zinc-300 transition-transform group-hover:translate-x-0.5 group-hover:text-[#2563EB]" />
                    </div>

                    {/* 4 inline metrics */}
                    <div className="mt-4 grid grid-cols-2 gap-3 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-3 sm:grid-cols-4">
                      <div>
                        <span className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                          TIR Actual.
                        </span>
                        <span className="mt-0.5 block text-sm font-semibold tabular-nums text-zinc-950">
                          {formatPercent(evaluation.forecastIRRAnnual)}
                        </span>
                        {irrDelta !== null && Math.abs(irrDelta) >= 0.05 && (
                          <span
                            className={`text-[10px] font-medium tabular-nums ${
                              irrDelta >= 0
                                ? "text-[#10B981]"
                                : "text-[#EF4444]"
                            }`}
                          >
                            {irrDelta > 0 ? "+" : ""}
                            {irrDelta.toFixed(1)} pp vs plan
                          </span>
                        )}
                      </div>

                      <div>
                        <span className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                          VAN ({targetCurr})
                        </span>
                        <span
                          className={`mt-0.5 block text-sm font-semibold tabular-nums ${
                            evaluation.forecastNPV >= 0
                              ? "text-[#10B981]"
                              : "text-[#EF4444]"
                          }`}
                        >
                          {formatCurrency(
                            conv(evaluation.forecastNPV),
                            targetCurr,
                            { compact: true, signed: true }
                          )}
                        </span>
                        <span className="text-[10px] text-zinc-400 tabular-nums">
                          Desc. {project.discountRateAnnual}%
                        </span>
                      </div>

                      <div>
                        <span className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                          Payback
                        </span>
                        <span className="mt-0.5 block text-sm font-semibold tabular-nums text-zinc-950">
                          {formatMonths(evaluation.forecastSimplePayback)}
                        </span>
                        <span className="text-[10px] text-zinc-400 tabular-nums">
                          ROI {formatPercent(evaluation.forecastTotalROI)}
                        </span>
                      </div>

                      <div>
                        <span className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                          Desv. a la Fecha
                        </span>
                        <span
                          className={`mt-0.5 inline-flex items-center gap-0.5 text-sm font-semibold tabular-nums ${
                            Math.abs(evaluation.toDateVariance) < 0.01
                              ? "text-zinc-700"
                              : toDateFav
                                ? "text-[#10B981]"
                                : "text-[#EF4444]"
                          }`}
                        >
                          {Math.abs(evaluation.toDateVariance) >= 0.01 &&
                            (toDateFav ? (
                              <TrendingUp className="h-3.5 w-3.5" />
                            ) : (
                              <TrendingDown className="h-3.5 w-3.5" />
                            ))}
                          {formatCurrency(
                            conv(evaluation.toDateVariance),
                            targetCurr,
                            { compact: true, signed: true }
                          )}
                        </span>
                        <span className="block text-[10px] text-zinc-400">
                          {evaluation.capRate !== null
                            ? `Cap Rate ${formatPercent(evaluation.capRate)}`
                            : `CAPEX ${evaluation.capexExecutionPct.toFixed(0)}%`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Execution progress footer */}
                  <div className="mt-4 pt-3 border-t border-[#E5E7EB]">
                    <div className="flex items-center justify-between text-[11px] text-zinc-500">
                      <span>Avance de ejecución presupuestaria (CAPEX)</span>
                      <span className="tabular-nums font-medium text-zinc-700">
                        {formatCurrency(
                          conv(evaluation.capexActual),
                          targetCurr,
                          { compact: true }
                        )}{" "}
                        /{" "}
                        {formatCurrency(
                          conv(evaluation.capexPlanned),
                          targetCurr,
                          { compact: true }
                        )}{" "}
                        ({evaluation.capexExecutionPct.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                      <div
                        className={`h-full rounded-full ${
                          evaluation.capexExecutionPct > 100.05
                            ? "bg-[#EF4444]"
                            : "bg-[#2563EB]"
                        }`}
                        style={{
                          width: `${Math.min(100, Math.max(3, evaluation.capexExecutionPct))}%`,
                        }}
                      />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
