"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  Building2,
  Calendar,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Globe2,
  Layers,
  Pencil,
  Percent,
  Scale,
  Share2,
  SlidersHorizontal,
  Table2,
  TableProperties,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { ProductMixItem } from "@/types/investcore";
import { useInvestCore } from "@/context/InvestCoreContext";
import {
  calculateProductMixSummary,
  evaluateProject,
} from "@/lib/finance-engine";
import {
  COUNTRIES,
  convertAmount,
  formatCurrency,
  formatMonths,
  formatPercent,
  resolveDisplayCurrency,
} from "@/lib/currency";
import { TEMPLATE_CATALOG, getDefaultProductMix } from "@/lib/templates";
import { exportProjectExcelWorkbook } from "@/lib/excel-export";
import {
  encodeProjectToShareParam,
  exportProjectsJson,
} from "@/lib/storage";
import { FinanceTerm } from "@/components/FinanceTerm";
import { ProjectCharts } from "@/components/ProjectCharts";
import { ExecutionTable } from "@/components/ExecutionTable";
import { DetailedProjectionTable } from "@/components/DetailedProjectionTable";
import { ScenarioAnalysisPanel } from "@/components/ScenarioAnalysisPanel";
import { MonteCarloPanel } from "@/components/MonteCarloPanel";
import { ProductMixEditor } from "@/components/ProductMixEditor";
import { CapTablePanel } from "@/components/CapTablePanel";
import { DebtAmortizationPanel } from "@/components/DebtAmortizationPanel";
import { BreakEvenPanel } from "@/components/BreakEvenPanel";
import { MoneyFlowSankey } from "@/components/MoneyFlowSankey";
import { ExecutiveSummaryPanel } from "@/components/ExecutiveSummaryPanel";
import { EditProjectDrawer } from "@/components/EditProjectDrawer";
import { ProjectPdfReport } from "@/components/ProjectPdfReport";
import { NumericInput } from "@/components/NumericInput";

type ProjectDetailTab =
  | "execution"
  | "projection"
  | "diagnostics"
  | "scenarios"
  | "structure";

function ProjectDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const {
    getProjectById,
    displayCurrency: displayMode,
    exchangeRates,
    duplicateProject,
    updateProject,
    updatePeriod,
    togglePeriodStatus,
    addPeriodToProject,
    deleteProject,
  } = useInvestCore();

  const [activeTab, setActiveTab] = useState<ProjectDetailTab>("execution");
  const [showAssumptions, setShowAssumptions] = useState(false);
  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [mixAppliedBanner, setMixAppliedBanner] = useState(false);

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

  const showHurdleRateNotice =
    evaluation.forecastNPV < 0 &&
    evaluation.forecastTotalNet > 0 &&
    evaluation.forecastIRRAnnual !== null;

  const hasProductMixSupport =
    project.templateType === "operating_business" ||
    Boolean(project.productMix && project.productMix.length > 0);
  const activeProductMix: ProductMixItem[] =
    project.productMix && project.productMix.length > 0
      ? project.productMix
      : getDefaultProductMix();
  const openOperatingPeriodsCount = project.periods.filter(
    (p) => p.periodIndex > 0 && p.status === "open"
  ).length;
  const hasDebt = Boolean(project.debtAmount && project.debtAmount > 0);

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

  const handleDuplicate = () => {
    const newId = duplicateProject(project.id);
    if (newId) {
      router.push(`/proyectos/${newId}`);
    }
  };

  const handleToggleTax = () => {
    updateProject(project.id, (p) => ({
      ...p,
      applyIncomeTax: !p.applyIncomeTax,
    }));
  };

  const handlePrintReport = () => {
    if (typeof window === "undefined") return;
    const prevTitle = document.title;
    const cleanName = project.name.replace(/[\\/:*?"<>|]+/g, "").trim();
    document.title = `InvestCore - ${cleanName} (${activeCurrency})`;
    const restore = () => {
      document.title = prevTitle;
      window.removeEventListener("afterprint", restore);
    };
    window.addEventListener("afterprint", restore);
    window.print();
    setTimeout(restore, 1500);
  };

  const handleExportExcel = () => {
    exportProjectExcelWorkbook(
      project,
      evaluation,
      activeCurrency,
      exchangeRates
    );
  };

  const handleExportJson = () => {
    const slug = project.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    exportProjectsJson([project], `investcore-${slug}.json`);
  };

  const handleShareLink = async () => {
    if (typeof window === "undefined") return;
    const encoded = encodeProjectToShareParam(project);
    const shareUrl = `${window.location.origin}/compartido?p=${encoded}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2600);
    } catch {
      window.prompt("Copia este enlace compartible:", shareUrl);
    }
  };

  const handleProductMixChange = (nextMix: ProductMixItem[]) => {
    const summary = calculateProductMixSummary(nextMix);
    const commercialVarPct = project.commercialVariableCostPercent ?? 0;
    const netContribRatio = Math.max(
      0.01,
      summary.weightedMarginRatio - commercialVarPct / 100
    );
    setMixAppliedBanner(false);
    updateProject(project.id, (p) => ({
      ...p,
      productMix: nextMix,
      variableMarginRatio: netContribRatio,
      templateParams: {
        ...p.templateParams,
        variableCostPercent: summary.weightedVariableCostPercent,
      },
    }));
  };

  const handleApplyMixToOpenPeriods = () => {
    const summary = calculateProductMixSummary(activeProductMix);
    const fixedCosts = project.fixedMonthlyCosts ?? 0;
    const adjustOpex = project.adjustFixedCostsForInflation !== false;
    const inflationPct = project.inflationRateAnnual ?? 0;
    const commercialVarPct = project.commercialVariableCostPercent ?? 0;
    const totalVarRatio =
      (summary.weightedVariableCostPercent + commercialVarPct) / 100;
    const netContribRatio = Math.max(
      0.01,
      summary.weightedMarginRatio - commercialVarPct / 100
    );
    const monthlyDebt = Number(project.templateParams.monthlyDebtService ?? 0);

    updateProject(project.id, (p) => ({
      ...p,
      productMix: activeProductMix,
      variableMarginRatio: netContribRatio,
      periods: p.periods.map((period) => {
        if (period.periodIndex === 0 || period.status === "closed") {
          return period;
        }
        const yearIndex = Math.floor((period.periodIndex - 1) / 12);
        const opexEscalator =
          adjustOpex && inflationPct > 0
            ? Math.pow(1 + inflationPct / 100, yearIndex)
            : 1;
        const periodFixed = fixedCosts * opexEscalator;
        const rawOutflow =
          period.plannedInflow * totalVarRatio + periodFixed + monthlyDebt;
        const nextOutflow =
          p.currency === "PYG" || p.currency === "COP" || p.currency === "CLP"
            ? Math.round(rawOutflow)
            : Math.round(rawOutflow * 100) / 100;
        const inflationNote =
          yearIndex > 0 && adjustOpex && inflationPct > 0
            ? ` · OPEX +inf. Año ${yearIndex + 1}`
            : "";
        return {
          ...period,
          plannedOutflow: nextOutflow,
          notes: `Reproyectado: margen bruto ${summary.weightedGrossMarginPercent.toFixed(1)}%${commercialVarPct > 0 ? ` · var. com. ${commercialVarPct.toFixed(1)}%` : ""}${inflationNote}`,
        };
      }),
    }));
    setMixAppliedBanner(true);
    setTimeout(() => setMixAppliedBanner(false), 3000);
  };

  return (
    <>
      <div className="space-y-6 print:hidden">
        {/* Top Breadcrumb, Full-Width Title & Grouped Action Bar */}
      <header className="space-y-4 border-b border-[#E5E7EB] pb-5">
        {/* Tier 1: Breadcrumb + Metadata + Full-Width Title */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <Link
              href="/"
              className="no-print inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-900 transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Proyectos
            </Link>
            <span className="no-print text-zinc-300">/</span>
            <span className="inline-flex items-center gap-1 rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-0.5 text-[11px] font-medium text-zinc-700 whitespace-nowrap">
              <Building2 className="h-3 w-3 text-zinc-400" />
              {templateMeta?.shortTitle ?? project.templateType}
            </span>
            <span className="inline-flex items-center gap-1 rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-0.5 text-[11px] font-medium text-zinc-600 whitespace-nowrap">
              <Globe2 className="h-3 w-3 text-zinc-400" />
              {countryCfg.name} · {project.currency}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400 whitespace-nowrap">
              <Calendar className="h-3 w-3" />
              Inicio {project.startDate}
            </span>
            {evaluation.isAfterTax && (
              <span className="inline-flex items-center rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-[#2563EB] whitespace-nowrap">
                d/Imp. ({project.taxRateReference}% · Loss Carryforward)
              </span>
            )}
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

        {/* Tier 2: Full-Width Grouped Utility Toolbar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 pt-1">
          {/* Model & Assumptions Group */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setEditDrawerOpen(true)}
              title="Editar nombre, tasas, benchmark y parámetros de deuda sin perder datos reales"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-[#FAFAFA] transition-colors"
            >
              <Pencil className="h-3.5 w-3.5 text-zinc-500" />
              Editar
            </button>

            <button
              type="button"
              onClick={handleToggleTax}
              title="Activar simulación de impuesto a la renta con compensación de pérdidas acumuladas (loss carryforward)"
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                project.applyIncomeTax
                  ? "border-[#2563EB] bg-blue-50/60 text-[#2563EB]"
                  : "border-[#E5E7EB] bg-white text-zinc-700 hover:bg-[#FAFAFA]"
              }`}
            >
              <Percent className="h-3.5 w-3.5" />
              {project.applyIncomeTax
                ? `d/Imp. (${project.taxRateReference}%)`
                : "Pre-Tax"}
            </button>

            <button
              type="button"
              onClick={() => setShowAssumptions((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                showAssumptions
                  ? "border-[#2563EB] bg-blue-50/40 text-[#2563EB]"
                  : "border-[#E5E7EB] bg-white text-zinc-700 hover:bg-[#FAFAFA]"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              WACC ({project.discountRateAnnual}%)
            </button>
          </div>

          {/* Export, Share & Portfolio Actions Group */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportExcel}
              title="Descargar libro Excel (.xlsx) multi-hoja (KPIs, Flujos, Proyección Detallada, Equilibrio, Mix, Deuda y Socios)"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-[#FAFAFA] transition-colors"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#10B981]" />
              Excel
            </button>

            <button
              type="button"
              onClick={handleShareLink}
              title="Copiar enlace compartible en modo solo lectura"
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                shareCopied
                  ? "border-emerald-200 bg-emerald-50 text-[#10B981]"
                  : "border-[#E5E7EB] bg-white text-zinc-700 hover:bg-[#FAFAFA]"
              }`}
            >
              {shareCopied ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Share2 className="h-3.5 w-3.5 text-[#2563EB]" />
              )}
              {shareCopied ? "Enlace copiado" : "Compartir"}
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              title="Exportar respaldo JSON de este proyecto"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-[#FAFAFA] transition-colors"
            >
              <Download className="h-3.5 w-3.5 text-zinc-500" />
              JSON
            </button>

            <button
              type="button"
              onClick={handlePrintReport}
              title="Imprimir o guardar Reporte Ejecutivo en PDF"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-[#FAFAFA] transition-colors"
            >
              <FileText className="h-3.5 w-3.5 text-zinc-500" />
              PDF
            </button>

            <button
              type="button"
              onClick={handleDuplicate}
              title="Clonar proyecto para crear variante What-If"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-[#FAFAFA] transition-colors"
            >
              <Copy className="h-3.5 w-3.5 text-zinc-500" />
              Duplicar
            </button>

            <Link
              href="/comparador"
              className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-[#FAFAFA] transition-colors"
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
      </header>

      {/* Collapsible Live Sensitivity & Regional Tax Strip */}
      {showAssumptions && (
        <div className="no-print rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600">
                <FinanceTerm
                  termKey="wacc"
                  label="Tasa de Descuento Anual (%)"
                />
              </span>
              <NumericInput
                value={project.discountRateAnnual}
                decimals={2}
                min={0}
                max={100}
                ariaLabel="Tasa de descuento anual"
                onChange={(val) =>
                  updateProject(project.id, (p) => ({
                    ...p,
                    discountRateAnnual: val,
                  }))
                }
                className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600">
                Inflación Anual Estimada (%)
              </span>
              <NumericInput
                value={project.inflationRateAnnual ?? 0}
                decimals={2}
                min={0}
                max={200}
                ariaLabel="Inflación anual estimada"
                onChange={(val) =>
                  updateProject(project.id, (p) => ({
                    ...p,
                    inflationRateAnnual: val,
                  }))
                }
                className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600">
                Impuesto a la Renta Aplicable (%)
              </span>
              <NumericInput
                value={project.taxRateReference}
                decimals={2}
                min={0}
                max={60}
                ariaLabel="Impuesto a la renta aplicable"
                onChange={(val) =>
                  updateProject(project.id, (p) => ({
                    ...p,
                    taxRateReference: val,
                  }))
                }
                className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
              />
              <p className="text-[10px] text-zinc-400">
                {countryCfg.incomeTaxNote}
              </p>
            </label>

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

      {/* Diagnostic Banner when VAN < 0 solely because WACC > TIR */}
      {showHurdleRateNotice && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200/80 bg-red-50/40 px-4 py-3 text-xs leading-relaxed text-zinc-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
          <div>
            <strong className="font-semibold text-[#EF4444]">
              Diagnóstico de VAN negativo:
            </strong>{" "}
            el proyecto genera un flujo neto acumulado positivo de{" "}
            <strong className="tabular-nums text-zinc-900">
              {formatCurrency(conv(evaluation.forecastTotalNet), activeCurrency, {
                signed: true,
              })}
            </strong>
            , pero su TIR anual actualizada (
            <strong className="tabular-nums text-zinc-900">
              {formatPercent(evaluation.forecastIRRAnnual)}
            </strong>
            ) está por debajo de tu tasa de descuento exigida (
            <strong className="tabular-nums text-zinc-900">
              {project.discountRateAnnual}%
            </strong>
            ). Ajusta los supuestos o mejora los márgenes para crear valor sobre
            tu costo de oportunidad.
          </div>
        </div>
      )}

      {/* 4 Primary Comparative KPI Cards (Always visible across tabs & print) */}
      <section
        aria-label="Indicadores clave comparativos"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {/* KPI 1: Capital Invertido (CAPEX) */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-500 min-w-0">
              <FinanceTerm termKey="capex" label="CAPEX Ejecutado" />
            </span>
            <span
              className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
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
            <div className="mt-1 flex items-center justify-between gap-2 text-xs text-zinc-500">
              <span>Presupuestado</span>
              <span className="tabular-nums font-medium text-zinc-700 whitespace-nowrap">
                {formatCurrency(conv(evaluation.capexPlanned), activeCurrency)}
              </span>
            </div>
          </div>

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
            <span className="text-xs font-medium text-zinc-500 min-w-0">
              <FinanceTerm termKey="fcf" label="Flujo Acumulado" />
            </span>
            {evaluation.executedPeriodsCount > 0 && (
              <span
                className={`shrink-0 whitespace-nowrap inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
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
            <div className="mt-1 flex items-center justify-between gap-2 text-xs text-zinc-500">
              <span>Proyectado a la fecha</span>
              <span className="tabular-nums font-medium text-zinc-700 whitespace-nowrap">
                {formatCurrency(
                  conv(evaluation.toDatePlannedNet),
                  activeCurrency,
                  { signed: true }
                )}
              </span>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E5E7EB] pt-2.5 text-[11px]">
            <span className="text-zinc-500">Desviación neta</span>
            <span
              className={`font-semibold tabular-nums whitespace-nowrap ${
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
            <span className="text-xs font-medium text-zinc-500 min-w-0">
              <FinanceTerm
                termKey="tir"
                label={evaluation.isAfterTax ? "TIR Anual (d/Imp.)" : "TIR Anual"}
              />
            </span>
            {irrDeltaBps !== null && (
              <span
                className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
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
            <div className="mt-1 flex items-center justify-between gap-2 text-xs text-zinc-500">
              <span>TIR Original</span>
              <span className="tabular-nums font-medium text-zinc-700 whitespace-nowrap">
                {formatPercent(evaluation.baselineIRRAnnual)}
              </span>
            </div>
            {evaluation.forecastMIRRAnnual !== null && (
              <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                <span className="inline-flex items-center gap-1">
                  <FinanceTerm termKey="tirm" label="TIRM" showIcon={false} />
                  {evaluation.hasMultipleSignChanges && (
                    <span className="rounded bg-amber-100 px-1 text-[9px] font-semibold text-amber-800">
                      Rec.
                    </span>
                  )}
                </span>
                <span className="tabular-nums font-medium text-zinc-700 whitespace-nowrap">
                  {formatPercent(evaluation.forecastMIRRAnnual)}
                </span>
              </div>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E5E7EB] pt-2.5 text-[11px]">
            <span className="text-zinc-500 whitespace-nowrap">
              Spread vs.{" "}
              <FinanceTerm termKey="wacc" label="WACC" showIcon={false} /> (
              {project.discountRateAnnual}%)
            </span>
            <span
              className={`font-semibold tabular-nums whitespace-nowrap ${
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
            <span className="text-xs font-medium text-zinc-500 min-w-0">
              <FinanceTerm
                termKey="van"
                label={evaluation.isAfterTax ? "VAN (d/Imp.)" : "VAN Actualizado"}
              />
            </span>
            <span
              className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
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
            <div className="mt-1 flex items-center justify-between gap-2 text-xs text-zinc-500">
              <span>VAN Original</span>
              <span className="tabular-nums font-medium text-zinc-700 whitespace-nowrap">
                {formatCurrency(conv(evaluation.baselineNPV), activeCurrency, {
                  signed: true,
                })}
              </span>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-[#E5E7EB] pt-2.5 text-[11px]">
            <span className="text-zinc-500 whitespace-nowrap">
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
                align="right"
              />
            </span>
            <span className="font-semibold tabular-nums text-zinc-800 whitespace-nowrap">
              {formatMonths(evaluation.forecastSimplePayback)}{" "}
              <span className="text-zinc-400 font-normal">
                ({formatMonths(evaluation.forecastDiscountedPayback)})
              </span>
            </span>
          </div>
        </div>
      </section>

      {/* Secondary Quantitative Metrics Strip */}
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

        {evaluation.dscrMin !== null && (
          <div className="space-y-0.5">
            <div className="text-[11px] font-medium text-zinc-500">
              <FinanceTerm termKey="dscr" label="DSCR Bancario" />
            </div>
            <div
              className={`text-sm font-semibold tabular-nums ${
                evaluation.dscrMin >= 1.25
                  ? "text-[#10B981]"
                  : "text-[#EF4444]"
              }`}
            >
              {evaluation.dscrMin.toFixed(2)}x mín.
            </div>
            <div className="text-[10px] tabular-nums text-zinc-400">
              Prom.:{" "}
              {evaluation.dscrAvg !== null
                ? `${evaluation.dscrAvg.toFixed(2)}x`
                : "—"}{" "}
              (meta ≥ 1.25x)
            </div>
          </div>
        )}

        {hasDebt && evaluation.unleveredIRRAnnual !== null && (
          <div className="space-y-0.5">
            <div className="text-[11px] font-medium text-zinc-500">
              <FinanceTerm termKey="tir-economica" label="TIR Económica" />
            </div>
            <div className="text-sm font-semibold tabular-nums text-zinc-900">
              {formatPercent(evaluation.unleveredIRRAnnual)}
            </div>
            <div className="text-[10px] tabular-nums text-zinc-400">
              Sin deuda (VAN{" "}
              {formatCurrency(
                conv(evaluation.unleveredNPV ?? 0),
                activeCurrency,
                { compact: true, signed: true }
              )}
              )
            </div>
          </div>
        )}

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
            <div className="text-[10px] text-zinc-400">
              Ingreso mensual mín.
            </div>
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

        {evaluation.isAfterTax && (
          <div className="space-y-0.5">
            <div className="text-[11px] font-medium text-zinc-500">
              Impuesto Est. Total
            </div>
            <div className="text-sm font-semibold tabular-nums text-[#EF4444]">
              {formatCurrency(
                conv(evaluation.forecastTotalTax),
                activeCurrency
              )}
            </div>
            <div className="text-[10px] tabular-nums text-zinc-400">
              Tasa {project.taxRateReference}% (c/loss carryforward)
            </div>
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
            Plan:{" "}
            {formatCurrency(conv(evaluation.baselineTotalNet), activeCurrency)}
          </div>
        </div>
      </section>

      {/* Minimalist Section Tabs */}
      <div
        className="no-print flex items-center gap-1 overflow-x-auto border-b border-[#E5E7EB]"
        role="tablist"
        aria-label="Vistas del proyecto"
      >
        {(
          [
            {
              id: "execution",
              label: "Ejecución Real",
              icon: TableProperties,
            },
            {
              id: "projection",
              label: "Proyección Detallada",
              icon: Table2,
            },
            {
              id: "diagnostics",
              label: "Equilibrio y Flujos (Sankey)",
              icon: Scale,
            },
            {
              id: "scenarios",
              label: "Escenarios y Monte Carlo",
              icon: TrendingUp,
            },
            {
              id: "structure",
              label:
                hasProductMixSupport && hasDebt
                  ? "Socios, Mix y Deuda"
                  : hasProductMixSupport
                    ? "Socios y Mix de Productos"
                    : hasDebt
                      ? "Socios y Deuda"
                      : "Socios (Cap Table) y Deuda",
              icon: Layers,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-medium transition-colors ${
                active
                  ? "border-[#2563EB] text-zinc-950"
                  : "border-transparent text-zinc-500 hover:border-zinc-300 hover:text-zinc-900"
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 ${
                  active ? "text-[#2563EB]" : "text-zinc-400"
                }`}
              />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Execution Real vs Planned */}
      {activeTab === "execution" && (
        <div className="space-y-6">
          <ProjectCharts
            project={project}
            evaluation={evaluation}
            displayCurrency={activeCurrency}
            exchangeRates={exchangeRates}
          />

          <ExecutionTable
            project={project}
            evaluation={evaluation}
            displayCurrency={activeCurrency}
            exchangeRates={exchangeRates}
            onUpdatePeriod={(periodId, patch) =>
              updatePeriod(project.id, periodId, patch)
            }
            onToggleStatus={(periodId) =>
              togglePeriodStatus(project.id, periodId)
            }
            onAddPeriod={() => addPeriodToProject(project.id)}
          />
        </div>
      )}

      {/* Tab 2: Detailed Financial Projection (P&L + Cash Flow Matrix) */}
      {activeTab === "projection" && (
        <div className="space-y-6">
          <DetailedProjectionTable
            project={project}
            evaluation={evaluation}
            displayCurrency={activeCurrency}
            exchangeRates={exchangeRates}
          />
        </div>
      )}

      {/* Tab 2: 4-Level Break-Even, Money Flow Sankey, Executive Verdict & Benchmark */}
      {activeTab === "diagnostics" && (
        <div className="space-y-6">
          <ExecutiveSummaryPanel
            project={project}
            evaluation={evaluation}
            displayCurrency={activeCurrency}
            exchangeRates={exchangeRates}
          />

          <BreakEvenPanel
            project={project}
            evaluation={evaluation}
            displayCurrency={activeCurrency}
            exchangeRates={exchangeRates}
          />

          <MoneyFlowSankey
            project={project}
            evaluation={evaluation}
            displayCurrency={activeCurrency}
            exchangeRates={exchangeRates}
          />
        </div>
      )}

      {/* Tab 3: Scenarios, 5x5 Sensitivity Matrix & Monte Carlo */}
      {activeTab === "scenarios" && (
        <div className="space-y-6">
          <ScenarioAnalysisPanel
            project={project}
            displayCurrency={activeCurrency}
            exchangeRates={exchangeRates}
          />

          <MonteCarloPanel
            project={project}
            displayCurrency={activeCurrency}
            exchangeRates={exchangeRates}
          />
        </div>
      )}

      {/* Tab 4: Structure (Cap Table Waterfall + Product Mix + French Debt Amortization) */}
      {activeTab === "structure" && (
        <div className="space-y-6">
          <CapTablePanel
            project={project}
            evaluation={evaluation}
            displayCurrency={activeCurrency}
            exchangeRates={exchangeRates}
            onChangeCapTable={(nextCapTable) =>
              updateProject(project.id, (p) => ({
                ...p,
                capTable: nextCapTable,
              }))
            }
          />

          {hasProductMixSupport && (
            <ProductMixEditor
              items={activeProductMix}
              onChange={handleProductMixChange}
              fixedMonthlyCosts={
                project.fixedMonthlyCosts
                  ? conv(project.fixedMonthlyCosts)
                  : undefined
              }
              currency={activeCurrency}
              onApplyToOpenPeriods={handleApplyMixToOpenPeriods}
              openPeriodsCount={openOperatingPeriodsCount}
              appliedFeedback={mixAppliedBanner}
            />
          )}

          <DebtAmortizationPanel
            project={project}
            displayCurrency={activeCurrency}
            exchangeRates={exchangeRates}
          />
        </div>
      )}

      {/* Live Edit Project Slide-Over Drawer */}
      <EditProjectDrawer
        key={`${project.id}-${project.updatedAt}-${editDrawerOpen ? "open" : "closed"}`}
        project={project}
        open={editDrawerOpen}
        onClose={() => setEditDrawerOpen(false)}
        onSave={(updated) => updateProject(project.id, () => updated)}
      />
      </div>

      {/* Dedicated Executive Multi-Page PDF / Print Dossier */}
      <div className="hidden print:block">
        <ProjectPdfReport
          project={project}
          evaluation={evaluation}
          displayCurrency={activeCurrency}
          exchangeRates={exchangeRates}
        />
      </div>
    </>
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
