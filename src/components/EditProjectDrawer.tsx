"use client";

import React, { useEffect, useState } from "react";
import { Save, X } from "lucide-react";
import type { InvestmentProject } from "@/types/investcore";
import { reprojectOpenPeriodsForEdit } from "@/lib/templates";
import { NumericInput } from "./NumericInput";
import { FinanceTerm } from "./FinanceTerm";

interface EditProjectDrawerProps {
  project: InvestmentProject;
  open: boolean;
  onClose: () => void;
  onSave: (updated: InvestmentProject) => void;
}

export function EditProjectDrawer({
  project,
  open,
  onClose,
  onSave,
}: EditProjectDrawerProps) {
  const isOperatingBusiness = project.templateType === "operating_business";
  const supportsOpexInflation =
    project.templateType === "operating_business" ||
    project.templateType === "rental_property" ||
    project.templateType === "short_term_rental";
  const initialGrowth = Number(project.templateParams.monthlyGrowthPercent ?? 0);
  const initialBaseRevenue = Number(
    project.templateParams.initialMonthlyRevenue ??
      project.periods[1]?.plannedInflow ??
      0
  );
  const initialRamp =
    Number(project.templateParams.enableYear1Ramp ?? 0) === 1;
  const initialAdjustOpexInflation =
    project.adjustFixedCostsForInflation !== undefined
      ? project.adjustFixedCostsForInflation
      : Number(project.templateParams.adjustFixedCostsForInflation ?? 1) !== 0;

  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description);
  const [discountRateAnnual, setDiscountRateAnnual] = useState(
    project.discountRateAnnual
  );
  const [inflationRateAnnual, setInflationRateAnnual] = useState(
    project.inflationRateAnnual ?? 0
  );
  const [benchmarkRateAnnual, setBenchmarkRateAnnual] = useState(
    project.benchmarkRateAnnual ?? 6.5
  );
  const [taxRateReference, setTaxRateReference] = useState(
    project.taxRateReference
  );
  const [applyIncomeTax, setApplyIncomeTax] = useState(
    Boolean(project.applyIncomeTax)
  );
  const [initialMonthlyRevenue, setInitialMonthlyRevenue] =
    useState(initialBaseRevenue);
  const [monthlyGrowthPercent, setMonthlyGrowthPercent] =
    useState(initialGrowth);
  const [enableYear1Ramp, setEnableYear1Ramp] = useState(initialRamp);
  const [fixedMonthlyCosts, setFixedMonthlyCosts] = useState(
    project.fixedMonthlyCosts ?? 0
  );
  const [adjustFixedCostsForInflation, setAdjustFixedCostsForInflation] =
    useState(initialAdjustOpexInflation);
  const [commercialVariableCostPercent, setCommercialVariableCostPercent] =
    useState(project.commercialVariableCostPercent ?? 0);
  const [debtAmount, setDebtAmount] = useState(project.debtAmount ?? 0);
  const [loanRateAnnual, setLoanRateAnnual] = useState(
    project.loanRateAnnual ?? Number(project.templateParams.annualLoanRate ?? 7.5)
  );
  const [loanTermMonths, setLoanTermMonths] = useState(
    project.loanTermMonths ?? Number(project.templateParams.loanTermMonths ?? 180)
  );
  const [loanGraceMonths, setLoanGraceMonths] = useState(
    project.loanGraceMonths ?? Number(project.templateParams.loanGraceMonths ?? 0)
  );
  const [reprojectOpenPeriods, setReprojectOpenPeriods] = useState(true);

  const openOperatingPeriodsCount = project.periods.filter(
    (p) => p.periodIndex > 0 && p.status === "open"
  ).length;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const cashflowInputsChanged =
    Math.abs(monthlyGrowthPercent - initialGrowth) > 1e-6 ||
    (isOperatingBusiness &&
      (Math.abs(initialMonthlyRevenue - initialBaseRevenue) > 1e-4 ||
        enableYear1Ramp !== initialRamp)) ||
    Math.abs(fixedMonthlyCosts - (project.fixedMonthlyCosts ?? 0)) > 1e-4 ||
    (supportsOpexInflation &&
      (adjustFixedCostsForInflation !== initialAdjustOpexInflation ||
        Math.abs(inflationRateAnnual - (project.inflationRateAnnual ?? 0)) >
          1e-6)) ||
    Math.abs(
      commercialVariableCostPercent -
        (project.commercialVariableCostPercent ?? 0)
    ) > 1e-6 ||
    Math.abs(debtAmount - (project.debtAmount ?? 0)) > 1e-4 ||
    Math.abs(
      loanRateAnnual -
        (project.loanRateAnnual ??
          Number(project.templateParams.annualLoanRate ?? 7.5))
    ) > 1e-6 ||
    Math.round(loanTermMonths) !==
      Math.round(
        project.loanTermMonths ??
          Number(project.templateParams.loanTermMonths ?? 180)
      ) ||
    Math.round(loanGraceMonths) !==
      Math.round(
        project.loanGraceMonths ??
          Number(project.templateParams.loanGraceMonths ?? 0)
      );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = name.trim() || project.name;
    const safeGrace = Math.min(
      Math.max(0, Math.round(loanGraceMonths)),
      Math.max(0, Math.round(loanTermMonths) - 1)
    );
    const safeCommercialVar = Math.max(
      0,
      Math.min(80, commercialVariableCostPercent)
    );
    const safeFixed = Math.max(0, fixedMonthlyCosts);
    const safeGrowth = Math.max(-50, Math.min(100, monthlyGrowthPercent));
    const safeDebt = Math.max(0, debtAmount);
    const safeTerm = Math.max(1, Math.round(loanTermMonths));

    const shouldReproject =
      reprojectOpenPeriods &&
      cashflowInputsChanged &&
      openOperatingPeriodsCount > 0;

    const reprojected = shouldReproject
      ? reprojectOpenPeriodsForEdit(project, {
          initialMonthlyRevenue: isOperatingBusiness
            ? Math.max(0, initialMonthlyRevenue)
            : undefined,
          monthlyGrowthPercent: safeGrowth,
          enableYear1Ramp: isOperatingBusiness
            ? enableYear1Ramp
              ? 1
              : 0
            : undefined,
          fixedMonthlyCosts: safeFixed,
          adjustFixedCostsForInflation: supportsOpexInflation
            ? adjustFixedCostsForInflation
            : undefined,
          inflationRateAnnual,
          commercialVariableCostPercent: safeCommercialVar,
          debtAmount: safeDebt,
          loanRateAnnual,
          loanTermMonths: safeTerm,
          loanGraceMonths: safeGrace,
        })
      : null;

    const updated: InvestmentProject = {
      ...project,
      name: cleanedName,
      description: description.trim(),
      discountRateAnnual,
      inflationRateAnnual,
      benchmarkRateAnnual,
      taxRateReference,
      applyIncomeTax,
      fixedMonthlyCosts: safeFixed > 0 ? safeFixed : project.fixedMonthlyCosts,
      adjustFixedCostsForInflation: supportsOpexInflation
        ? adjustFixedCostsForInflation
        : project.adjustFixedCostsForInflation,
      commercialVariableCostPercent: safeCommercialVar,
      variableMarginRatio:
        reprojected?.variableMarginRatio ?? project.variableMarginRatio,
      debtAmount: safeDebt,
      loanRateAnnual: safeDebt > 0 ? loanRateAnnual : project.loanRateAnnual,
      loanTermMonths: safeDebt > 0 ? safeTerm : project.loanTermMonths,
      loanGraceMonths: safeDebt > 0 ? safeGrace : 0,
      templateParams: {
        ...project.templateParams,
        ...(isOperatingBusiness
          ? {
              initialMonthlyRevenue: Math.max(0, initialMonthlyRevenue),
              enableYear1Ramp: enableYear1Ramp ? 1 : 0,
            }
          : {}),
        ...(supportsOpexInflation
          ? {
              adjustFixedCostsForInflation: adjustFixedCostsForInflation
                ? 1
                : 0,
            }
          : {}),
        monthlyGrowthPercent: safeGrowth,
        fixedMonthlyOpex:
          safeFixed > 0 ? safeFixed : project.templateParams.fixedMonthlyOpex,
        ...(project.templateType === "rental_property" && safeFixed > 0
          ? { monthlyOpex: safeFixed }
          : {}),
        ...(project.templateType === "short_term_rental" && safeFixed > 0
          ? { monthlyFixedOpex: safeFixed }
          : {}),
        commercialVariableCostPercent: safeCommercialVar,
        annualLoanRate: loanRateAnnual,
        loanTermMonths: safeTerm,
        loanGraceMonths: safeGrace,
        ...(reprojected
          ? { monthlyDebtService: reprojected.monthlyDebtService }
          : {}),
      },
      periods: reprojected ? reprojected.periods : project.periods,
      updatedAt: new Date().toISOString(),
    };
    onSave(updated);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-zinc-900/25 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-project-title"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-[#E5E7EB] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
          <div>
            <h2
              id="edit-project-title"
              className="text-sm font-semibold text-zinc-950"
            >
              Editar Supuestos del Proyecto
            </h2>
            <p className="text-[11px] text-zinc-500">
              Recalcula VAN, TIR, TIRM, DSCR, Equilibrio y Proyección en vivo sin
              perder tus meses cerrados ni datos reales.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel de edición"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form
          noValidate
          onSubmit={handleSubmit}
          className="flex flex-1 flex-col overflow-hidden"
        >
          <div className="investcore-scroll flex-1 space-y-5 overflow-y-auto px-5 py-4">
            {/* Identificación */}
            <div className="space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Identificación
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-zinc-700">
                  Nombre del Proyecto
                </span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-zinc-950 focus:border-[#2563EB] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-zinc-700">
                  Descripción Ejecutiva
                </span>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-zinc-800 focus:border-[#2563EB] focus:outline-none"
                />
              </label>
            </div>

            {/* Ventas y Crecimiento */}
            <div className="space-y-3 border-t border-[#E5E7EB] pt-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Ingresos y Crecimiento Proyectado
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {isOperatingBusiness && (
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-zinc-700">
                      Ingresos Mensuales Régimen ({project.currency})
                    </span>
                    <NumericInput
                      value={initialMonthlyRevenue}
                      currency={project.currency}
                      min={0}
                      onChange={setInitialMonthlyRevenue}
                      ariaLabel="Ingresos mensuales en régimen"
                      className="w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
                    />
                  </label>
                )}

                <label
                  className={`block space-y-1 ${
                    isOperatingBusiness ? "" : "sm:col-span-2"
                  }`}
                >
                  <span className="text-xs font-medium text-zinc-700">
                    Crecimiento Mensual Proyectado (% / mes)
                  </span>
                  <NumericInput
                    value={monthlyGrowthPercent}
                    decimals={2}
                    min={-50}
                    max={100}
                    onChange={setMonthlyGrowthPercent}
                    ariaLabel="Crecimiento mensual proyectado"
                    className="w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
                  />
                  <span className="block text-[10px] text-zinc-400">
                    Se aplica compuesto sobre los meses abiertos al guardar.
                  </span>
                </label>
              </div>

              {isOperatingBusiness && (
                <label className="flex items-center justify-between rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-xs">
                  <span className="font-medium text-zinc-700">
                    Rampa Comercial Año 1 (55% → 100% meses 1–12)
                  </span>
                  <input
                    type="checkbox"
                    checked={enableYear1Ramp}
                    onChange={(e) => setEnableYear1Ramp(e.target.checked)}
                    className="h-4 w-4 rounded border-zinc-300 text-[#2563EB] focus:ring-[#2563EB]"
                  />
                </label>
              )}
            </div>

            {/* Tasas e Impuestos */}
            <div className="space-y-3 border-t border-[#E5E7EB] pt-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Tasas, Benchmark y Fiscalidad
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-700">
                    <FinanceTerm termKey="wacc" label="WACC Anual (%)" />
                  </span>
                  <NumericInput
                    value={discountRateAnnual}
                    decimals={2}
                    min={0}
                    max={100}
                    onChange={setDiscountRateAnnual}
                    ariaLabel="WACC Anual"
                    className="w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-700">
                    Benchmark Pasivo (%)
                  </span>
                  <NumericInput
                    value={benchmarkRateAnnual}
                    decimals={2}
                    min={0}
                    max={100}
                    onChange={setBenchmarkRateAnnual}
                    ariaLabel="Tasa benchmark alternativa"
                    className="w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-700">
                    Inflación Anual (%)
                  </span>
                  <NumericInput
                    value={inflationRateAnnual}
                    decimals={2}
                    min={0}
                    max={300}
                    onChange={setInflationRateAnnual}
                    ariaLabel="Inflación anual"
                    className="w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-700">
                    Impuesto a la Renta (%)
                  </span>
                  <NumericInput
                    value={taxRateReference}
                    decimals={2}
                    min={0}
                    max={60}
                    onChange={setTaxRateReference}
                    ariaLabel="Tasa de impuesto a la renta"
                    className="w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
                  />
                </label>
              </div>

              <label className="flex items-center justify-between rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-xs">
                <span className="font-medium text-zinc-700">
                  Evaluar flujos después de impuestos (con arrastre de pérdidas)
                </span>
                <input
                  type="checkbox"
                  checked={applyIncomeTax}
                  onChange={(e) => setApplyIncomeTax(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 text-[#2563EB] focus:ring-[#2563EB]"
                />
              </label>
            </div>

            {/* Estructura Operativa & Deuda */}
            <div className="space-y-3 border-t border-[#E5E7EB] pt-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Estructura Operativa y Deuda ({project.currency})
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-700">
                    Gastos Fijos Operativos / Mes ({project.currency})
                  </span>
                  <NumericInput
                    value={fixedMonthlyCosts}
                    currency={project.currency}
                    min={0}
                    onChange={setFixedMonthlyCosts}
                    ariaLabel="Gastos fijos operativos mensuales"
                    className="w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
                  />
                  <span className="block text-[10px] text-zinc-400">
                    Solo alquiler, nómina fija y servicios (sin mercadería).
                  </span>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-700">
                    Gastos Variables Comerciales (%)
                  </span>
                  <NumericInput
                    value={commercialVariableCostPercent}
                    decimals={2}
                    min={0}
                    max={80}
                    onChange={setCommercialVariableCostPercent}
                    ariaLabel="Gastos variables comerciales sobre ventas"
                    className="w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
                  />
                  <span className="block text-[10px] text-zinc-400">
                    Ej. 3% POS, 5% comisiones, 10% delivery (0% si no aplica).
                  </span>
                </label>
              </div>

              {supportsOpexInflation && (
                <label className="flex items-start justify-between gap-3 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-xs">
                  <div>
                    <span className="font-medium text-zinc-800 block">
                      Ajustar gastos fijos anualmente por inflación (+
                      {inflationRateAnnual.toFixed(1)}%/año desde Año 2)
                    </span>
                    <span className="text-[10px] text-zinc-500">
                      Año 1 = base 1.0x; a partir del Mes 13 escala cada 12
                      meses según la inflación anual configurada arriba.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={adjustFixedCostsForInflation}
                    onChange={(e) =>
                      setAdjustFixedCostsForInflation(e.target.checked)
                    }
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-zinc-300 text-[#2563EB] focus:ring-[#2563EB]"
                  />
                </label>
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-700">
                    Deuda Financiera ({project.currency})
                  </span>
                  <NumericInput
                    value={debtAmount}
                    currency={project.currency}
                    min={0}
                    onChange={setDebtAmount}
                    ariaLabel="Deuda financiera"
                    className="w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-700">
                    Tasa Préstamo (%)
                  </span>
                  <NumericInput
                    value={loanRateAnnual}
                    decimals={2}
                    min={0}
                    max={80}
                    onChange={setLoanRateAnnual}
                    ariaLabel="Tasa anual del préstamo"
                    className="w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-700">
                    Plazo Préstamo (meses)
                  </span>
                  <NumericInput
                    value={loanTermMonths}
                    decimals={0}
                    min={1}
                    max={360}
                    onChange={setLoanTermMonths}
                    ariaLabel="Plazo del préstamo"
                    className="w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-700">
                    Gracia de Capital (meses)
                  </span>
                  <NumericInput
                    value={loanGraceMonths}
                    decimals={0}
                    min={0}
                    max={60}
                    onChange={setLoanGraceMonths}
                    ariaLabel="Meses de gracia de capital"
                    className="w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
                  />
                </label>
              </div>

              {openOperatingPeriodsCount > 0 && (
                <label className="flex items-start justify-between gap-3 rounded-md border border-blue-200/80 bg-blue-50/40 px-3 py-2.5 text-xs">
                  <div>
                    <span className="font-medium text-zinc-900 block">
                      Reproyectar {openOperatingPeriodsCount} meses abiertos al
                      guardar
                    </span>
                    <span className="text-[10px] text-zinc-500">
                      Actualiza ingresos y egresos planificados con el nuevo
                      crecimiento y costos, manteniendo intactos los meses
                      cerrados y reales.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={reprojectOpenPeriods}
                    onChange={(e) => setReprojectOpenPeriods(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-zinc-300 text-[#2563EB] focus:ring-[#2563EB]"
                  />
                </label>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 border-t border-[#E5E7EB] bg-[#FAFAFA] px-5 py-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Save className="h-3.5 w-3.5" />
              Guardar Cambios
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
