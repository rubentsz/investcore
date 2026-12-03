"use client";

import React, { useMemo, useState } from "react";
import { Download, Table2 } from "lucide-react";
import type {
  CurrencyCode,
  ExchangeRates,
  FinancialStatementPeriodRow,
  InvestmentProject,
  ProjectEvaluation,
} from "@/types/investcore";
import { calculateDetailedFinancialProjection } from "@/lib/finance-engine";
import { convertAmount, formatCurrency } from "@/lib/currency";
import { FinanceTerm } from "./FinanceTerm";

interface DetailedProjectionTableProps {
  project: InvestmentProject;
  evaluation: ProjectEvaluation;
  displayCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
}

interface LineItemSpec {
  id: string;
  label: React.ReactNode;
  csvLabel: string;
  section: "pnl" | "cashflow" | "ratios";
  kind: "currency" | "percent" | "dscr";
  isSubtotal?: boolean;
  isHighlight?: boolean;
  isOutflow?: boolean;
  signed?: boolean;
  getValue: (row: FinancialStatementPeriodRow) => number | null;
}

export function DetailedProjectionTable({
  project,
  evaluation,
  displayCurrency,
  exchangeRates,
}: DetailedProjectionTableProps) {
  const [granularity, setGranularity] = useState<"annual" | "monthly">("annual");

  const projection = useMemo(
    () => calculateDetailedFinancialProjection(project, evaluation),
    [project, evaluation]
  );

  const conv = (val: number) =>
    convertAmount(val, project.currency, displayCurrency, exchangeRates);

  const columns =
    granularity === "annual" ? projection.annualRows : projection.monthlyRows;

  const lineItems: LineItemSpec[] = [
    // A. Estado de Resultados Operativo (P&L)
    {
      id: "revenue",
      label: "Ingresos / Ventas Brutas",
      csvLabel: "Ingresos / Ventas Brutas",
      section: "pnl",
      kind: "currency",
      getValue: (r) => r.revenue,
    },
    ...(projection.hasVariableCosts
      ? [
          {
            id: "variableCosts",
            label: "(-) Costo de Ventas (Mix de Productos)",
            csvLabel: "(-) Costo de Ventas (Mix de Productos)",
            section: "pnl" as const,
            kind: "currency" as const,
            isOutflow: true,
            getValue: (r: FinancialStatementPeriodRow) => -r.variableCosts,
          },
          {
            id: "grossMargin",
            label: "Margen Bruto",
            csvLabel: "Margen Bruto",
            section: "pnl" as const,
            kind: "currency" as const,
            isSubtotal: true,
            getValue: (r: FinancialStatementPeriodRow) => r.grossMargin,
          },
          {
            id: "grossMarginPct",
            label: "Margen Bruto (%)",
            csvLabel: "Margen Bruto (%)",
            section: "pnl" as const,
            kind: "percent" as const,
            getValue: (r: FinancialStatementPeriodRow) => r.grossMarginPct,
          },
        ]
      : []),
    ...(projection.hasCommercialVariableCosts
      ? [
          {
            id: "commercialVariableCosts",
            label: "(-) Gastos Variables Comerciales (POS / Comisiones)",
            csvLabel: "(-) Gastos Variables Comerciales (POS / Comisiones)",
            section: "pnl" as const,
            kind: "currency" as const,
            isOutflow: true,
            getValue: (r: FinancialStatementPeriodRow) =>
              -r.commercialVariableCosts,
          },
          {
            id: "contributionMargin",
            label: "Margen de Contribución Neto",
            csvLabel: "Margen de Contribución Neto",
            section: "pnl" as const,
            kind: "currency" as const,
            isSubtotal: true,
            getValue: (r: FinancialStatementPeriodRow) => r.contributionMargin,
          },
          {
            id: "contributionMarginPct",
            label: "Margen de Contribución (%)",
            csvLabel: "Margen de Contribución (%)",
            section: "pnl" as const,
            kind: "percent" as const,
            getValue: (r: FinancialStatementPeriodRow) =>
              r.contributionMarginPct,
          },
        ]
      : []),
    {
      id: "fixedOpex",
      label: (
        <FinanceTerm termKey="opex" label="(-) Gastos Fijos / OPEX" showIcon={false} />
      ),
      csvLabel: "(-) Gastos Fijos / OPEX",
      section: "pnl",
      kind: "currency",
      isOutflow: true,
      getValue: (r) => -r.fixedOpex,
    },
    {
      id: "ebitda",
      label: "EBITDA (Resultado Operativo)",
      csvLabel: "EBITDA (Resultado Operativo)",
      section: "pnl",
      kind: "currency",
      isSubtotal: true,
      getValue: (r) => r.ebitda,
    },
    {
      id: "ebitdaMarginPct",
      label: "Margen EBITDA (%)",
      csvLabel: "Margen EBITDA (%)",
      section: "pnl",
      kind: "percent",
      getValue: (r) => r.ebitdaMarginPct,
    },
    {
      id: "depreciation",
      label: "(-) Depreciación Referencial",
      csvLabel: "(-) Depreciación Referencial",
      section: "pnl",
      kind: "currency",
      isOutflow: true,
      getValue: (r) => -r.depreciation,
    },
    {
      id: "ebit",
      label: "EBIT (Utilidad Operativa)",
      csvLabel: "EBIT (Utilidad Operativa)",
      section: "pnl",
      kind: "currency",
      getValue: (r) => r.ebit,
    },
    ...(projection.hasDebt
      ? [
          {
            id: "debtInterest",
            label: "(-) Intereses Financieros",
            csvLabel: "(-) Intereses Financieros",
            section: "pnl" as const,
            kind: "currency" as const,
            isOutflow: true,
            getValue: (r: FinancialStatementPeriodRow) => -r.debtInterest,
          },
        ]
      : []),
    ...(evaluation.isAfterTax
      ? [
          {
            id: "incomeTax",
            label: `(-) Impuesto a la Renta (${project.taxRateReference}%)`,
            csvLabel: `(-) Impuesto a la Renta (${project.taxRateReference}%)`,
            section: "pnl" as const,
            kind: "currency" as const,
            isOutflow: true,
            getValue: (r: FinancialStatementPeriodRow) => -r.incomeTax,
          },
        ]
      : []),
    {
      id: "netIncome",
      label: "Utilidad Neta Estimada",
      csvLabel: "Utilidad Neta Estimada",
      section: "pnl",
      kind: "currency",
      isSubtotal: true,
      getValue: (r) => r.netIncome,
    },

    // B. Flujo de Caja (Cash Flow)
    ...(projection.hasDebt
      ? [
          {
            id: "loanDisbursement",
            label: "(+) Desembolso de Préstamo (Ingresa a Caja)",
            csvLabel: "(+) Desembolso de Préstamo (Ingresa a Caja)",
            section: "cashflow" as const,
            kind: "currency" as const,
            signed: true,
            getValue: (r: FinancialStatementPeriodRow) => r.loanDisbursement,
          },
        ]
      : []),
    {
      id: "capex",
      label: (
        <FinanceTerm termKey="capex" label="(-) Inversión / CAPEX" showIcon={false} />
      ),
      csvLabel: "(-) Inversión / CAPEX",
      section: "cashflow",
      kind: "currency",
      isOutflow: true,
      getValue: (r) => -r.capex,
    },
    ...(projection.hasDebt
      ? [
          {
            id: "debtPrincipal",
            label: "(-) Amortización de Capital (Deuda)",
            csvLabel: "(-) Amortización de Capital (Deuda)",
            section: "cashflow" as const,
            kind: "currency" as const,
            isOutflow: true,
            getValue: (r: FinancialStatementPeriodRow) => -r.debtPrincipal,
          },
          {
            id: "fcfProject",
            label: "Flujo de Caja Libre (Proyecto s/ Deuda)",
            csvLabel: "Flujo de Caja Libre (Proyecto s/ Deuda)",
            section: "cashflow" as const,
            kind: "currency" as const,
            signed: true,
            getValue: (r: FinancialStatementPeriodRow) => r.freeCashFlowProject,
          },
        ]
      : []),
    {
      id: "fcfe",
      label: (
        <FinanceTerm
          termKey="fcf"
          label={
            projection.hasDebt
              ? "Flujo Neto del Inversor (FCFE)"
              : "Flujo de Caja Neto del Período"
          }
          showIcon={false}
        />
      ),
      csvLabel: projection.hasDebt
        ? "Flujo Neto del Inversor (FCFE)"
        : "Flujo de Caja Neto del Período",
      section: "cashflow",
      kind: "currency",
      isHighlight: true,
      signed: true,
      getValue: (r) => r.freeCashFlowEquity,
    },
    {
      id: "cumulative",
      label: "Flujo de Caja Acumulado (Socio)",
      csvLabel: "Flujo de Caja Acumulado (Socio)",
      section: "cashflow",
      kind: "currency",
      isSubtotal: true,
      signed: true,
      getValue: (r) => r.cumulativeCashFlow,
    },
    ...(projection.hasLoanEscrow
      ? [
          {
            id: "remainingLoanEscrow",
            label: "Saldo Remanente del Préstamo (Sin Gastar)",
            csvLabel: "Saldo Remanente del Préstamo (Sin Gastar)",
            section: "cashflow" as const,
            kind: "currency" as const,
            isSubtotal: true,
            getValue: (r: FinancialStatementPeriodRow) => r.remainingLoanEscrow,
          },
        ]
      : []),
    ...(projection.hasDebt
      ? [
          {
            id: "availableCashBalance",
            label: "Efectivo Disponible en Caja (Tesorería)",
            csvLabel: "Efectivo Disponible en Caja (Tesorería)",
            section: "cashflow" as const,
            kind: "currency" as const,
            isHighlight: true,
            signed: true,
            getValue: (r: FinancialStatementPeriodRow) => r.availableCashBalance,
          },
        ]
      : []),

    // C. Cobertura Bancaria (when debt exists)
    ...(projection.hasDebt
      ? [
          {
            id: "dscr",
            label: (
              <FinanceTerm
                termKey="dscr"
                label="DSCR (Cobertura de Deuda)"
                showIcon={false}
              />
            ),
            csvLabel: "DSCR (Cobertura de Deuda)",
            section: "ratios" as const,
            kind: "dscr" as const,
            getValue: (r: FinancialStatementPeriodRow) => r.dscr,
          },
        ]
      : []),
  ];

  const formatCell = (item: LineItemSpec, row: FinancialStatementPeriodRow) => {
    const raw = item.getValue(row);
    if (raw === null || !Number.isFinite(raw)) return "—";
    if (item.kind === "percent") return `${raw.toFixed(1)}%`;
    if (item.kind === "dscr") return `${raw.toFixed(2)}x`;
    if (Math.abs(raw) < 0.005) return "—";
    return formatCurrency(conv(raw), displayCurrency, {
      compact: granularity === "monthly" && columns.length > 15,
      signed: item.signed,
    });
  };

  const getCellTone = (item: LineItemSpec, row: FinancialStatementPeriodRow) => {
    const raw = item.getValue(row);
    if (raw === null || !Number.isFinite(raw) || Math.abs(raw) < 0.005) {
      return "text-zinc-400";
    }
    if (item.kind === "dscr") {
      return raw >= 1.25
        ? "font-semibold text-[#10B981]"
        : "font-semibold text-[#EF4444]";
    }
    if (item.id === "remainingLoanEscrow") {
      return "font-semibold text-indigo-600";
    }
    if (item.id === "availableCashBalance") {
      return raw >= 0
        ? "font-semibold text-[#0284C7]"
        : "font-semibold text-[#EF4444]";
    }
    if (item.id === "loanDisbursement") {
      return "font-medium text-[#0284C7]";
    }
    if (item.isHighlight) {
      return raw >= 0
        ? "font-semibold text-[#10B981]"
        : "font-semibold text-[#EF4444]";
    }
    if (item.isOutflow) {
      return "text-zinc-600";
    }
    if (item.isSubtotal) {
      return raw < 0
        ? "font-semibold text-[#EF4444]"
        : "font-semibold text-zinc-950";
    }
    return raw < 0 ? "text-[#EF4444]" : "text-zinc-800";
  };

  const exportCsv = () => {
    const isZeroDec =
      displayCurrency === "PYG" ||
      displayCurrency === "COP" ||
      displayCurrency === "CLP";
    const headers = [
      `Concepto (${displayCurrency})`,
      ...columns.map((c) => c.label),
      "Total Horizonte",
    ];
    const fmtCsv = (item: LineItemSpec, row: FinancialStatementPeriodRow) => {
      const raw = item.getValue(row);
      if (raw === null || !Number.isFinite(raw)) return "";
      if (item.kind === "percent") return `${raw.toFixed(2)}%`;
      if (item.kind === "dscr") return `${raw.toFixed(2)}x`;
      const v = conv(raw);
      return isZeroDec ? String(Math.round(v)) : v.toFixed(2);
    };
    const rows = lineItems.map((item) => [
      `"${item.csvLabel.replace(/"/g, '""')}"`,
      ...columns.map((col) => fmtCsv(item, col)),
      item.id === "cumulative"
        ? fmtCsv(item, projection.totals)
        : fmtCsv(item, projection.totals),
    ]);
    const csv =
      "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = project.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    a.href = url;
    a.download = `proyeccion-detallada-${slug}-${granularity}-${displayCurrency}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const sections: Array<{
    key: "pnl" | "cashflow" | "ratios";
    title: string;
  }> = [
    { key: "pnl", title: "Estado de Resultados Proyectado (P&L)" },
    { key: "cashflow", title: "Flujo de Caja (Cash Flow)" },
    ...(projection.hasDebt
      ? [{ key: "ratios" as const, title: "Indicadores de Deuda" }]
      : []),
  ];

  return (
    <section className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Table2 className="h-4 w-4 shrink-0 text-[#2563EB]" />
            <h2 className="text-sm font-semibold text-zinc-950">
              Proyección Financiera Detallada ({displayCurrency})
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-zinc-500">
            Estado de resultados (Ingresos, Margen Bruto, EBITDA, EBIT, Utilidad
            Neta) y Flujo de Caja libre e inversor conciliado con tus datos
            reales.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-0.5"
            role="group"
            aria-label="Periodicidad de la proyección financiera"
          >
            <button
              type="button"
              onClick={() => setGranularity("annual")}
              className={`rounded px-2.5 py-1 text-[11px] font-medium transition-all ${
                granularity === "annual"
                  ? "bg-white text-zinc-950 shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                  : "text-zinc-500 hover:text-zinc-900"
              }`}
            >
              Anual ({projection.annualRows.length} col.)
            </button>
            <button
              type="button"
              onClick={() => setGranularity("monthly")}
              className={`rounded px-2.5 py-1 text-[11px] font-medium transition-all ${
                granularity === "monthly"
                  ? "bg-white text-zinc-950 shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                  : "text-zinc-500 hover:text-zinc-900"
              }`}
            >
              Mensual ({projection.monthlyRows.length} meses)
            </button>
          </div>

          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-[#FAFAFA] transition-colors"
          >
            <Download className="h-3.5 w-3.5 text-zinc-500" />
            Exportar CSV
          </button>
        </div>
      </div>

      {/* Statement Matrix Table */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Tabla de proyección financiera detallada"
        className="investcore-scroll overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30"
      >
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#E5E7EB] bg-[#FAFAFA] text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              <th className="sticky left-0 z-20 min-w-[235px] border-r border-[#E5E7EB] bg-[#FAFAFA] px-4 py-3 whitespace-nowrap">
                Concepto / Línea ({displayCurrency})
              </th>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className="min-w-[112px] px-3 py-3 text-right whitespace-nowrap"
                >
                  <div className="text-zinc-800">{col.shortLabel}</div>
                  {col.hasActuals && (
                    <div className="mt-0.5 text-[9px] font-medium normal-case tracking-normal text-[#2563EB]">
                      Incl. Real
                    </div>
                  )}
                </th>
              ))}
              <th className="min-w-[126px] border-l border-[#E5E7EB] bg-zinc-100/80 px-4 py-3 text-right text-zinc-900 whitespace-nowrap">
                Total Horizonte
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E5E7EB]">
            {sections.map((sec) => {
              const secItems = lineItems.filter((it) => it.section === sec.key);
              return (
                <React.Fragment key={sec.key}>
                  {/* Section Divider Row */}
                  <tr className="bg-[#FAFAFA]">
                    <td
                      colSpan={columns.length + 2}
                      className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500"
                    >
                      {sec.title}
                    </td>
                  </tr>

                  {secItems.map((item) => {
                    const rowBg = item.isHighlight
                      ? "bg-blue-50/40"
                      : item.isSubtotal
                        ? "bg-[#FAFAFA]/70"
                        : "bg-white hover:bg-[#FAFAFA]/60";
                    const stickyBg = item.isHighlight
                      ? "bg-[#EFF6FF]"
                      : item.isSubtotal
                        ? "bg-[#F8FAFC]"
                        : "bg-white";

                    return (
                      <tr key={item.id} className={rowBg}>
                        <td
                          className={`sticky left-0 z-10 border-r border-[#E5E7EB] px-4 py-2.5 whitespace-nowrap ${stickyBg} ${
                            item.isHighlight || item.isSubtotal
                              ? "font-semibold text-zinc-950"
                              : "text-zinc-700"
                          }`}
                        >
                          {item.label}
                        </td>

                        {columns.map((col) => (
                          <td
                            key={`${item.id}-${col.key}`}
                            className={`px-3 py-2.5 text-right tabular-nums whitespace-nowrap ${getCellTone(
                              item,
                              col
                            )}`}
                          >
                            {formatCell(item, col)}
                          </td>
                        ))}

                        <td
                          className={`border-l border-[#E5E7EB] bg-[#FAFAFA] px-4 py-2.5 text-right tabular-nums whitespace-nowrap ${getCellTone(
                            item,
                            projection.totals
                          )}`}
                        >
                          {formatCell(item, projection.totals)}
                        </td>
                      </tr>
                    );
                  })}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer note */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] bg-[#FAFAFA] px-4 py-2.5 text-[11px] text-zinc-500 sm:px-5">
        <span>
          Los períodos con ejecución cargada combinan datos reales y plan
          vigente; el Flujo Neto del Inversor concilia 100% con VAN y TIR.
        </span>
        <span className="tabular-nums text-zinc-400">
          {evaluation.totalPeriodsCount} períodos · Base {project.currency}
        </span>
      </div>
    </section>
  );
}
