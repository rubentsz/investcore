"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, RotateCcw, Save, X } from "lucide-react";
import type {
  BusinessSectorPreset,
  CountryCode,
  CurrencyCode,
  InvestmentProject,
  ProductMixItem,
} from "@/types/investcore";
import {
  COUNTRIES,
  CURRENCIES,
  formatCurrency,
  formatPercent,
  getDefaultInflationRate,
} from "@/lib/currency";
import {
  type AnyTemplateParams,
  type FinancialInvestmentParams,
  type FixAndFlipParams,
  type OperatingBusinessParams,
  type RealEstateDevParams,
  type RentalPropertyParams,
  type ShortTermRentalParams,
  TEMPLATE_CATALOG,
  buildOperatingBusinessPresetParams,
  hydrateTemplateParamsForEdit,
  rebuildProjectFromEditedParams,
} from "@/lib/templates";
import { evaluateProject } from "@/lib/finance-engine";
import { NumericInput } from "./NumericInput";
import { FinanceTerm } from "./FinanceTerm";
import { TemplateParameterFields } from "./TemplateParameterFields";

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
  const initialParams = useMemo(
    () => hydrateTemplateParamsForEdit(project),
    [project]
  );

  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description);
  const [country, setCountry] = useState<CountryCode>(project.country);
  const [currency, setCurrency] = useState<CurrencyCode>(project.currency);
  const [startDate, setStartDate] = useState(project.startDate);
  const [discountRateAnnual, setDiscountRateAnnual] = useState(
    project.discountRateAnnual
  );
  const [inflationRateAnnual, setInflationRateAnnual] = useState(
    project.inflationRateAnnual ?? getDefaultInflationRate(project.currency)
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
  const [params, setParams] = useState<AnyTemplateParams>(initialParams);
  const [reprojectPeriods, setReprojectPeriods] = useState(true);
  const [preserveClosedAndActuals, setPreserveClosedAndActuals] =
    useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const closedOrActualCount = useMemo(
    () =>
      project.periods.filter(
        (p) =>
          p.status === "closed" ||
          p.actualInflow !== null ||
          p.actualOutflow !== null
      ).length,
    [project.periods]
  );

  const templateMeta = TEMPLATE_CATALOG.find(
    (t) => t.type === project.templateType
  );
  const countryCfg = COUNTRIES[country];

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const modelParamsChanged = useMemo(() => {
    if (
      currency !== project.currency ||
      startDate !== project.startDate ||
      Math.abs(inflationRateAnnual - (project.inflationRateAnnual ?? 0)) > 1e-6
    ) {
      return true;
    }
    return JSON.stringify(params) !== JSON.stringify(initialParams);
  }, [
    currency,
    project.currency,
    startDate,
    project.startDate,
    inflationRateAnnual,
    project.inflationRateAnnual,
    params,
    initialParams,
  ]);

  const previewEval = useMemo(() => {
    const draft = rebuildProjectFromEditedParams(project, {
      name,
      description,
      country,
      currency,
      startDate,
      discountRateAnnual,
      inflationRateAnnual,
      benchmarkRateAnnual,
      taxRateReference,
      applyIncomeTax,
      params,
      reprojectPeriods: reprojectPeriods && modelParamsChanged,
      preserveClosedAndActuals,
      timestamp: project.updatedAt,
    });
    return {
      draft,
      ev: evaluateProject(draft),
    };
  }, [
    project,
    name,
    description,
    country,
    currency,
    startDate,
    discountRateAnnual,
    inflationRateAnnual,
    benchmarkRateAnnual,
    taxRateReference,
    applyIncomeTax,
    params,
    reprojectPeriods,
    modelParamsChanged,
    preserveClosedAndActuals,
  ]);

  if (!open) return null;

  const updateParam = (
    key: string,
    value: number | string | ProductMixItem[]
  ) => {
    setFormError(null);
    setParams((prev) => ({ ...prev, [key]: value }) as AnyTemplateParams);
  };

  const handleCountryChange = (nextCountry: CountryCode) => {
    setCountry(nextCountry);
    const cfg = COUNTRIES[nextCountry];
    setTaxRateReference(cfg.incomeTaxRate);
  };

  const handleCurrencyChange = (nextCurrency: CurrencyCode) => {
    setCurrency(nextCurrency);
    const nextInflation = getDefaultInflationRate(nextCurrency);
    setInflationRateAnnual(nextInflation);
    if (project.templateType === "financial_investment") {
      setParams(
        (prev) =>
          ({
            ...prev,
            expectedInflationPercent: nextInflation,
          }) as AnyTemplateParams
      );
    }
  };

  const handleInflationChange = (nextVal: number) => {
    setInflationRateAnnual(nextVal);
    if (project.templateType === "financial_investment") {
      setParams(
        (prev) =>
          ({
            ...prev,
            expectedInflationPercent: nextVal,
          }) as AnyTemplateParams
      );
    }
  };

  const handleBusinessPresetSelect = (presetId: BusinessSectorPreset) => {
    setFormError(null);
    setParams(buildOperatingBusinessPresetParams(presetId, currency));
  };

  const handleResetToCurrent = () => {
    setFormError(null);
    setName(project.name);
    setDescription(project.description);
    setCountry(project.country);
    setCurrency(project.currency);
    setStartDate(project.startDate);
    setDiscountRateAnnual(project.discountRateAnnual);
    setInflationRateAnnual(
      project.inflationRateAnnual ?? getDefaultInflationRate(project.currency)
    );
    setBenchmarkRateAnnual(project.benchmarkRateAnnual ?? 6.5);
    setTaxRateReference(project.taxRateReference);
    setApplyIncomeTax(Boolean(project.applyIncomeTax));
    setParams(initialParams);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim()) {
      setFormError("Ingresa un nombre para el proyecto antes de guardar.");
      return;
    }

    if (!startDate || !/^\d{4}-\d{2}$/.test(startDate)) {
      setFormError("Selecciona un mes de inicio válido (Año-Mes).");
      return;
    }

    if (project.templateType === "real_estate_dev") {
      const p = params as RealEstateDevParams;
      if (p.sellableAreaM2 <= 0) {
        setFormError("La superficie vendible (m²) debe ser mayor a 0.");
        return;
      }
      if (p.durationMonths < 3) {
        setFormError("La duración de obra debe ser de al menos 3 meses.");
        return;
      }
    } else if (project.templateType === "rental_property") {
      const p = params as RentalPropertyParams;
      if (p.horizonMonths < 3) {
        setFormError("El horizonte de evaluación debe ser de al menos 3 meses.");
        return;
      }
    } else if (project.templateType === "short_term_rental") {
      const p = params as ShortTermRentalParams;
      if (p.horizonMonths < 3) {
        setFormError("El horizonte de evaluación debe ser de al menos 3 meses.");
        return;
      }
      if (p.adrNightly <= 0) {
        setFormError("La tarifa diaria promedio (ADR) debe ser mayor a 0.");
        return;
      }
    } else if (project.templateType === "fix_and_flip") {
      const p = params as FixAndFlipParams;
      if (p.holdingMonths < 2) {
        setFormError(
          "El plazo de remodelación y venta debe ser de al menos 2 meses."
        );
        return;
      }
      if (p.purchasePrice <= 0 || p.targetSalePrice <= 0) {
        setFormError(
          "El precio de compra y el precio objetivo de venta deben ser mayores a 0."
        );
        return;
      }
    } else if (project.templateType === "operating_business") {
      const p = params as OperatingBusinessParams;
      if (p.horizonMonths < 3) {
        setFormError("El horizonte de evaluación debe ser de al menos 3 meses.");
        return;
      }
    } else if (project.templateType === "financial_investment") {
      const p = params as FinancialInvestmentParams;
      if (p.horizonMonths < 3) {
        setFormError("El plazo de inversión debe ser de al menos 3 meses.");
        return;
      }
      if (p.initialCapital <= 0 && p.monthlyContribution <= 0) {
        setFormError(
          "Ingresa un capital inicial o un aporte mensual mayor a 0."
        );
        return;
      }
    }

    const updated = rebuildProjectFromEditedParams(project, {
      name,
      description,
      country,
      currency,
      startDate,
      discountRateAnnual,
      inflationRateAnnual,
      benchmarkRateAnnual,
      taxRateReference,
      applyIncomeTax,
      params,
      reprojectPeriods: reprojectPeriods && modelParamsChanged,
      preserveClosedAndActuals,
      timestamp: new Date().toISOString(),
    });

    onSave(updated);
    onClose();
  };

  const simEv = previewEval.ev;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-zinc-900/25 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-project-title"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col border-l border-[#E5E7EB] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="edit-project-title"
                className="text-sm font-semibold text-zinc-950"
              >
                Editar Todas las Variables del Proyecto
              </h2>
              {templateMeta && (
                <span className="rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-0.5 text-[10px] font-medium text-zinc-600">
                  {templateMeta.shortTitle}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Modifica cualquier parámetro inicial del modelo y recalcula VAN,
              TIR, CAPEX, Caja Disponible y Proyección en vivo.
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleResetToCurrent}
              title="Restaurar valores guardados actualmente"
              className="inline-flex h-7 items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2 text-[11px] font-medium text-zinc-600 hover:bg-[#FAFAFA] hover:text-zinc-900"
            >
              <RotateCcw className="h-3 w-3" />
              Restaurar
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar panel de edición"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Live Quantitative Simulation Strip */}
        <div className="grid grid-cols-2 gap-2 border-b border-[#E5E7EB] bg-[#FAFAFA] px-5 py-2.5 sm:grid-cols-4">
          <div>
            <div className="text-[10px] font-medium text-zinc-500">
              VAN Simulado
            </div>
            <div
              className={`text-xs font-semibold tabular-nums ${
                simEv.forecastNPV >= 0 ? "text-[#10B981]" : "text-[#EF4444]"
              }`}
            >
              {formatCurrency(simEv.forecastNPV, currency, {
                compact: true,
                signed: true,
              })}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-medium text-zinc-500">
              TIR / TIRM Anual
            </div>
            <div className="text-xs font-semibold tabular-nums text-zinc-950">
              {formatPercent(simEv.forecastIRRAnnual)}{" "}
              <span className="font-normal text-zinc-400">
                ({formatPercent(simEv.forecastMIRRAnnual)})
              </span>
            </div>
          </div>
          <div>
            <div className="text-[10px] font-medium text-zinc-500">
              CAPEX Total
            </div>
            <div className="text-xs font-semibold tabular-nums text-zinc-900">
              {formatCurrency(simEv.capexPlanned, currency, { compact: true })}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-medium text-zinc-500">
              Períodos / Deuda
            </div>
            <div className="text-xs font-semibold tabular-nums text-zinc-900">
              {simEv.totalPeriodsCount} pers. ·{" "}
              <span className="text-[#0284C7]">
                {(previewEval.draft.debtAmount ?? 0) > 0
                  ? formatCurrency(
                      previewEval.draft.debtAmount ?? 0,
                      currency,
                      { compact: true }
                    )
                  : "0% deuda"}
              </span>
            </div>
          </div>
        </div>

        {/* Form Body */}
        <form
          noValidate
          onSubmit={handleSubmit}
          className="flex flex-1 flex-col overflow-hidden"
        >
          <div className="investcore-scroll flex-1 space-y-6 overflow-y-auto px-5 py-4">
            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50/70 px-3 py-2.5 text-xs text-[#EF4444]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="font-medium">{formError}</span>
              </div>
            )}

            {/* 1. Identificación, País, Divisa y Fecha */}
            <div className="space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                1. Identificación, País, Divisa y Fecha de Inicio
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-xs font-medium text-zinc-700">
                    Nombre del Proyecto
                  </span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setFormError(null);
                      setName(e.target.value);
                    }}
                    className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-zinc-950 focus:border-[#2563EB] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1 sm:col-span-2">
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

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-700">
                    País / Marco Tributario
                  </span>
                  <select
                    value={country}
                    onChange={(e) =>
                      handleCountryChange(e.target.value as CountryCode)
                    }
                    className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
                  >
                    {Object.values(COUNTRIES).map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name} ({c.defaultCurrency})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-700">
                    Moneda Base del Proyecto
                  </span>
                  <select
                    value={currency}
                    onChange={(e) =>
                      handleCurrencyChange(e.target.value as CurrencyCode)
                    }
                    className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
                  >
                    {Object.values(CURRENCIES).map((cur) => (
                      <option key={cur.code} value={cur.code}>
                        {cur.code} — {cur.name} ({cur.symbol})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-700">
                    Mes de Inicio (Mes 0)
                  </span>
                  <input
                    type="month"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-xs tabular-nums text-zinc-900 focus:border-[#2563EB] focus:outline-none"
                  />
                </label>

                <div className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-[10.5px] text-zinc-600 flex items-center">
                  <span>
                    <strong className="text-zinc-800">
                      Ref. {countryCfg.name}:
                    </strong>{" "}
                    {countryCfg.incomeTaxNote}
                  </span>
                </div>
              </div>
            </div>

            {/* 2. Tasas, Benchmark y Fiscalidad */}
            <div className="space-y-3 border-t border-[#E5E7EB] pt-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                2. Tasas, Benchmark y Fiscalidad
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-700">
                    <FinanceTerm termKey="wacc" label="WACC (%)" />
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
                    Inflación (%)
                  </span>
                  <NumericInput
                    value={inflationRateAnnual}
                    decimals={2}
                    min={0}
                    max={300}
                    onChange={handleInflationChange}
                    ariaLabel="Inflación anual"
                    className="w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-700">
                    Benchmark (%)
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
                    Imp. Renta (%)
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

            {/* 3. ALL Template-Specific Initial Quantitative Parameters */}
            <div className="space-y-3 border-t border-[#E5E7EB] pt-4">
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  3. Variables Iniciales del Modelo ({currency})
                </div>
                {modelParamsChanged && (
                  <span className="rounded bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-[#2563EB]">
                    Cambios pendientes
                  </span>
                )}
              </div>

              <TemplateParameterFields
                templateType={project.templateType}
                params={params}
                currency={currency}
                inflationRateAnnual={inflationRateAnnual}
                onChange={updateParam}
                onSelectBusinessPreset={handleBusinessPresetSelect}
                onInflationSync={setInflationRateAnnual}
              />
            </div>

            {/* 4. Reprojection & Actuals Preservation Controls */}
            <div className="space-y-2 border-t border-[#E5E7EB] pt-4">
              <label className="flex items-start justify-between gap-3 rounded-md border border-blue-200/80 bg-blue-50/40 px-3 py-2.5 text-xs">
                <div>
                  <span className="font-medium text-zinc-900 block">
                    Recalcular tabla de flujos planificados con las nuevas
                    variables
                  </span>
                  <span className="text-[10px] text-zinc-500">
                    Reconstruye los períodos planificados (incl. Mes 0,
                    préstamo/escrow, curva de obra, horizonte e inflación) al
                    guardar.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={reprojectPeriods}
                  onChange={(e) => setReprojectPeriods(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-zinc-300 text-[#2563EB] focus:ring-[#2563EB]"
                />
              </label>

              {reprojectPeriods && closedOrActualCount > 0 && (
                <label className="flex items-start justify-between gap-3 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-xs">
                  <div>
                    <span className="font-medium text-zinc-800 block">
                      Conservar {closedOrActualCount} período
                      {closedOrActualCount === 1 ? "" : "s"} cerrado
                      {closedOrActualCount === 1 ? "" : "s"} y valores reales
                      cargados
                    </span>
                    <span className="text-[10px] text-zinc-500">
                      Mantiene intactos los cierres, ingresos/egresos reales y
                      notas justificativas registradas; desmarca solo si quieres
                      reiniciar el seguimiento real desde cero.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={preserveClosedAndActuals}
                    onChange={(e) =>
                      setPreserveClosedAndActuals(e.target.checked)
                    }
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-zinc-300 text-[#2563EB] focus:ring-[#2563EB]"
                  />
                </label>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-2 border-t border-[#E5E7EB] bg-[#FAFAFA] px-5 py-3">
            <span className="text-[11px] text-zinc-500">
              {modelParamsChanged && reprojectPeriods
                ? "Se reproyectarán los flujos al guardar"
                : "Solo se actualizarán tasas y metadatos"}
            </span>
            <div className="flex items-center gap-2">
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
          </div>
        </form>
      </div>
    </div>
  );
}
