"use client";

import React, { useEffect, useState } from "react";
import { Save, X } from "lucide-react";
import type { InvestmentProject } from "@/types/investcore";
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
  const [fixedMonthlyCosts, setFixedMonthlyCosts] = useState(
    project.fixedMonthlyCosts ?? 0
  );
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

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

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
    const updated: InvestmentProject = {
      ...project,
      name: cleanedName,
      description: description.trim(),
      discountRateAnnual,
      inflationRateAnnual,
      benchmarkRateAnnual,
      taxRateReference,
      applyIncomeTax,
      fixedMonthlyCosts:
        fixedMonthlyCosts > 0 ? fixedMonthlyCosts : project.fixedMonthlyCosts,
      commercialVariableCostPercent: safeCommercialVar,
      debtAmount: debtAmount > 0 ? debtAmount : 0,
      loanRateAnnual: debtAmount > 0 ? loanRateAnnual : project.loanRateAnnual,
      loanTermMonths:
        debtAmount > 0
          ? Math.max(1, Math.round(loanTermMonths))
          : project.loanTermMonths,
      loanGraceMonths: debtAmount > 0 ? safeGrace : 0,
      templateParams: {
        ...project.templateParams,
        fixedMonthlyOpex:
          fixedMonthlyCosts > 0
            ? fixedMonthlyCosts
            : project.templateParams.fixedMonthlyOpex,
        commercialVariableCostPercent: safeCommercialVar,
        annualLoanRate: loanRateAnnual,
        loanTermMonths: Math.max(1, Math.round(loanTermMonths)),
        loanGraceMonths: safeGrace,
      },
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
              Recalcula VAN, TIR, TIRM, DSCR, Equilibrio y Benchmark en vivo sin
              perder tu ejecución real.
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
