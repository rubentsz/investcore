"use client";

import React, { useMemo } from "react";
import type {
  CurrencyCode,
  ExchangeRates,
  InvestmentProject,
  ProjectEvaluation,
} from "@/types/investcore";
import {
  calculateAlternativeBenchmark,
  calculateDebtAmortization,
  calculateDetailedFinancialProjection,
  calculateFourLevelBreakEven,
  calculateImpactLevers,
  calculateProductMixSummary,
  evaluateCapTable,
  evaluateScenarios,
} from "@/lib/finance-engine";
import {
  COUNTRIES,
  convertAmount,
  formatCurrency,
  formatMonths,
  formatPercent,
} from "@/lib/currency";
import { TEMPLATE_CATALOG } from "@/lib/templates";

interface ProjectPdfReportProps {
  project: InvestmentProject;
  evaluation: ProjectEvaluation;
  displayCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
}

interface AssumptionItem {
  label: string;
  value: string;
}

function buildAssumptionsSummary(
  project: InvestmentProject,
  conv: (n: number) => number,
  currency: CurrencyCode
): AssumptionItem[] {
  const tp = project.templateParams;
  const items: AssumptionItem[] = [];
  const money = (v: unknown) =>
    formatCurrency(conv(Number(v ?? 0)), currency);
  const pct = (v: unknown, dec = 1) => `${Number(v ?? 0).toFixed(dec)}%`;

  if (project.templateType === "real_estate_dev") {
    const isBarter = tp.landPaymentMode === "barter_m2";
    const sellable = Number(tp.sellableAreaM2 ?? 0);
    const barterPct = Number(tp.landBarterPercent ?? 0);
    items.push(
      {
        label: "Modalidad Terreno",
        value: isBarter
          ? `Canje por m² (${barterPct.toFixed(1)}% cedido)`
          : "Pago Contado en Mes 0",
      },
      {
        label: isBarter ? "Gastos Iniciales / Permisos" : "Costo del Terreno",
        value: money(isBarter ? tp.landBarterUpfrontCost : tp.landCost),
      },
      {
        label: "Superficie Vendible",
        value: isBarter
          ? `${sellable.toLocaleString("es")} m² (${Math.round(sellable * (1 - barterPct / 100)).toLocaleString("es")} m² propios)`
          : `${sellable.toLocaleString("es")} m²`,
      },
      {
        label: "Costo Construcción / m²",
        value: money(tp.constructionCostPerM2),
      },
      {
        label: "Precio Venta / m²",
        value: money(tp.salePricePerM2),
      },
      {
        label: "Preventa / Comisión",
        value: `${pct(tp.presalePercent, 0)} preventa · ${pct(tp.commercialExpensePercent, 1)} com.`,
      },
      {
        label: "Curva de Desembolso",
        value:
          tp.disbursementCurve === "acelerada"
            ? "Acelerada"
            : tp.disbursementCurve === "uniforme"
              ? "Uniforme"
              : "Curva S",
      }
    );
  } else if (project.templateType === "rental_property") {
    items.push(
      { label: "Precio Adquisición", value: money(tp.acquisitionPrice) },
      { label: "Escritura y Reforma", value: money(tp.closingAndRenovation) },
      { label: "Alquiler Mensual Bruto", value: money(tp.monthlyRent) },
      { label: "Vacancia Anual Est.", value: pct(tp.annualVacancyPercent, 1) },
      { label: "OPEX Fijo Mensual", value: money(tp.monthlyOpex) },
      {
        label: "Apreciación Anual",
        value: `${pct(tp.annualAppreciationPercent, 1)}${Number(tp.includeExitSale ?? 1) === 1 ? " (c/venta residual)" : " (sin venta residual)"}`,
      }
    );
  } else if (project.templateType === "short_term_rental") {
    items.push(
      { label: "Precio Adquisición", value: money(tp.acquisitionPrice) },
      { label: "Cierre y Amoblamiento", value: money(tp.closingAndFurnishing) },
      { label: "Tarifa Noche (ADR)", value: money(tp.adrNightly) },
      { label: "Ocupación Promedio", value: pct(tp.occupancyPercent, 0) },
      { label: "Comisión Plataforma", value: pct(tp.platformFeePercent, 1) },
      { label: "OPEX Fijo Mensual", value: money(tp.monthlyFixedOpex) }
    );
  } else if (project.templateType === "fix_and_flip") {
    items.push(
      { label: "Precio Compra", value: money(tp.purchasePrice) },
      { label: "Gastos de Cierre", value: pct(tp.closingCostsPercent, 1) },
      { label: "Presupuesto Reforma", value: money(tp.renovationBudget) },
      { label: "Contingencia Reforma", value: pct(tp.contingencyPercent, 1) },
      { label: "Precio Venta Objetivo", value: money(tp.targetSalePrice) },
      {
        label: "Tenencia / Comisión Venta",
        value: `${money(tp.monthlyHoldingCosts)}/mes · ${pct(tp.sellingCommissionPercent, 1)}`,
      }
    );
  } else if (project.templateType === "operating_business") {
    const mixSummary =
      project.productMix && project.productMix.length > 0
        ? calculateProductMixSummary(project.productMix)
        : null;
    items.push(
      { label: "CAPEX Equipamiento", value: money(tp.initialCapex) },
      { label: "Capital de Trabajo", value: money(tp.workingCapital) },
      { label: "Ventas Mensuales Base", value: money(tp.initialMonthlyRevenue) },
      {
        label: "Crecimiento Mensual",
        value: pct(tp.monthlyGrowthPercent, 2),
      },
      {
        label: "Margen Bruto (Mix)",
        value: mixSummary
          ? `${mixSummary.weightedGrossMarginPercent.toFixed(1)}% (costo var. ${mixSummary.weightedVariableCostPercent.toFixed(1)}%)`
          : pct(100 - Number(tp.variableCostPercent ?? 45), 1),
      },
      {
        label: "OPEX Fijo Mensual",
        value: `${money(project.fixedMonthlyCosts ?? tp.fixedMonthlyOpex)}${project.adjustFixedCostsForInflation !== false ? " (ajusta c/inflación)" : " (fijo nominal)"}`,
      }
    );
    if ((project.commercialVariableCostPercent ?? 0) > 0) {
      items.push({
        label: "Gastos Var. Comerciales",
        value: pct(project.commercialVariableCostPercent, 1),
      });
    }
  } else if (project.templateType === "financial_investment") {
    items.push(
      { label: "Capital Inicial", value: money(tp.initialCapital) },
      { label: "Aporte Mensual", value: money(tp.monthlyContribution) },
      {
        label: "Rendimiento TEA Esperado",
        value: pct(tp.expectedAnnualTeaPercent, 2),
      },
      {
        label: "Modalidad de Pago",
        value:
          tp.payoutMode === "monthly_interest"
            ? "Cupón Mensual"
            : "Interés Compuesto al Vencimiento",
      }
    );
  }

  if (project.debtAmount && project.debtAmount > 0) {
    items.push({
      label: "Financiamiento Bancario",
      value: `${money(project.debtAmount)} · ${(project.loanRateAnnual ?? 0).toFixed(2)}% anual · ${project.loanTermMonths ?? 0}m${project.loanGraceMonths ? ` (${project.loanGraceMonths}m gracia)` : ""}`,
    });
  }

  return items;
}

/**
 * Pure vector SVG chart for crisp, print-proof rendering of monthly net cash flows,
 * cumulative balance, and available treasury cash (when leveraged).
 */
function PdfCashflowSvgChart({
  evaluation,
  hasDebt,
  conv,
  currency,
}: {
  evaluation: ProjectEvaluation;
  hasDebt: boolean;
  conv: (n: number) => number;
  currency: CurrencyCode;
}) {
  const periods = evaluation.periods;
  if (periods.length === 0) return null;

  const width = 680;
  const height = 215;
  const padL = 66;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const series = periods.map((p) => ({
    idx: p.periodIndex,
    label: p.periodIndex === 0 ? "M0" : `M${p.periodIndex}`,
    plannedNet: conv(p.plannedNet),
    forecastNet: conv(p.effectiveForecastNet),
    cum: conv(p.forecastCumulative),
    availCash: conv(p.availableCashBalance),
  }));

  const allVals = [0];
  for (const s of series) {
    allVals.push(s.plannedNet, s.forecastNet, s.cum);
    if (hasDebt) allVals.push(s.availCash);
  }
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const span = Math.max(1, rawMax - rawMin);
  const minY = rawMin - span * 0.08;
  const maxY = rawMax + span * 0.08;
  const yScale = (val: number) =>
    padT + ((maxY - val) / Math.max(1, maxY - minY)) * plotH;
  const zeroY = yScale(0);

  const count = series.length;
  const stepX = plotW / Math.max(1, count);
  const barW = Math.max(2, Math.min(12, stepX * 0.56));
  const xCenter = (i: number) => padL + stepX * (i + 0.5);

  const yTicks = 4;
  const tickValues = Array.from({ length: yTicks + 1 }, (_, i) => {
    return minY + ((maxY - minY) * i) / yTicks;
  });

  const cumPoints = series
    .map((s, i) => `${xCenter(i).toFixed(1)},${yScale(s.cum).toFixed(1)}`)
    .join(" ");

  const availPoints = hasDebt
    ? series
        .map(
          (s, i) => `${xCenter(i).toFixed(1)},${yScale(s.availCash).toFixed(1)}`
        )
        .join(" ")
    : "";

  const labelStep = Math.max(1, Math.ceil(count / 12));

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block"
        role="img"
        aria-label="Evolución de flujo neto mensual y acumulado"
      >
        {/* Horizontal gridlines + Y ticks */}
        {tickValues.map((tv, idx) => {
          const y = yScale(tv);
          return (
            <g key={idx}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="#E5E7EB"
                strokeWidth={0.75}
                strokeDasharray="2 2"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fill="#71717A"
                fontSize="8.5"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {formatCurrency(tv, currency, { compact: true })}
              </text>
            </g>
          );
        })}

        {/* Zero reference axis */}
        <line
          x1={padL}
          y1={zeroY}
          x2={width - padR}
          y2={zeroY}
          stroke="#9CA3AF"
          strokeWidth={1}
        />

        {/* Monthly forecast net bars */}
        {series.map((s, i) => {
          const yVal = yScale(s.forecastNet);
          const barTop = Math.min(zeroY, yVal);
          const barH = Math.max(1, Math.abs(yVal - zeroY));
          return (
            <rect
              key={s.idx}
              x={xCenter(i) - barW / 2}
              y={barTop}
              width={barW}
              height={barH}
              rx={1}
              fill={s.forecastNet >= 0 ? "#10B981" : "#F87171"}
              fillOpacity={0.78}
            />
          );
        })}

        {/* Cumulative net polyline */}
        <polyline
          fill="none"
          stroke="#2563EB"
          strokeWidth={1.8}
          strokeLinejoin="round"
          points={cumPoints}
        />

        {/* Available cash polyline (when debt is present) */}
        {hasDebt && (
          <polyline
            fill="none"
            stroke="#0284C7"
            strokeWidth={1.6}
            strokeDasharray="4 2.5"
            strokeLinejoin="round"
            points={availPoints}
          />
        )}

        {/* X axis labels */}
        {series.map((s, i) => {
          if (i !== 0 && i !== count - 1 && i % labelStep !== 0) return null;
          return (
            <text
              key={s.idx}
              x={xCenter(i)}
              y={height - 14}
              textAnchor="middle"
              fill="#71717A"
              fontSize="8"
            >
              {s.label}
            </text>
          );
        })}
      </svg>

      {/* Crisp horizontal legend */}
      <div className="mt-1 flex flex-wrap items-center justify-end gap-4 text-[9.5px] text-zinc-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2.5 rounded-[1px] bg-[#10B981]/80" />
          Flujo Neto Positivo
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2.5 rounded-[1px] bg-[#F87171]/80" />
          Flujo Neto Negativo
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3.5 bg-[#2563EB]" />
          Acumulado Inversor (FCFE)
        </span>
        {hasDebt && (
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3.5 border-t-2 border-dashed border-[#0284C7]" />
            Caja Disponible (Tesorería)
          </span>
        )}
      </div>
    </div>
  );
}

export function ProjectPdfReport({
  project,
  evaluation,
  displayCurrency,
  exchangeRates,
}: ProjectPdfReportProps) {
  const countryCfg = COUNTRIES[project.country];
  const templateMeta = TEMPLATE_CATALOG.find(
    (t) => t.type === project.templateType
  );
  const conv = (amount: number) =>
    convertAmount(amount, project.currency, displayCurrency, exchangeRates);

  const hasDebt = Boolean(project.debtAmount && project.debtAmount > 0);
  const operatingMonths = Math.max(1, evaluation.periods.length - 1);

  const projection = useMemo(
    () => calculateDetailedFinancialProjection(project, evaluation),
    [project, evaluation]
  );
  const scenarios = useMemo(() => evaluateScenarios(project), [project]);
  const levers = useMemo(
    () => calculateImpactLevers(project, evaluation),
    [project, evaluation]
  );
  const benchmark = useMemo(
    () => calculateAlternativeBenchmark(project, evaluation),
    [project, evaluation]
  );
  const breakEven = useMemo(
    () => calculateFourLevelBreakEven(project, evaluation),
    [project, evaluation]
  );
  const debtSchedule = useMemo(
    () =>
      hasDebt && project.debtAmount
        ? calculateDebtAmortization(
            project.debtAmount,
            project.loanRateAnnual ??
              Number(project.templateParams.annualLoanRate ?? 7.5),
            project.loanTermMonths ??
              Number(project.templateParams.loanTermMonths ?? 180),
            operatingMonths,
            project.loanGraceMonths ??
              Number(project.templateParams.loanGraceMonths ?? 0)
          )
        : null,
    [hasDebt, project, operatingMonths]
  );
  const capTableEval = useMemo(
    () =>
      project.capTable && project.capTable.partners.length > 0
        ? evaluateCapTable(project, evaluation)
        : null,
    [project, evaluation]
  );

  // Verdict logic (exact parity with ExecutiveSummaryPanel)
  const dscrHealthy = evaluation.dscrMin === null || evaluation.dscrMin >= 1.25;
  const irrBeatsWacc =
    evaluation.forecastIRRAnnual !== null &&
    evaluation.forecastIRRAnnual * 100 >= project.discountRateAnnual;

  const verdict: {
    status: "viable" | "caution" | "reject";
    badge: string;
    title: string;
    detail: string;
  } =
    evaluation.forecastNPV > 0 &&
    irrBeatsWacc &&
    dscrHealthy &&
    benchmark.outperformsBenchmark
      ? {
          status: "viable",
          badge: "VIABLE",
          title: "Proyecto Viable — Crea Valor sobre WACC y Benchmark",
          detail: `Genera un VAN de ${formatCurrency(conv(evaluation.forecastNPV), displayCurrency, { compact: true, signed: true })}, supera el costo de capital (${project.discountRateAnnual.toFixed(1)}%) y acumula ${formatCurrency(conv(benchmark.netAdvantage), displayCurrency, { compact: true, signed: true })} más que la alternativa pasiva al ${benchmark.benchmarkRateAnnual.toFixed(1)}%.`,
        }
      : evaluation.forecastNPV >= 0 || evaluation.forecastTotalNet > 0
        ? {
            status: "caution",
            badge: "SENSIBLE",
            title: "Viabilidad Sensible — Revisar Margen, Deuda o WACC",
            detail: !dscrHealthy
              ? `El DSCR mínimo (${evaluation.dscrMin?.toFixed(2)}x) está debajo del estándar bancario de 1,25x. Conviene ajustar deuda, plazo o meses de gracia.`
              : !benchmark.outperformsBenchmark
                ? `Aunque genera utilidad nominal positiva, la alternativa pasiva al ${benchmark.benchmarkRateAnnual.toFixed(1)}% termina con mayor patrimonio acumulado.`
                : `La rentabilidad está cerca del umbral de WACC (${project.discountRateAnnual.toFixed(1)}%). Revisar las palancas de mayor impacto antes de comprometer capital.`,
          }
        : {
            status: "reject",
            badge: "NO RECOMENDABLE",
            title: "No Recomendable con los Supuestos Actuales",
            detail: `Con el plan vigente el VAN es negativo (${formatCurrency(conv(evaluation.forecastNPV), displayCurrency, { compact: true })}) y no cubre el costo de capital exigido (${project.discountRateAnnual.toFixed(1)}%).`,
          };

  const assumptions = buildAssumptionsSummary(project, conv, displayCurrency);
  const totalLoanDisbursement = evaluation.periods.reduce(
    (sum, p) => sum + p.loanDisbursement,
    0
  );
  const finalAvailableCash =
    evaluation.periods.length > 0
      ? evaluation.periods[evaluation.periods.length - 1].availableCashBalance
      : 0;
  const maxAbsLever = Math.max(1, ...levers.map((l) => Math.abs(l.npvDelta)));
  const useCompactAnnual = projection.annualRows.length > 5;
  const annualCols = [...projection.annualRows, projection.totals];
  const hasDepreciation = annualCols.some(
    (c) => Math.abs(c.depreciation) > 0.01
  );
  const hasTaxes =
    evaluation.isAfterTax ||
    annualCols.some((c) => Math.abs(c.incomeTax) > 0.01);
  const hasEscrowRow =
    hasDebt &&
    annualCols.some((c) => Math.abs(c.remainingLoanEscrow) > 0.01);

  const formattedUpdatedDate = (() => {
    const d = new Date(project.updatedAt);
    if (Number.isNaN(d.getTime())) return project.startDate;
    return new Intl.DateTimeFormat("es", {
      year: "numeric",
      month: "short",
      day: "2-digit",
    }).format(d);
  })();

  const isBarter =
    project.templateType === "real_estate_dev" &&
    project.templateParams.landPaymentMode === "barter_m2";

  const showBreakEvenBox =
    project.templateType === "operating_business" ||
    project.templateType === "rental_property" ||
    project.templateType === "short_term_rental";

  return (
    <article className="bg-white text-zinc-950 font-sans text-[10.5px] leading-snug">
      {/* ================================================================= */}
      {/* PAGE 1: COVER HEADER, VERDICT, KPIs & MODEL ASSUMPTIONS           */}
      {/* ================================================================= */}
      <div className="space-y-4">
        {/* Institutional Letterhead */}
        <div className="flex items-start justify-between gap-4 border-b-2 border-zinc-900 pb-3">
          <div className="flex items-center gap-2.5">
            <svg
              width="28"
              height="28"
              viewBox="0 0 28 28"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="28" height="28" rx="6" fill="#09090B" />
              <path
                d="M7 19.5V14.5M12 19.5V11M17 19.5V13M22 19.5V8.5"
                stroke="#FFFFFF"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <circle cx="22" cy="8.5" r="2" fill="#2563EB" />
            </svg>
            <div>
              <div className="text-[13px] font-bold tracking-tight text-zinc-950">
                InvestCore
              </div>
              <div className="text-[9px] font-medium uppercase tracking-widest text-zinc-500">
                Reporte Ejecutivo de Evaluación Financiera
              </div>
            </div>
          </div>

          <div className="text-right text-[9.5px] text-zinc-600 space-y-0.5 tabular-nums">
            <div>
              <span className="text-zinc-400">Actualizado:</span>{" "}
              <strong className="font-semibold text-zinc-900">
                {formattedUpdatedDate}
              </strong>
            </div>
            <div>
              <span className="text-zinc-400">Moneda:</span>{" "}
              <strong className="font-semibold text-zinc-900">
                {displayCurrency}
              </strong>
              {displayCurrency !== project.currency && (
                <span className="text-zinc-500"> (base {project.currency})</span>
              )}{" "}
              · <span className="text-zinc-400">País:</span>{" "}
              <strong className="font-semibold text-zinc-900">
                {countryCfg.name}
              </strong>
            </div>
            <div>
              <span className="text-zinc-400">Régimen:</span>{" "}
              <strong className="font-semibold text-zinc-900">
                {evaluation.isAfterTax
                  ? `Después de Impuestos (${project.taxRateReference}%)`
                  : "Antes de Impuestos"}
              </strong>{" "}
              · <span className="text-zinc-400">Horizonte:</span>{" "}
              <strong className="font-semibold text-zinc-900">
                {operatingMonths} meses
              </strong>
            </div>
          </div>
        </div>

        {/* Project Title & Badges */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-zinc-100 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-zinc-700">
              {templateMeta?.title ?? project.templateType}
            </span>
            {isBarter && (
              <span className="rounded bg-indigo-50 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-indigo-700">
                Canje por m² ({Number(project.templateParams.landBarterPercent ?? 0).toFixed(0)}%)
              </span>
            )}
            {hasDebt && (
              <span className="rounded bg-sky-50 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#0284C7]">
                Apalancado {evaluation.ltv !== null ? `${formatPercent(evaluation.ltv)} LTV` : ""}
              </span>
            )}
            <span className="rounded bg-zinc-50 border border-zinc-200 px-2 py-0.5 text-[9px] font-medium text-zinc-600">
              Inicio {project.startDate} · {evaluation.closedPeriodsCount}/
              {evaluation.totalPeriodsCount} períodos cerrados
            </span>
          </div>
          <h1 className="text-[19px] font-bold tracking-tight text-zinc-950 leading-tight">
            {project.name}
          </h1>
          {project.description && (
            <p className="text-[10.5px] text-zinc-600 max-w-none leading-relaxed">
              {project.description}
            </p>
          )}
        </div>

        {/* Quantitative Verdict Banner */}
        <div
          className={`pdf-avoid-break rounded-md border px-3.5 py-2.5 flex items-start justify-between gap-3 ${
            verdict.status === "viable"
              ? "border-emerald-300 bg-emerald-50/70"
              : verdict.status === "caution"
                ? "border-amber-300 bg-amber-50/70"
                : "border-red-300 bg-red-50/70"
          }`}
        >
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span
                className={`rounded px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider text-white ${
                  verdict.status === "viable"
                    ? "bg-[#10B981]"
                    : verdict.status === "caution"
                      ? "bg-amber-600"
                      : "bg-[#EF4444]"
                }`}
              >
                {verdict.badge}
              </span>
              <span className="text-[11.5px] font-semibold text-zinc-950">
                {verdict.title}
              </span>
            </div>
            <p className="text-[10px] text-zinc-700 leading-relaxed">
              {verdict.detail}
            </p>
          </div>
        </div>

        {/* 4 Primary Comparative KPI Cards */}
        <div className="pdf-avoid-break grid grid-cols-4 gap-2.5">
          {/* KPI 1: CAPEX */}
          <div className="rounded-md border border-[#E5E7EB] bg-white p-3 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9.5px] font-semibold uppercase tracking-wide text-zinc-500">
                CAPEX Total
              </span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[8.5px] font-semibold tabular-nums ${
                  evaluation.capexExecutionPct > 100.05
                    ? "bg-red-50 text-[#EF4444]"
                    : "bg-zinc-100 text-zinc-700"
                }`}
              >
                {evaluation.capexExecutionPct.toFixed(1)}% ejec.
              </span>
            </div>
            <div className="mt-1.5">
              <div className="text-[14px] font-bold tabular-nums text-zinc-950">
                {formatCurrency(conv(evaluation.capexPlanned), displayCurrency)}
              </div>
              <div className="mt-0.5 text-[9.5px] text-zinc-500 tabular-nums">
                Ejecutado:{" "}
                <strong className="font-medium text-zinc-700">
                  {formatCurrency(conv(evaluation.capexActual), displayCurrency)}
                </strong>
              </div>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
              <div
                className={`h-full rounded-full ${
                  evaluation.capexExecutionPct > 100.05
                    ? "bg-[#EF4444]"
                    : "bg-[#2563EB]"
                }`}
                style={{
                  width: `${Math.min(100, Math.max(2, evaluation.capexExecutionPct))}%`,
                }}
              />
            </div>
          </div>

          {/* KPI 2: VAN */}
          <div className="rounded-md border border-[#E5E7EB] bg-white p-3 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9.5px] font-semibold uppercase tracking-wide text-zinc-500">
                {evaluation.isAfterTax ? "VAN (d/Imp.)" : "VAN Actualizado"}
              </span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[8.5px] font-semibold ${
                  evaluation.forecastNPV >= 0
                    ? "bg-emerald-50 text-[#10B981]"
                    : "bg-red-50 text-[#EF4444]"
                }`}
              >
                {evaluation.forecastNPV >= 0 ? "Crea valor" : "VAN < 0"}
              </span>
            </div>
            <div className="mt-1.5">
              <div
                className={`text-[14px] font-bold tabular-nums ${
                  evaluation.forecastNPV >= 0
                    ? "text-zinc-950"
                    : "text-[#EF4444]"
                }`}
              >
                {formatCurrency(conv(evaluation.forecastNPV), displayCurrency, {
                  signed: true,
                })}
              </div>
              <div className="mt-0.5 text-[9.5px] text-zinc-500 tabular-nums">
                Plan:{" "}
                <strong className="font-medium text-zinc-700">
                  {formatCurrency(conv(evaluation.baselineNPV), displayCurrency, {
                    signed: true,
                  })}
                </strong>
              </div>
            </div>
            <div className="mt-2 border-t border-zinc-100 pt-1 text-[9px] text-zinc-500 flex justify-between tabular-nums">
              <span>Payback / Desc.</span>
              <strong className="text-zinc-800">
                {formatMonths(evaluation.forecastSimplePayback)} (
                {formatMonths(evaluation.forecastDiscountedPayback)})
              </strong>
            </div>
          </div>

          {/* KPI 3: TIR & TIRM */}
          <div className="rounded-md border border-[#E5E7EB] bg-white p-3 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9.5px] font-semibold uppercase tracking-wide text-zinc-500">
                TIR Anual
              </span>
              <span className="text-[8.5px] font-medium text-zinc-500 tabular-nums">
                WACC {project.discountRateAnnual.toFixed(1)}%
              </span>
            </div>
            <div className="mt-1.5">
              <div
                className={`text-[14px] font-bold tabular-nums ${
                  irrBeatsWacc ? "text-[#10B981]" : "text-[#EF4444]"
                }`}
              >
                {formatPercent(evaluation.forecastIRRAnnual)}
              </div>
              <div className="mt-0.5 text-[9.5px] text-zinc-500 tabular-nums">
                Plan:{" "}
                <strong className="font-medium text-zinc-700">
                  {formatPercent(evaluation.baselineIRRAnnual)}
                </strong>
              </div>
            </div>
            <div className="mt-2 border-t border-zinc-100 pt-1 text-[9px] text-zinc-500 flex justify-between tabular-nums">
              <span>TIRM (MIRR)</span>
              <strong className="text-zinc-800">
                {formatPercent(evaluation.forecastMIRRAnnual)}
              </strong>
            </div>
          </div>

          {/* KPI 4: Flujo Neto Total */}
          <div className="rounded-md border border-[#E5E7EB] bg-white p-3 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9.5px] font-semibold uppercase tracking-wide text-zinc-500">
                Flujo Neto Total
              </span>
              <span className="text-[8.5px] font-medium text-zinc-500 tabular-nums">
                ROI {formatPercent(evaluation.forecastTotalROI)}
              </span>
            </div>
            <div className="mt-1.5">
              <div
                className={`text-[14px] font-bold tabular-nums ${
                  evaluation.forecastTotalNet >= 0
                    ? "text-[#10B981]"
                    : "text-[#EF4444]"
                }`}
              >
                {formatCurrency(
                  conv(evaluation.forecastTotalNet),
                  displayCurrency,
                  { signed: true }
                )}
              </div>
              <div className="mt-0.5 text-[9.5px] text-zinc-500 tabular-nums">
                Plan:{" "}
                <strong className="font-medium text-zinc-700">
                  {formatCurrency(
                    conv(evaluation.baselineTotalNet),
                    displayCurrency,
                    { signed: true }
                  )}
                </strong>
              </div>
            </div>
            <div className="mt-2 border-t border-zinc-100 pt-1 text-[9px] text-zinc-500 flex justify-between tabular-nums">
              <span>
                {evaluation.executedPeriodsCount > 0
                  ? "Desvío a la fecha"
                  : "ROI Anualizado"}
              </span>
              <strong
                className={
                  evaluation.executedPeriodsCount > 0
                    ? evaluation.toDateVariance >= 0
                      ? "text-[#10B981]"
                      : "text-[#EF4444]"
                    : "text-zinc-800"
                }
              >
                {evaluation.executedPeriodsCount > 0
                  ? formatCurrency(
                      conv(evaluation.toDateVariance),
                      displayCurrency,
                      { signed: true, compact: true }
                    )
                  : formatPercent(evaluation.forecastAnnualizedROI)}
              </strong>
            </div>
          </div>
        </div>

        {/* Secondary Quantitative Strip */}
        <div className="pdf-avoid-break rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5 grid grid-cols-5 gap-3">
          <div>
            <div className="text-[8.5px] font-semibold uppercase tracking-wide text-zinc-500">
              Rend. Real (vs. Infl.)
            </div>
            <div className="text-[11.5px] font-semibold tabular-nums text-zinc-900">
              {formatPercent(evaluation.realAnnualReturn)}
            </div>
            <div className="text-[8.5px] text-zinc-400">
              Inflación ref.: {project.inflationRateAnnual}%
            </div>
          </div>

          {hasDebt && (
            <div>
              <div className="text-[8.5px] font-semibold uppercase tracking-wide text-zinc-500">
                TIR Sin Deuda
              </div>
              <div className="text-[11.5px] font-semibold tabular-nums text-zinc-900">
                {formatPercent(evaluation.unleveredIRRAnnual)}
              </div>
              <div className="text-[8.5px] text-zinc-400 tabular-nums">
                VAN{" "}
                {formatCurrency(
                  conv(evaluation.unleveredNPV ?? 0),
                  displayCurrency,
                  { compact: true, signed: true }
                )}
              </div>
            </div>
          )}

          {evaluation.dscrMin !== null && (
            <div>
              <div className="text-[8.5px] font-semibold uppercase tracking-wide text-zinc-500">
                DSCR Bancario
              </div>
              <div
                className={`text-[11.5px] font-semibold tabular-nums ${
                  evaluation.dscrMin >= 1.25
                    ? "text-[#10B981]"
                    : "text-[#EF4444]"
                }`}
              >
                {evaluation.dscrMin.toFixed(2)}x mín.
              </div>
              <div className="text-[8.5px] text-zinc-400 tabular-nums">
                Prom. {evaluation.dscrAvg?.toFixed(2) ?? "—"}x
              </div>
            </div>
          )}

          {evaluation.noiAnnual !== null && (
            <div>
              <div className="text-[8.5px] font-semibold uppercase tracking-wide text-zinc-500">
                NOI Anual / Cap Rate
              </div>
              <div className="text-[11.5px] font-semibold tabular-nums text-zinc-900">
                {formatCurrency(conv(evaluation.noiAnnual), displayCurrency, {
                  compact: true,
                })}
              </div>
              <div className="text-[8.5px] text-zinc-400 tabular-nums">
                Cap Rate {formatPercent(evaluation.capRate)}
              </div>
            </div>
          )}

          {evaluation.cashOnCash !== null && (
            <div>
              <div className="text-[8.5px] font-semibold uppercase tracking-wide text-zinc-500">
                Cash-on-Cash
              </div>
              <div className="text-[11.5px] font-semibold tabular-nums text-zinc-900">
                {formatPercent(evaluation.cashOnCash)}
              </div>
              <div className="text-[8.5px] text-zinc-400">Sobre capital propio</div>
            </div>
          )}

          {evaluation.breakEvenMonthlyRevenue !== null && (
            <div>
              <div className="text-[8.5px] font-semibold uppercase tracking-wide text-zinc-500">
                Punto Equilibrio
              </div>
              <div className="text-[11.5px] font-semibold tabular-nums text-zinc-900">
                {formatCurrency(
                  conv(evaluation.breakEvenMonthlyRevenue),
                  displayCurrency
                )}
              </div>
              <div className="text-[8.5px] text-zinc-400">Venta mensual mín.</div>
            </div>
          )}

          {hasDebt && (
            <div>
              <div className="text-[8.5px] font-semibold uppercase tracking-wide text-zinc-500">
                Caja Final Tesorería
              </div>
              <div className="text-[11.5px] font-semibold tabular-nums text-[#0284C7]">
                {formatCurrency(conv(finalAvailableCash), displayCurrency, {
                  compact: true,
                  signed: finalAvailableCash < 0,
                })}
              </div>
              <div className="text-[8.5px] text-zinc-400">
                Préstamo {formatCurrency(conv(totalLoanDisbursement), displayCurrency, { compact: true })}
              </div>
            </div>
          )}

          {evaluation.isAfterTax && (
            <div>
              <div className="text-[8.5px] font-semibold uppercase tracking-wide text-zinc-500">
                Impuesto Est. Total
              </div>
              <div className="text-[11.5px] font-semibold tabular-nums text-[#EF4444]">
                {formatCurrency(
                  conv(evaluation.forecastTotalTax),
                  displayCurrency,
                  { compact: true }
                )}
              </div>
              <div className="text-[8.5px] text-zinc-400">
                Tasa {project.taxRateReference}%
              </div>
            </div>
          )}
        </div>

        {/* Model Assumptions Specification Box */}
        <div className="pdf-avoid-break rounded-md border border-[#E5E7EB] bg-white">
          <div className="border-b border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2 flex items-center justify-between">
            <h2 className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-800">
              1. Parámetros y Supuestos del Modelo
            </h2>
            <span className="text-[9px] text-zinc-500 tabular-nums">
              WACC {project.discountRateAnnual}% · Inflación{" "}
              {project.inflationRateAnnual}% · Benchmark{" "}
              {benchmark.benchmarkRateAnnual.toFixed(1)}%
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 px-3.5 py-2.5">
            {assumptions.map((item) => (
              <div
                key={item.label}
                className="flex items-baseline justify-between gap-2 border-b border-zinc-100 pb-1 text-[10px]"
              >
                <span className="text-zinc-500">{item.label}</span>
                <span className="font-medium text-zinc-900 tabular-nums text-right">
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* PAGE 2: VECTOR CHART, SCENARIOS, LEVERS, BENCHMARK & STRUCTURE    */}
      {/* ================================================================= */}
      <div className="pdf-page-break space-y-4">
        {/* Vector Cashflow Chart */}
        <div className="pdf-avoid-break rounded-md border border-[#E5E7EB] bg-white p-3.5">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-800">
              2. Curva de Flujo de Caja Mensual y Acumulado ({displayCurrency})
            </h2>
            <span className="text-[9px] text-zinc-500 tabular-nums">
              Horizonte Mes 0 – Mes {operatingMonths}
            </span>
          </div>
          <PdfCashflowSvgChart
            evaluation={evaluation}
            hasDebt={hasDebt}
            conv={conv}
            currency={displayCurrency}
          />
        </div>

        {/* Scenario Analysis Table */}
        <div className="pdf-avoid-break rounded-md border border-[#E5E7EB] bg-white overflow-hidden">
          <div className="border-b border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2">
            <h2 className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-800">
              3. Análisis de Escenarios (Estrés sobre Períodos Abiertos)
            </h2>
          </div>
          <table className="w-full text-[9.5px]">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-zinc-50/70 text-[8.5px] uppercase tracking-wider text-zinc-500">
                <th className="px-3 py-1.5 text-left font-semibold">Escenario</th>
                <th className="px-2.5 py-1.5 text-left font-semibold">Supuesto</th>
                <th className="px-2.5 py-1.5 text-right font-semibold">VAN</th>
                <th className="px-2.5 py-1.5 text-right font-semibold">TIR Anual</th>
                <th className="px-2.5 py-1.5 text-right font-semibold">Payback</th>
                <th className="px-2.5 py-1.5 text-right font-semibold">ROI Total</th>
                <th className="px-3 py-1.5 text-right font-semibold">Flujo Neto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {scenarios.map((sc) => {
                const isBase = sc.key === "base";
                return (
                  <tr
                    key={sc.key}
                    className={isBase ? "bg-blue-50/35 font-semibold" : ""}
                  >
                    <td className="px-3 py-1.5 text-zinc-900">{sc.label}</td>
                    <td className="px-2.5 py-1.5 text-zinc-500 font-normal">
                      {sc.description}
                    </td>
                    <td
                      className={`px-2.5 py-1.5 text-right tabular-nums ${
                        sc.npv >= 0 ? "text-zinc-900" : "text-[#EF4444]"
                      }`}
                    >
                      {formatCurrency(conv(sc.npv), displayCurrency, {
                        signed: true,
                      })}
                    </td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums text-zinc-800">
                      {formatPercent(sc.irrAnnual)}
                    </td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums text-zinc-700">
                      {formatMonths(sc.simplePayback)}
                    </td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums text-zinc-700">
                      {formatPercent(sc.totalROI)}
                    </td>
                    <td
                      className={`px-3 py-1.5 text-right tabular-nums ${
                        sc.totalNet >= 0 ? "text-[#10B981]" : "text-[#EF4444]"
                      }`}
                    >
                      {formatCurrency(conv(sc.totalNet), displayCurrency, {
                        signed: true,
                      })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Impact Levers + Benchmark Side-by-Side */}
        <div className="pdf-avoid-break grid grid-cols-12 gap-3">
          {/* Impact Levers */}
          <div className="col-span-7 rounded-md border border-[#E5E7EB] bg-white p-3 space-y-2">
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-800 border-b border-zinc-100 pb-1.5">
              4. Palancas de Mayor Impacto en VAN
            </h3>
            <div className="space-y-2">
              {levers.map((lever, idx) => {
                const barWidth = Math.max(
                  8,
                  (Math.abs(lever.npvDelta) / maxAbsLever) * 100
                );
                const pos = lever.npvDelta >= 0;
                const irrPts =
                  lever.irrDeltaPts !== null ? lever.irrDeltaPts * 100 : null;
                return (
                  <div key={lever.id} className="space-y-0.5">
                    <div className="flex items-center justify-between text-[9.5px]">
                      <span className="font-medium text-zinc-800">
                        <span className="text-zinc-400 mr-1">#{idx + 1}</span>
                        {lever.label}
                      </span>
                      <span
                        className={`font-semibold tabular-nums ${
                          pos ? "text-[#10B981]" : "text-[#EF4444]"
                        }`}
                      >
                        {formatCurrency(conv(lever.npvDelta), displayCurrency, {
                          compact: true,
                          signed: true,
                        })}
                        {irrPts !== null && Math.abs(irrPts) >= 0.05 && (
                          <span className="ml-1.5 text-[8.5px] font-normal text-zinc-500">
                            ({irrPts >= 0 ? "+" : ""}
                            {irrPts.toFixed(1)} pp)
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-zinc-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          pos ? "bg-[#10B981]" : "bg-[#EF4444]"
                        }`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Benchmark & Break-Even Summary */}
          <div className="col-span-5 rounded-md border border-[#E5E7EB] bg-white p-3 flex flex-col justify-between space-y-2">
            <div>
              <h3 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-800 border-b border-zinc-100 pb-1.5">
                5. Comparativa vs. Alternativa Pasiva
              </h3>
              <div className="mt-2 space-y-1.5 text-[9.5px]">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Patrimonio Final Proyecto</span>
                  <strong className="tabular-nums text-zinc-950">
                    {formatCurrency(
                      conv(benchmark.projectFinalWealth),
                      displayCurrency
                    )}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">
                    Alternativa ({benchmark.benchmarkRateAnnual.toFixed(1)}% anual)
                  </span>
                  <strong className="tabular-nums text-zinc-700">
                    {formatCurrency(
                      conv(benchmark.benchmarkFinalWealth),
                      displayCurrency
                    )}
                  </strong>
                </div>
                <div className="flex justify-between border-t border-zinc-100 pt-1.5">
                  <span className="font-semibold text-zinc-700">Ventaja Neta</span>
                  <strong
                    className={`tabular-nums ${
                      benchmark.outperformsBenchmark
                        ? "text-[#10B981]"
                        : "text-[#EF4444]"
                    }`}
                  >
                    {formatCurrency(
                      conv(benchmark.netAdvantage),
                      displayCurrency,
                      { signed: true }
                    )}
                  </strong>
                </div>
              </div>
            </div>

            {showBreakEvenBox && (
              <div className="border-t border-zinc-200 pt-2 space-y-1 text-[9px]">
                <div className="font-semibold uppercase tracking-wide text-zinc-600">
                  Equilibrio Mensual (4 Niveles)
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-zinc-500">PE Operativo:</span>
                    <span className="font-medium">
                      {breakEven.peOperativo !== null
                        ? formatCurrency(conv(breakEven.peOperativo), displayCurrency, { compact: true })
                        : "—"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">PE Contable:</span>
                    <span className="font-medium">
                      {breakEven.peContable !== null
                        ? formatCurrency(conv(breakEven.peContable), displayCurrency, { compact: true })
                        : "—"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">PE Caja/Deuda:</span>
                    <span className="font-medium">
                      {breakEven.peCajaDeuda !== null
                        ? formatCurrency(conv(breakEven.peCajaDeuda), displayCurrency, { compact: true })
                        : "—"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">PE Inversión:</span>
                    <span className="font-medium">
                      {breakEven.peInversion !== null
                        ? formatCurrency(conv(breakEven.peInversion), displayCurrency, { compact: true })
                        : "—"}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Debt Summary & Cap Table (when configured) */}
        {(debtSchedule || capTableEval) && (
          <div className="pdf-avoid-break grid grid-cols-1 gap-3">
            {debtSchedule && (
              <div className="rounded-md border border-[#E5E7EB] bg-white p-3">
                <h3 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-800 border-b border-zinc-100 pb-1.5 mb-2">
                  Resumen de Financiamiento Bancario (Sistema Francés)
                </h3>
                <div className="grid grid-cols-5 gap-2 text-[9.5px] tabular-nums">
                  <div>
                    <div className="text-[8.5px] text-zinc-500">Capital Financiado</div>
                    <div className="font-semibold text-zinc-950">
                      {formatCurrency(conv(debtSchedule.principalAmount), displayCurrency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[8.5px] text-zinc-500">Tasa / Plazo / Gracia</div>
                    <div className="font-semibold text-zinc-900">
                      {debtSchedule.annualRatePercent.toFixed(2)}% · {debtSchedule.termMonths}m
                      {debtSchedule.graceMonths > 0 ? ` (${debtSchedule.graceMonths}m gr.)` : ""}
                    </div>
                  </div>
                  <div>
                    <div className="text-[8.5px] text-zinc-500">Cuota Mensual</div>
                    <div className="font-semibold text-zinc-900">
                      {formatCurrency(conv(debtSchedule.monthlyPayment), displayCurrency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[8.5px] text-zinc-500">Intereses Totales</div>
                    <div className="font-semibold text-[#EF4444]">
                      {formatCurrency(conv(debtSchedule.totalInterest), displayCurrency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[8.5px] text-zinc-500">Saldo al Horizonte</div>
                    <div className="font-semibold text-zinc-900">
                      {formatCurrency(
                        conv(debtSchedule.remainingBalanceAtHorizon),
                        displayCurrency
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {capTableEval && (
              <div className="rounded-md border border-[#E5E7EB] bg-white overflow-hidden">
                <div className="border-b border-[#E5E7EB] bg-[#FAFAFA] px-3 py-1.5 flex items-center justify-between">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-800">
                    Distribución de Socios (Cap Table ·{" "}
                    {capTableEval.mode === "waterfall"
                      ? `Waterfall Pref ${project.capTable?.preferredReturnAnnual ?? 8}% / Promote ${project.capTable?.gpPromotePercent ?? 20}%`
                      : "Pro-Rata"}
                    )
                  </h3>
                </div>
                <table className="w-full text-[9.5px]">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-zinc-50/70 text-[8.5px] uppercase text-zinc-500">
                      <th className="px-3 py-1 text-left">Socio</th>
                      <th className="px-2 py-1 text-center">Rol</th>
                      <th className="px-2 py-1 text-right">Capital %</th>
                      <th className="px-2 py-1 text-right">Aporte</th>
                      <th className="px-2 py-1 text-right">Distribuido</th>
                      <th className="px-2 py-1 text-right">Ganancia Neta</th>
                      <th className="px-2 py-1 text-right">MOIC</th>
                      <th className="px-3 py-1 text-right">TIR Socio</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 tabular-nums">
                    {capTableEval.partners.map((pt) => (
                      <tr key={pt.partnerId}>
                        <td className="px-3 py-1 font-medium text-zinc-900">
                          {pt.name}
                        </td>
                        <td className="px-2 py-1 text-center text-zinc-500">
                          {pt.role}
                        </td>
                        <td className="px-2 py-1 text-right">
                          {pt.capitalSharePercent.toFixed(1)}%
                        </td>
                        <td className="px-2 py-1 text-right text-zinc-700">
                          {formatCurrency(conv(pt.capitalContributed), displayCurrency)}
                        </td>
                        <td className="px-2 py-1 text-right text-zinc-900">
                          {formatCurrency(conv(pt.totalDistributed), displayCurrency)}
                        </td>
                        <td
                          className={`px-2 py-1 text-right font-medium ${
                            pt.netProfit >= 0 ? "text-[#10B981]" : "text-[#EF4444]"
                          }`}
                        >
                          {formatCurrency(conv(pt.netProfit), displayCurrency, {
                            signed: true,
                          })}
                        </td>
                        <td className="px-2 py-1 text-right">
                          {pt.moic !== null ? `${pt.moic.toFixed(2)}x` : "—"}
                        </td>
                        <td className="px-3 py-1 text-right font-medium">
                          {formatPercent(pt.irrAnnual)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* PAGE 3: DETAILED FINANCIAL PROJECTION (ANNUAL P&L + CASH FLOW)    */}
      {/* ================================================================= */}
      <div className="pdf-page-break space-y-3">
        <div className="flex items-baseline justify-between border-b border-zinc-900 pb-1.5">
          <h2 className="text-[11.5px] font-bold uppercase tracking-wider text-zinc-950">
            6. Proyección Financiera Detallada — Estado de Resultados y Flujo de Caja
          </h2>
          <span className="text-[9px] text-zinc-500">
            Cifras en {displayCurrency}
            {useCompactAnnual ? " (formato compacto)" : ""} · Reconciliado 100% con FCFE
          </span>
        </div>

        <table className="w-full border border-[#E5E7EB] text-[9px] tabular-nums">
          <thead>
            <tr className="border-b border-[#E5E7EB] bg-[#FAFAFA] text-[8.5px] font-semibold uppercase tracking-wide text-zinc-600">
              <th className="px-2.5 py-1.5 text-left">Concepto</th>
              {annualCols.map((col, idx) => (
                <th
                  key={col.key}
                  className={`px-2 py-1.5 text-right whitespace-nowrap ${
                    idx === annualCols.length - 1
                      ? "bg-zinc-100/80 text-zinc-950"
                      : ""
                  }`}
                >
                  {col.shortLabel}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {[
              {
                label: "Ingresos / Ventas Brutas",
                values: annualCols.map((c) => c.revenue),
                bold: true,
              },
              ...(projection.hasVariableCosts
                ? [
                    {
                      label: "(-) Costo de Ventas / Comisiones",
                      values: annualCols.map((c) => -c.variableCosts),
                      muted: true,
                    },
                    {
                      label: "Margen Bruto",
                      values: annualCols.map((c) => c.grossMargin),
                      subtotal: true,
                    },
                  ]
                : []),
              ...(projection.hasCommercialVariableCosts
                ? [
                    {
                      label: "(-) Gastos Variables Comerciales",
                      values: annualCols.map((c) => -c.commercialVariableCosts),
                      muted: true,
                    },
                    {
                      label: "Margen de Contribución Neto",
                      values: annualCols.map((c) => c.contributionMargin),
                      subtotal: true,
                    },
                  ]
                : []),
              {
                label: "(-) Gastos Fijos Operativos (OPEX)",
                values: annualCols.map((c) => -c.fixedOpex),
                muted: true,
              },
              {
                label: "EBITDA (Flujo Operativo)",
                values: annualCols.map((c) => c.ebitda),
                bold: true,
                subtotal: true,
              },
              ...(hasDepreciation
                ? [
                    {
                      label: "(-) Depreciación Referencial",
                      values: annualCols.map((c) => -c.depreciation),
                      muted: true,
                    },
                  ]
                : []),
              ...(projection.hasDebt
                ? [
                    {
                      label: "(-) Intereses de Deuda",
                      values: annualCols.map((c) => -c.debtInterest),
                      muted: true,
                    },
                  ]
                : []),
              ...(hasTaxes
                ? [
                    {
                      label: "(-) Impuesto a la Renta Est.",
                      values: annualCols.map((c) => -c.incomeTax),
                      muted: true,
                    },
                  ]
                : []),
              {
                label: "Utilidad Neta Contable",
                values: annualCols.map((c) => c.netIncome),
                bold: true,
              },
              ...(hasDepreciation
                ? [
                    {
                      label: "(+) Depreciación (No Erogable)",
                      values: annualCols.map((c) => c.depreciation),
                      muted: true,
                    },
                  ]
                : []),
              {
                label: "(-) Inversión en Activos (CAPEX)",
                values: annualCols.map((c) => -c.capex),
                muted: true,
              },
              ...(projection.hasDebt
                ? [
                    {
                      label: "(+) Desembolso de Préstamo",
                      values: annualCols.map((c) => c.loanDisbursement),
                      accentSky: true,
                    },
                    {
                      label: "(-) Amortización de Capital",
                      values: annualCols.map((c) => -c.debtPrincipal),
                      muted: true,
                    },
                  ]
                : []),
              {
                label: "Flujo de Caja Libre Inversor (FCFE)",
                values: annualCols.map((c) => c.freeCashFlowEquity),
                highlight: true,
              },
              {
                label: "Flujo Acumulado del Inversor",
                values: annualCols.map((c) => c.cumulativeCashFlow),
                bold: true,
              },
              ...(hasEscrowRow
                ? [
                    {
                      label: "Saldo Remanente del Préstamo (Sin Gastar)",
                      values: annualCols.map((c) => c.remainingLoanEscrow),
                      accentIndigo: true,
                    },
                  ]
                : []),
              ...(projection.hasDebt
                ? [
                    {
                      label: "Efectivo Disponible en Caja (Tesorería)",
                      values: annualCols.map((c) => c.availableCashBalance),
                      accentSky: true,
                      bold: true,
                    },
                  ]
                : []),
            ].map((row) => (
              <tr
                key={row.label}
                className={
                  row.highlight
                    ? "bg-blue-50/60 font-bold text-zinc-950 border-t border-b border-blue-200"
                    : row.subtotal
                      ? "bg-[#FAFAFA] font-semibold text-zinc-900"
                      : row.bold
                        ? "font-semibold text-zinc-900"
                        : "text-zinc-600"
                }
              >
                <td className="px-2.5 py-1.5 text-left whitespace-nowrap">
                  {row.label}
                </td>
                {row.values.map((val, idx) => (
                  <td
                    key={idx}
                    className={`px-2 py-1.5 text-right whitespace-nowrap ${
                      idx === row.values.length - 1 ? "bg-zinc-50/70 font-semibold" : ""
                    } ${
                      row.accentSky && val > 0.01
                        ? "text-[#0284C7]"
                        : row.accentIndigo && val > 0.01
                          ? "text-indigo-600"
                          : row.highlight
                            ? val >= 0
                              ? "text-[#10B981]"
                              : "text-[#EF4444]"
                            : val < -0.01 && !row.muted
                              ? "text-[#EF4444]"
                              : ""
                    }`}
                  >
                    {Math.abs(val) < 0.01
                      ? "—"
                      : formatCurrency(conv(val), displayCurrency, {
                          compact: useCompactAnnual,
                          signed: row.highlight || row.label.includes("Acumulado"),
                        })}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ================================================================= */}
      {/* PAGE 4+: MASTER PERIOD-BY-PERIOD EXECUTION SCHEDULE               */}
      {/* ================================================================= */}
      <div className="pdf-page-break space-y-3">
        <div className="flex items-baseline justify-between border-b border-zinc-900 pb-1.5">
          <h2 className="text-[11.5px] font-bold uppercase tracking-wider text-zinc-950">
            7. Tabla Maestra de Ejecución Período a Período
          </h2>
          <span className="text-[9px] text-zinc-500">
            {hasDebt
              ? "Ingresos Op. + Ingreso Préstamo − Egresos (100% gasto real) = Flujo Neto (Equity)"
              : `Planificado vs. Real en ${displayCurrency}`}
          </span>
        </div>

        <table className="w-full border border-[#E5E7EB] text-[8.5px] tabular-nums">
          <thead>
            <tr className="border-b border-[#E5E7EB] bg-[#FAFAFA] text-[8px] font-semibold uppercase tracking-wide text-zinc-600">
              <th className="px-2 py-1.5 text-left">Período</th>
              <th className="px-1.5 py-1.5 text-right">
                {hasDebt ? "Ing. Op. Plan" : "Ing. Plan"}
              </th>
              <th className="px-1.5 py-1.5 text-right">
                {hasDebt ? "Ing. Op. Real" : "Ing. Real"}
              </th>
              {hasDebt && (
                <th className="px-1.5 py-1.5 text-right text-[#0284C7]">
                  Ing. Préstamo
                </th>
              )}
              <th className="px-1.5 py-1.5 text-right">Egr. Plan</th>
              <th className="px-1.5 py-1.5 text-right">Egr. Real</th>
              <th className="px-1.5 py-1.5 text-right">Neto Plan</th>
              <th className="px-1.5 py-1.5 text-right">Neto Real</th>
              {hasDebt && (
                <th className="px-1.5 py-1.5 text-right text-[#0284C7]">
                  Caja Disp.
                </th>
              )}
              <th className="px-1.5 py-1.5 text-right">Desvío</th>
              <th className="px-1.5 py-1.5 text-center">Est.</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {evaluation.periods.map((row) => (
              <tr
                key={row.periodId}
                className={row.status === "closed" ? "bg-[#FAFAFA]" : "bg-white"}
              >
                <td className="px-2 py-1 font-medium text-zinc-900 whitespace-nowrap">
                  {row.label}
                  {row.isCapex && (
                    <span className="ml-1 text-[7px] font-semibold uppercase text-zinc-400">
                      CAPEX
                    </span>
                  )}
                </td>
                <td className="px-1.5 py-1 text-right text-zinc-600 whitespace-nowrap">
                  {formatCurrency(conv(row.plannedInflow), displayCurrency)}
                </td>
                <td className="px-1.5 py-1 text-right text-zinc-900 whitespace-nowrap">
                  {row.actualInflow !== null
                    ? formatCurrency(conv(row.actualInflow), displayCurrency)
                    : "—"}
                </td>
                {hasDebt && (
                  <td className="px-1.5 py-1 text-right text-[#0284C7] font-medium whitespace-nowrap">
                    {row.loanDisbursement > 0.01
                      ? formatCurrency(
                          conv(row.loanDisbursement),
                          displayCurrency,
                          { signed: true }
                        )
                      : "—"}
                  </td>
                )}
                <td className="px-1.5 py-1 text-right text-zinc-600 whitespace-nowrap">
                  <div>
                    {formatCurrency(
                      conv(row.totalPlannedOutflow),
                      displayCurrency
                    )}
                  </div>
                  {hasDebt && row.loanFundedOutflow > 0.01 && (
                    <div className="text-[7px] text-indigo-600/80">
                      {row.periodIndex === 0
                        ? row.plannedOutflow <= 0.01
                          ? "100% préstamo"
                          : `Prést. ${formatCurrency(conv(row.loanFundedOutflow), displayCurrency, { compact: true })}`
                        : `Escrow ${formatCurrency(conv(row.escrowCapexUsed), displayCurrency, { compact: true })}`}
                    </div>
                  )}
                </td>
                <td className="px-1.5 py-1 text-right text-zinc-900 whitespace-nowrap">
                  {row.totalActualOutflow !== null
                    ? formatCurrency(
                        conv(row.totalActualOutflow),
                        displayCurrency
                      )
                    : "—"}
                </td>
                <td className="px-1.5 py-1 text-right text-zinc-700 whitespace-nowrap">
                  {formatCurrency(conv(row.plannedNet), displayCurrency, {
                    signed: true,
                  })}
                </td>
                <td className="px-1.5 py-1 text-right font-medium text-zinc-950 whitespace-nowrap">
                  {row.actualNet !== null
                    ? formatCurrency(conv(row.actualNet), displayCurrency, {
                        signed: true,
                      })
                    : "—"}
                </td>
                {hasDebt && (
                  <td
                    className={`px-1.5 py-1 text-right font-medium whitespace-nowrap ${
                      row.availableCashBalance >= 0
                        ? "text-[#0284C7]"
                        : "text-[#EF4444]"
                    }`}
                  >
                    {formatCurrency(
                      conv(row.availableCashBalance),
                      displayCurrency,
                      { signed: row.availableCashBalance < 0 }
                    )}
                  </td>
                )}
                <td
                  className={`px-1.5 py-1 text-right whitespace-nowrap ${
                    row.varianceAmount === null
                      ? "text-zinc-300"
                      : row.varianceAmount >= 0
                        ? "text-[#10B981]"
                        : "text-[#EF4444]"
                  }`}
                >
                  {row.varianceAmount !== null
                    ? formatCurrency(
                        conv(row.varianceAmount),
                        displayCurrency,
                        { signed: true, compact: true }
                      )
                    : "—"}
                </td>
                <td className="px-1.5 py-1 text-center text-[7.5px] text-zinc-500">
                  {row.status === "closed" ? "Cerr." : "Ab."}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-zinc-300 bg-[#FAFAFA] font-bold text-zinc-950">
              <td className="px-2 py-1.5">
                Total ({evaluation.totalPeriodsCount})
              </td>
              <td className="px-1.5 py-1.5 text-right whitespace-nowrap">
                {formatCurrency(
                  conv(evaluation.baselineTotalInflow),
                  displayCurrency
                )}
              </td>
              <td className="px-1.5 py-1.5 text-right text-[#2563EB] whitespace-nowrap">
                {formatCurrency(
                  conv(evaluation.forecastTotalInflow),
                  displayCurrency
                )}
              </td>
              {hasDebt && (
                <td className="px-1.5 py-1.5 text-right text-[#0284C7] whitespace-nowrap">
                  {formatCurrency(
                    conv(totalLoanDisbursement),
                    displayCurrency,
                    { signed: true }
                  )}
                </td>
              )}
              <td className="px-1.5 py-1.5 text-right whitespace-nowrap">
                {formatCurrency(
                  conv(evaluation.baselineTotalProjectOutflow),
                  displayCurrency
                )}
              </td>
              <td className="px-1.5 py-1.5 text-right text-[#2563EB] whitespace-nowrap">
                {formatCurrency(
                  conv(evaluation.forecastTotalProjectOutflow),
                  displayCurrency
                )}
              </td>
              <td className="px-1.5 py-1.5 text-right whitespace-nowrap">
                {formatCurrency(
                  conv(evaluation.baselineTotalNet),
                  displayCurrency,
                  { signed: true }
                )}
              </td>
              <td className="px-1.5 py-1.5 text-right whitespace-nowrap">
                {formatCurrency(
                  conv(evaluation.forecastTotalNet),
                  displayCurrency,
                  { signed: true }
                )}
              </td>
              {hasDebt && (
                <td className="px-1.5 py-1.5 text-right text-[#0284C7] whitespace-nowrap">
                  {formatCurrency(conv(finalAvailableCash), displayCurrency, {
                    signed: finalAvailableCash < 0,
                  })}
                </td>
              )}
              <td
                className={`px-1.5 py-1.5 text-right whitespace-nowrap ${
                  evaluation.forecastTotalNet - evaluation.baselineTotalNet >= 0
                    ? "text-[#10B981]"
                    : "text-[#EF4444]"
                }`}
              >
                {formatCurrency(
                  conv(
                    evaluation.forecastTotalNet - evaluation.baselineTotalNet
                  ),
                  displayCurrency,
                  { signed: true, compact: true }
                )}
              </td>
              <td className="px-1.5 py-1.5 text-center font-normal text-zinc-500">
                {evaluation.closedPeriodsCount}/{evaluation.totalPeriodsCount}
              </td>
            </tr>
          </tfoot>
        </table>

        {/* Footer Disclaimer */}
        <div className="border-t border-zinc-200 pt-2 flex items-center justify-between text-[8.5px] text-zinc-400">
          <span>
            InvestCore · Reporte Ejecutivo Cuantitativo ({project.name})
          </span>
          <span>
            Modelo basado en cierres reales registrados y proyección vigente al{" "}
            {formattedUpdatedDate}
          </span>
        </div>
      </div>
    </article>
  );
}
