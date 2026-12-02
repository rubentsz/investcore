"use client";

import React, { Suspense, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  Calendar,
  Download,
  Globe2,
  Share2,
} from "lucide-react";
import { useInvestCore } from "@/context/InvestCoreContext";
import { decodeProjectFromShareParam } from "@/lib/storage";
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
import { DetailedProjectionTable } from "@/components/DetailedProjectionTable";
import { BreakEvenPanel } from "@/components/BreakEvenPanel";
import { MoneyFlowSankey } from "@/components/MoneyFlowSankey";
import { ExecutiveSummaryPanel } from "@/components/ExecutiveSummaryPanel";

function SharedProjectContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { addProject, displayCurrency: displayMode, exchangeRates } =
    useInvestCore();

  const param = searchParams.get("p") ?? "";

  const project = useMemo(
    () => (param ? decodeProjectFromShareParam(param) : null),
    [param]
  );

  const evaluation = useMemo(
    () => (project ? evaluateProject(project) : null),
    [project]
  );

  if (!project || !evaluation) {
    return (
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-10 text-center space-y-3">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FAFAFA] text-zinc-500">
          <Share2 className="h-4 w-4" />
        </div>
        <h1 className="text-base font-semibold text-zinc-950">
          Enlace compartido inválido o vacío
        </h1>
        <p className="mx-auto max-w-md text-xs text-zinc-500">
          Para previsualizar un escenario compartido, abre un enlace generado
          desde el botón <strong>Compartir</strong> dentro de cualquier proyecto
          de InvestCore.
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-md bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Ir al Dashboard
          </Link>
        </div>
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

  const handleImportToPortfolio = () => {
    const newId = `proj-shr-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    const now = new Date().toISOString();
    addProject({
      ...project,
      id: newId,
      periods: project.periods.map((p) => ({
        ...p,
        id: `${newId}-p-${p.periodIndex}`,
      })),
      createdAt: now,
      updatedAt: now,
    });
    router.push(`/proyectos/${newId}`);
  };

  return (
    <div className="space-y-6">
      {/* Shared Read-Only Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50/40 px-4 py-3">
        <div className="flex items-center gap-2.5 text-xs text-zinc-700">
          <Share2 className="h-4 w-4 shrink-0 text-[#2563EB]" />
          <span>
            <strong className="font-semibold text-zinc-950">
              Vista Compartida (Solo Lectura):
            </strong>{" "}
            estás viendo una instantánea autocontenida del modelo. Impórtala a
            tu portafolio para editarla mes a mes.
          </span>
        </div>
        <button
          type="button"
          onClick={handleImportToPortfolio}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
        >
          <Download className="h-3.5 w-3.5" />
          Importar a mi Portafolio
        </button>
      </div>

      {/* Header */}
      <div className="space-y-2 border-b border-[#E5E7EB] pb-5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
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

      {/* 4 Core KPIs */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
          <div className="text-xs font-medium text-zinc-500">
            <FinanceTerm termKey="van" label={`VAN (${activeCurrency})`} />
          </div>
          <div
            className={`mt-2 text-xl font-semibold tabular-nums ${
              evaluation.forecastNPV >= 0 ? "text-[#10B981]" : "text-[#EF4444]"
            }`}
          >
            {formatCurrency(conv(evaluation.forecastNPV), activeCurrency, {
              signed: true,
              compact: true,
            })}
          </div>
          <div className="mt-1 text-[11px] text-zinc-400">
            WACC {project.discountRateAnnual}%
          </div>
        </div>

        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
          <div className="text-xs font-medium text-zinc-500">
            <FinanceTerm termKey="tir" label="TIR / TIRM Anual" />
          </div>
          <div className="mt-2 text-xl font-semibold tabular-nums text-zinc-950">
            {formatPercent(evaluation.forecastIRRAnnual)}
          </div>
          <div className="mt-1 text-[11px] text-zinc-400 tabular-nums">
            TIRM: {formatPercent(evaluation.forecastMIRRAnnual)}
          </div>
        </div>

        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
          <div className="text-xs font-medium text-zinc-500">
            <FinanceTerm termKey="payback-simple" label="Payback" />
          </div>
          <div className="mt-2 text-xl font-semibold tabular-nums text-zinc-950">
            {formatMonths(evaluation.forecastSimplePayback)}
          </div>
          <div className="mt-1 text-[11px] text-zinc-400 tabular-nums">
            Desc.: {formatMonths(evaluation.forecastDiscountedPayback)}
          </div>
        </div>

        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
          <div className="text-xs font-medium text-zinc-500">
            <FinanceTerm termKey="capex" label="CAPEX / Flujo Neto" />
          </div>
          <div className="mt-2 text-xl font-semibold tabular-nums text-zinc-950">
            {formatCurrency(conv(evaluation.capexPlanned), activeCurrency, {
              compact: true,
            })}
          </div>
          <div className="mt-1 text-[11px] text-zinc-400 tabular-nums">
            Neto:{" "}
            {formatCurrency(conv(evaluation.forecastTotalNet), activeCurrency, {
              compact: true,
              signed: true,
            })}
          </div>
        </div>
      </section>

      <ExecutiveSummaryPanel
        project={project}
        evaluation={evaluation}
        displayCurrency={activeCurrency}
        exchangeRates={exchangeRates}
      />

      <ProjectCharts
        project={project}
        evaluation={evaluation}
        displayCurrency={activeCurrency}
        exchangeRates={exchangeRates}
      />

      <DetailedProjectionTable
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
  );
}

export default function SharedProjectPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-14 animate-pulse rounded-lg bg-[#FAFAFA]" />
          <div className="h-48 animate-pulse rounded-lg bg-[#FAFAFA]" />
        </div>
      }
    >
      <SharedProjectContent />
    </Suspense>
  );
}
