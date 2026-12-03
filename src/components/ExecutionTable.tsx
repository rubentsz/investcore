"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Circle,
  Download,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
} from "lucide-react";
import type {
  CashflowPeriod,
  CurrencyCode,
  ExchangeRates,
  InvestmentProject,
  PeriodEvaluation,
  ProjectEvaluation,
} from "@/types/investcore";
import {
  convertAmount,
  formatCurrency,
  formatPercent,
} from "@/lib/currency";
import { exportProjectComparisonCsv } from "@/lib/storage";
import { parseFinancialInput } from "./NumericInput";

interface ExecutionTableProps {
  project: InvestmentProject;
  evaluation: ProjectEvaluation;
  displayCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
  onUpdatePeriod: (periodId: string, patch: Partial<CashflowPeriod>) => void;
  onToggleStatus: (periodId: string) => void;
  onAddPeriod: () => void;
}

interface InlineMoneyCellProps {
  value: number | null;
  placeholderValue: number;
  projectCurrency: CurrencyCode;
  displayCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
  onCommit: (nativeValue: number | null) => void;
  ariaLabel: string;
  allowNull?: boolean;
}

function InlineMoneyCell({
  value,
  placeholderValue,
  projectCurrency,
  displayCurrency,
  exchangeRates,
  onCommit,
  ariaLabel,
  allowNull = true,
}: InlineMoneyCellProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const displayDecimals = displayCurrency === "PYG" ? 0 : 2;

  const displayVal =
    value !== null
      ? convertAmount(value, projectCurrency, displayCurrency, exchangeRates)
      : null;

  const displayPlaceholder = convertAmount(
    placeholderValue,
    projectCurrency,
    displayCurrency,
    exchangeRates
  );

  const startEdit = () => {
    const initial =
      displayVal !== null
        ? displayCurrency === "PYG"
          ? String(Math.round(displayVal))
          : String(Math.round(displayVal * 100) / 100)
        : "";
    setDraft(initial);
    setEditing(true);
  };

  const commit = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed === "") {
      onCommit(allowNull ? null : 0);
      return;
    }
    const parsed = parseFinancialInput(trimmed, displayDecimals);
    if (parsed === null || parsed < 0) {
      return;
    }
    const nativeAmount = convertAmount(
      parsed,
      displayCurrency,
      projectCurrency,
      exchangeRates
    );
    const roundedNative =
      projectCurrency === "PYG"
        ? Math.round(nativeAmount)
        : Math.round(nativeAmount * 100) / 100;
    onCommit(roundedNative);
  };

  if (editing) {
    return (
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        autoFocus
        aria-label={ariaLabel}
        value={draft}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            e.preventDefault();
            commit();
          } else if (e.key === "Escape") {
            setEditing(false);
          }
        }}
        className="w-full min-w-[105px] rounded border border-[#2563EB] bg-white px-2 py-1 text-right text-xs tabular-nums text-zinc-950 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
      />
    );
  }

  return (
    <button
      type="button"
      onClick={startEdit}
      aria-label={ariaLabel}
      title="Haz clic para editar el monto"
      className={`w-full min-w-[105px] rounded border px-2 py-1 text-right text-xs tabular-nums transition-colors ${
        displayVal !== null
          ? "border-[#E5E7EB] bg-white font-medium text-zinc-900 hover:border-[#2563EB]/60"
          : "border-dashed border-zinc-200 bg-[#FAFAFA] text-zinc-400 hover:border-zinc-400 hover:bg-white hover:text-zinc-600"
      }`}
    >
      {displayVal !== null
        ? formatCurrency(displayVal, displayCurrency)
        : formatCurrency(displayPlaceholder, displayCurrency)}
    </button>
  );
}

export function ExecutionTable({
  project,
  evaluation,
  displayCurrency,
  exchangeRates,
  onUpdatePeriod,
  onToggleStatus,
  onAddPeriod,
}: ExecutionTableProps) {
  const [statusFilter, setStatusFilter] = useState<"all" | "closed" | "open">(
    "all"
  );
  const [editPlanMode, setEditPlanMode] = useState(false);

  const conv = (amount: number) =>
    convertAmount(amount, project.currency, displayCurrency, exchangeRates);
  const roundNative = (val: number) =>
    project.currency === "PYG"
      ? Math.round(val)
      : Math.round(val * 100) / 100;
  const hasDebt = Boolean(project.debtAmount && project.debtAmount > 0);
  const totalLoanDisbursement = evaluation.periods.reduce(
    (sum, p) => sum + p.loanDisbursement,
    0
  );
  const finalAvailableCash =
    evaluation.periods.length > 0
      ? evaluation.periods[evaluation.periods.length - 1].availableCashBalance
      : 0;

  const filteredPeriods = evaluation.periods.filter((p) => {
    if (statusFilter === "closed") return p.status === "closed";
    if (statusFilter === "open") return p.status === "open";
    return true;
  });

  const handleClearActuals = (row: PeriodEvaluation) => {
    onUpdatePeriod(row.periodId, {
      actualInflow: null,
      actualOutflow: null,
      status: "open",
    });
  };

  return (
    <section className="rounded-lg border border-[#E5E7EB] bg-white">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3.5 sm:px-5">
        <div>
          <h2 className="text-sm font-semibold text-zinc-950">
            Tabla Maestra de Ejecución Período a Período
          </h2>
          <p className="text-xs text-zinc-500">
            Edita cualquier celda real o cierra un período para recalcular VAN,
            TIR y Payback al instante.
            {hasDebt && (
              <span className="ml-1.5 inline-flex items-center rounded bg-sky-50 px-1.5 py-0.5 text-[11px] font-medium text-[#0284C7]">
                Ingresos Op. = ventas/rentas · Ingreso Préstamo = desembolso banco · Egresos = 100% gasto real
              </span>
            )}
            {evaluation.isAfterTax && (
              <span className="ml-1.5 inline-flex items-center rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-zinc-700">
                Flujo Neto después de impuestos ({project.taxRateReference}%)
              </span>
            )}
            {displayCurrency !== project.currency && (
              <span className="ml-1.5 inline-flex items-center rounded bg-blue-50 px-1.5 py-0.5 text-[11px] font-medium text-[#2563EB]">
                Mostrando en {displayCurrency} (base {project.currency})
              </span>
            )}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          {/* Status filter */}
          <div className="inline-flex items-center rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-0.5 text-xs">
            {(
              [
                { id: "all", label: `Todos (${evaluation.totalPeriodsCount})` },
                {
                  id: "closed",
                  label: `Cerrados (${evaluation.closedPeriodsCount})`,
                },
                {
                  id: "open",
                  label: `Abiertos (${
                    evaluation.totalPeriodsCount - evaluation.closedPeriodsCount
                  })`,
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`rounded px-2 py-1 text-[11px] font-medium transition-all ${
                  statusFilter === opt.id
                    ? "bg-white text-zinc-950 shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    : "text-zinc-500 hover:text-zinc-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setEditPlanMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              editPlanMode
                ? "border-[#2563EB] bg-blue-50/60 text-[#2563EB]"
                : "border-[#E5E7EB] bg-white text-zinc-700 hover:bg-[#FAFAFA]"
            }`}
            title="Habilitar edición inline de las columnas planificadas (presupuesto)"
          >
            <Pencil className="h-3.5 w-3.5" />
            {editPlanMode ? "Editando Presupuesto" : "Editar Presupuesto"}
          </button>

          <button
            type="button"
            onClick={() =>
              exportProjectComparisonCsv(
                project,
                evaluation,
                displayCurrency,
                exchangeRates
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-[#FAFAFA] transition-colors"
          >
            <Download className="h-3.5 w-3.5 text-zinc-500" />
            Exportar CSV
          </button>

          <button
            type="button"
            onClick={onAddPeriod}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Agregar Período
          </button>
        </div>
      </div>

      {/* Table */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Tabla maestra de ejecución período a período"
        className="investcore-scroll overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30"
      >
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#E5E7EB] bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              <th className="sticky left-0 z-10 border-r border-[#E5E7EB] bg-[#FAFAFA] px-4 py-2.5 whitespace-nowrap">
                Período (Mes)
              </th>
              <th className="px-3 py-2.5 text-right whitespace-nowrap">
                {hasDebt ? "Ingresos Op. Plan." : "Ingresos Plan."}
              </th>
              <th className="px-3 py-2.5 text-right whitespace-nowrap">
                {hasDebt ? "Ingresos Op. Reales" : "Ingresos Reales"}
              </th>
              {hasDebt && (
                <th
                  className="px-3 py-2.5 text-right whitespace-nowrap text-[#0284C7]"
                  title="Desembolso del préstamo bancario recibido en caja del proyecto"
                >
                  Ingreso Préstamo
                </th>
              )}
              <th className="px-3 py-2.5 text-right whitespace-nowrap">
                Egresos Plan.
              </th>
              <th className="px-3 py-2.5 text-right whitespace-nowrap">
                Egresos Reales
              </th>
              <th className="px-3 py-2.5 text-right whitespace-nowrap">
                Flujo Neto Plan.
              </th>
              <th className="px-3 py-2.5 text-right whitespace-nowrap">
                Flujo Neto Real
              </th>
              {hasDebt && (
                <th className="px-3 py-2.5 text-right whitespace-nowrap text-[#0284C7]">
                  Caja Disponible
                </th>
              )}
              <th className="px-3 py-2.5 text-right whitespace-nowrap">
                Desviación ($ y %)
              </th>
              <th className="px-3 py-2.5 text-center whitespace-nowrap">
                Estado
              </th>
              <th className="px-4 py-2.5 whitespace-nowrap min-w-[210px]">
                Notas / Justificación
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E5E7EB]">
            {filteredPeriods.map((row) => {
              const rawPeriod = project.periods.find(
                (p) => p.id === row.periodId
              );
              const isClosed = row.status === "closed";
              const hasVariance = row.varianceAmount !== null;
              const isFavorable =
                hasVariance && (row.varianceAmount ?? 0) >= 0;
              const isNeutral =
                hasVariance && Math.abs(row.varianceAmount ?? 0) < 0.01;

              return (
                <tr
                  key={row.periodId}
                  className={`group transition-colors ${
                    isClosed
                      ? "bg-[#FAFAFA] hover:bg-zinc-100/70"
                      : "bg-white hover:bg-[#FAFAFA]"
                  }`}
                >
                  {/* Period label */}
                  <td
                    className={`sticky left-0 z-10 border-r border-[#E5E7EB] px-4 py-2.5 whitespace-nowrap ${
                      isClosed
                        ? "bg-[#FAFAFA] group-hover:bg-zinc-100"
                        : "bg-white group-hover:bg-[#FAFAFA]"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-zinc-900">
                        {row.label}
                      </span>
                      {row.isCapex && (
                        <span className="rounded border border-zinc-200 bg-zinc-100 px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-zinc-500">
                          CAPEX
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Planned Inflow */}
                  <td className="px-3 py-2 text-right tabular-nums text-zinc-600 whitespace-nowrap">
                    {editPlanMode ? (
                      <InlineMoneyCell
                        value={rawPeriod?.plannedInflow ?? 0}
                        placeholderValue={row.plannedInflow}
                        projectCurrency={project.currency}
                        displayCurrency={displayCurrency}
                        exchangeRates={exchangeRates}
                        allowNull={false}
                        ariaLabel={`Ingresos planificados ${row.label}`}
                        onCommit={(nativeVal) =>
                          onUpdatePeriod(row.periodId, {
                            plannedInflow: nativeVal ?? 0,
                          })
                        }
                      />
                    ) : (
                      formatCurrency(conv(row.plannedInflow), displayCurrency)
                    )}
                  </td>

                  {/* Actual Inflow (Inline Editable) */}
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    <InlineMoneyCell
                      value={rawPeriod?.actualInflow ?? null}
                      placeholderValue={row.plannedInflow}
                      projectCurrency={project.currency}
                      displayCurrency={displayCurrency}
                      exchangeRates={exchangeRates}
                      ariaLabel={`Ingresos reales ${row.label}`}
                      onCommit={(nativeVal) =>
                        onUpdatePeriod(row.periodId, {
                          actualInflow: nativeVal,
                        })
                      }
                    />
                  </td>

                  {/* Loan Disbursement Inflow (when debt is present) */}
                  {hasDebt && (
                    <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">
                      {row.loanDisbursement > 0.01 ? (
                        <div
                          className="inline-flex flex-col items-end"
                          title={`Desembolso del préstamo: ${formatCurrency(conv(row.loanDisbursement), displayCurrency)}. Aplica ${formatCurrency(conv(row.loanFundedOutflow), displayCurrency)} en este período y deja ${formatCurrency(conv(row.remainingLoanEscrow), displayCurrency)} en caja para desembolsos futuros.`}
                        >
                          <span className="font-medium text-[#0284C7]">
                            {formatCurrency(
                              conv(row.loanDisbursement),
                              displayCurrency,
                              { signed: true }
                            )}
                          </span>
                          <span className="text-[10px] font-normal text-zinc-400">
                            {row.remainingLoanEscrow > 0.01
                              ? `Caja ${formatCurrency(conv(row.remainingLoanEscrow), displayCurrency, { compact: true })}`
                              : "Desembolso banco"}
                          </span>
                        </div>
                      ) : (
                        <span className="text-zinc-300">—</span>
                      )}
                    </td>
                  )}

                  {/* Planned Outflow (100% real project spending, with loan/escrow coverage subtext) */}
                  <td className="px-3 py-2 text-right tabular-nums text-zinc-600 whitespace-nowrap">
                    {editPlanMode ? (
                      <InlineMoneyCell
                        value={row.totalPlannedOutflow}
                        placeholderValue={row.totalPlannedOutflow}
                        projectCurrency={project.currency}
                        displayCurrency={displayCurrency}
                        exchangeRates={exchangeRates}
                        allowNull={false}
                        ariaLabel={`Egresos planificados ${row.label}`}
                        onCommit={(nativeTotal) =>
                          onUpdatePeriod(row.periodId, {
                            plannedOutflow: roundNative(
                              (nativeTotal ?? 0) - row.loanFundedOutflow
                            ),
                          })
                        }
                      />
                    ) : hasDebt && row.loanFundedOutflow > 0.01 ? (
                      <div
                        className="inline-flex flex-col items-end"
                        title={`Egreso total del proyecto: ${formatCurrency(conv(row.totalPlannedOutflow), displayCurrency)}. Cubierto con préstamo/escrow: ${formatCurrency(conv(row.loanFundedOutflow), displayCurrency)}. Resto (aporte propio / servicio de deuda): ${formatCurrency(conv(row.plannedOutflow), displayCurrency)}.`}
                      >
                        <span>
                          {formatCurrency(
                            conv(row.totalPlannedOutflow),
                            displayCurrency
                          )}
                        </span>
                        <span className="text-[10px] font-normal text-indigo-600/80">
                          {row.periodIndex === 0
                            ? row.plannedOutflow <= 0.01
                              ? "100% con préstamo"
                              : `Préstamo ${formatCurrency(conv(row.loanFundedOutflow), displayCurrency, { compact: true })}`
                            : `Escrow ${formatCurrency(conv(row.escrowCapexUsed), displayCurrency, { compact: true })}`}
                        </span>
                      </div>
                    ) : (
                      formatCurrency(
                        conv(row.totalPlannedOutflow),
                        displayCurrency
                      )
                    )}
                  </td>

                  {/* Actual Outflow (Inline Editable — 100% real project spending; variances hit investor 100%) */}
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    <InlineMoneyCell
                      value={row.totalActualOutflow}
                      placeholderValue={row.totalPlannedOutflow}
                      projectCurrency={project.currency}
                      displayCurrency={displayCurrency}
                      exchangeRates={exchangeRates}
                      ariaLabel={`Egresos reales ${row.label}`}
                      onCommit={(nativeTotal) =>
                        onUpdatePeriod(row.periodId, {
                          actualOutflow:
                            nativeTotal !== null
                              ? roundNative(
                                  nativeTotal - row.loanFundedOutflow
                                )
                              : null,
                        })
                      }
                    />
                  </td>

                  {/* Planned Net */}
                  <td
                    className={`px-3 py-2.5 text-right tabular-nums whitespace-nowrap ${
                      row.plannedNet > 0
                        ? "text-zinc-800"
                        : row.plannedNet < 0
                          ? "text-zinc-600"
                          : "text-zinc-400"
                    }`}
                  >
                    {formatCurrency(conv(row.plannedNet), displayCurrency, {
                      signed: true,
                    })}
                  </td>

                  {/* Actual Net */}
                  <td className="px-3 py-2.5 text-right tabular-nums font-medium whitespace-nowrap">
                    {row.actualNet !== null ? (
                      <span
                        className={
                          row.actualNet >= 0
                            ? "text-zinc-950"
                            : "text-zinc-800"
                        }
                      >
                        {formatCurrency(conv(row.actualNet), displayCurrency, {
                          signed: true,
                        })}
                      </span>
                    ) : (
                      <span className="text-zinc-300">—</span>
                    )}
                  </td>

                  {/* Available Cash Balance (when debt is present) */}
                  {hasDebt && (
                    <td
                      className={`px-3 py-2.5 text-right tabular-nums font-medium whitespace-nowrap ${
                        row.availableCashBalance > 0.01
                          ? "text-[#0284C7]"
                          : row.availableCashBalance < -0.01
                            ? "text-[#EF4444]"
                            : "text-zinc-400"
                      }`}
                    >
                      {formatCurrency(
                        conv(row.availableCashBalance),
                        displayCurrency,
                        { signed: row.availableCashBalance < 0 }
                      )}
                    </td>
                  )}

                  {/* Variance ($ and %) */}
                  <td className="px-3 py-2.5 text-right tabular-nums whitespace-nowrap">
                    {hasVariance && row.varianceAmount !== null ? (
                      <div className="inline-flex flex-col items-end">
                        <span
                          className={`font-medium ${
                            isNeutral
                              ? "text-zinc-500"
                              : isFavorable
                                ? "text-[#10B981]"
                                : "text-[#EF4444]"
                          }`}
                        >
                          {formatCurrency(
                            conv(row.varianceAmount),
                            displayCurrency,
                            { signed: true }
                          )}
                        </span>
                        {row.variancePct !== null && (
                          <span
                            className={`text-[10px] font-medium ${
                              isNeutral
                                ? "text-zinc-400"
                                : isFavorable
                                  ? "text-[#10B981]"
                                  : "text-[#EF4444]"
                            }`}
                          >
                            {formatPercent(row.variancePct, {
                              isAlreadyPercent: true,
                              signed: true,
                            })}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-zinc-300">Pendiente</span>
                    )}
                  </td>

                  {/* Status toggle */}
                  <td className="px-3 py-2.5 text-center whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleStatus(row.periodId)}
                        title={
                          isClosed
                            ? "Período cerrado (clic para reabrir)"
                            : "Período abierto (clic para cerrar y consolidar reales)"
                        }
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                          isClosed
                            ? "border-emerald-200 bg-emerald-50/70 text-[#10B981] hover:bg-emerald-50"
                            : "border-[#E5E7EB] bg-white text-zinc-600 hover:border-zinc-400 hover:text-zinc-900"
                        }`}
                      >
                        {isClosed ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" />
                            Cerrado
                          </>
                        ) : (
                          <>
                            <Circle className="h-3 w-3 text-zinc-400" />
                            Abierto
                          </>
                        )}
                      </button>

                      {row.hasActuals && !isClosed && (
                        <button
                          type="button"
                          onClick={() => handleClearActuals(row)}
                          title="Limpiar valores reales de este período"
                          className="inline-flex h-5 w-5 items-center justify-center rounded text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                        >
                          <RotateCcw className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </td>

                  {/* Notes inline input */}
                  <td className="px-4 py-2">
                    <input
                      type="text"
                      value={row.notes}
                      onChange={(e) =>
                        onUpdatePeriod(row.periodId, { notes: e.target.value })
                      }
                      placeholder="Justificación o desvío..."
                      aria-label={`Notas ${row.label}`}
                      className="w-full min-w-[200px] rounded border border-transparent bg-transparent px-2 py-1 text-xs text-zinc-700 placeholder:text-zinc-300 hover:border-[#E5E7EB] hover:bg-white focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>

          {/* Totals Footer */}
          <tfoot>
            <tr className="border-t-2 border-[#E5E7EB] bg-[#FAFAFA] font-semibold text-zinc-950">
              <td className="sticky left-0 z-10 border-r border-[#E5E7EB] bg-[#FAFAFA] px-4 py-3 whitespace-nowrap">
                Total Horizonte ({evaluation.totalPeriodsCount} períodos)
              </td>
              <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                {formatCurrency(
                  conv(evaluation.baselineTotalInflow),
                  displayCurrency
                )}
              </td>
              <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap text-[#2563EB]">
                {formatCurrency(
                  conv(evaluation.forecastTotalInflow),
                  displayCurrency
                )}
              </td>
              {hasDebt && (
                <td
                  className="px-3 py-3 text-right tabular-nums whitespace-nowrap text-[#0284C7]"
                  title="Total del préstamo desembolsado por el banco"
                >
                  {formatCurrency(
                    conv(totalLoanDisbursement),
                    displayCurrency,
                    { signed: true }
                  )}
                </td>
              )}
              <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                {formatCurrency(
                  conv(evaluation.baselineTotalProjectOutflow),
                  displayCurrency
                )}
              </td>
              <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap text-[#2563EB]">
                {formatCurrency(
                  conv(evaluation.forecastTotalProjectOutflow),
                  displayCurrency
                )}
              </td>
              <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                {formatCurrency(
                  conv(evaluation.baselineTotalNet),
                  displayCurrency,
                  { signed: true }
                )}
              </td>
              <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                {formatCurrency(
                  conv(evaluation.forecastTotalNet),
                  displayCurrency,
                  { signed: true }
                )}
              </td>
              {hasDebt && (
                <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap text-[#0284C7]">
                  {formatCurrency(conv(finalAvailableCash), displayCurrency, {
                    signed: finalAvailableCash < 0,
                  })}
                </td>
              )}
              <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                {(() => {
                  const totalDiff =
                    evaluation.forecastTotalNet - evaluation.baselineTotalNet;
                  return (
                    <span
                      className={
                        Math.abs(totalDiff) < 0.01
                          ? "text-zinc-500"
                          : totalDiff > 0
                            ? "text-[#10B981]"
                            : "text-[#EF4444]"
                      }
                    >
                      {formatCurrency(conv(totalDiff), displayCurrency, {
                        signed: true,
                      })}
                    </span>
                  );
                })()}
              </td>
              <td className="px-3 py-3 text-center text-[11px] font-normal text-zinc-500 whitespace-nowrap">
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-3 w-3 text-zinc-400" />
                  {evaluation.closedPeriodsCount}/{evaluation.totalPeriodsCount}
                </span>
              </td>
              <td className="px-4 py-3 text-[11px] font-normal text-zinc-500">
                Totales combinan reales cerrados + proyectado restante
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
