"use client";

import React, { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  Hammer,
  Home,
  KeyRound,
  Landmark,
  Store,
} from "lucide-react";
import type {
  BusinessSectorPreset,
  CountryCode,
  CurrencyCode,
  ProductMixItem,
  ProjectTemplateType,
} from "@/types/investcore";
import { useInvestCore } from "@/context/InvestCoreContext";
import {
  COUNTRIES,
  CURRENCIES,
  formatCurrency,
  formatMonths,
  formatPercent,
  getDefaultInflationRate,
  getRecommendedDiscountRate,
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
  createProjectFromTemplate,
  getDefaultTemplateParams,
} from "@/lib/templates";
import {
  calculateProductMixSummary,
  evaluateProject,
} from "@/lib/finance-engine";
import { FinanceTerm } from "@/components/FinanceTerm";
import { NumericInput } from "@/components/NumericInput";
import { TemplateParameterFields } from "@/components/TemplateParameterFields";

const TEMPLATE_ICONS: Record<
  ProjectTemplateType,
  React.ComponentType<{ className?: string }>
> = {
  real_estate_dev: Building2,
  rental_property: Home,
  short_term_rental: KeyRound,
  fix_and_flip: Hammer,
  operating_business: Store,
  financial_investment: Landmark,
};

function getDefaultName(templateType: ProjectTemplateType): string {
  switch (templateType) {
    case "real_estate_dev":
      return "Desarrollo Residencial Nuevo";
    case "rental_property":
      return "Departamento de Renta";
    case "short_term_rental":
      return "Unidad Airbnb / Renta Temporal";
    case "fix_and_flip":
      return "Operación Fix & Flip Residencial";
    case "operating_business":
      return "Unidad Comercial / Operativa";
    case "financial_investment":
      return "Cartera de Renta Fija / Compuesta";
  }
}

function normalizeProductMixTo100(items: ProductMixItem[]): ProductMixItem[] {
  if (items.length === 0) return items;
  const total = items.reduce((s, it) => s + Math.max(0, it.salesSharePercent), 0);
  if (Math.abs(total - 100) < 0.05) return items;
  if (total <= 0) {
    const equal = Math.round((100 / items.length) * 10) / 10;
    return items.map((it, idx) => ({
      ...it,
      salesSharePercent:
        idx === items.length - 1
          ? Math.round((100 - equal * (items.length - 1)) * 10) / 10
          : equal,
    }));
  }
  let running = 0;
  return items.map((it, idx) => {
    if (idx === items.length - 1) {
      return {
        ...it,
        salesSharePercent: Math.max(0, Math.round((100 - running) * 10) / 10),
      };
    }
    const scaled =
      Math.round(((Math.max(0, it.salesSharePercent) / total) * 100) * 10) / 10;
    running += scaled;
    return { ...it, salesSharePercent: scaled };
  });
}

export default function NewProjectPage() {
  const router = useRouter();
  const { addProject } = useInvestCore();

  const [templateType, setTemplateType] =
    useState<ProjectTemplateType>("real_estate_dev");
  const [country, setCountry] = useState<CountryCode>("PY");
  const [currency, setCurrency] = useState<CurrencyCode>("PYG");
  const [name, setName] = useState("Torre Lapacho — Desarrollo en Pozo");
  const [description, setDescription] = useState(
    "Proyecto generado con motor cuantitativo InvestCore."
  );
  const [startDate, setStartDate] = useState("2026-08");
  const [discountRateAnnual, setDiscountRateAnnual] = useState<number>(() =>
    getRecommendedDiscountRate("PY", "real_estate_dev")
  );
  const [inflationRateAnnual, setInflationRateAnnual] = useState<number>(() =>
    getDefaultInflationRate("PYG")
  );
  const [benchmarkRateAnnual, setBenchmarkRateAnnual] = useState<number>(6.5);
  const [params, setParams] = useState<AnyTemplateParams>(() =>
    getDefaultTemplateParams("real_estate_dev", "PYG")
  );
  const [formError, setFormError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  const reportFormError = (message: string) => {
    setFormError(message);
    requestAnimationFrame(() => {
      errorRef.current?.focus();
    });
  };

  const countryCfg = COUNTRIES[country];

  const buildSyncedDefaults = (
    nextType: ProjectTemplateType,
    nextCurrency: CurrencyCode,
    nextInflation: number
  ): AnyTemplateParams => {
    const defaults = getDefaultTemplateParams(nextType, nextCurrency);
    if (nextType === "financial_investment") {
      return {
        ...(defaults as FinancialInvestmentParams),
        expectedInflationPercent: nextInflation,
      };
    }
    return defaults;
  };

  const handleTemplateSelect = (nextType: ProjectTemplateType) => {
    setFormError(null);
    setTemplateType(nextType);
    setDiscountRateAnnual(getRecommendedDiscountRate(country, nextType));
    setParams(buildSyncedDefaults(nextType, currency, inflationRateAnnual));
    setName(getDefaultName(nextType));
  };

  const handleCountryChange = (nextCountry: CountryCode) => {
    setFormError(null);
    const cfg = COUNTRIES[nextCountry];
    const nextInflation = getDefaultInflationRate(cfg.defaultCurrency);
    setCountry(nextCountry);
    setCurrency(cfg.defaultCurrency);
    setDiscountRateAnnual(
      getRecommendedDiscountRate(nextCountry, templateType)
    );
    setInflationRateAnnual(nextInflation);
    setParams(
      buildSyncedDefaults(templateType, cfg.defaultCurrency, nextInflation)
    );
  };

  const handleCurrencyChange = (nextCurrency: CurrencyCode) => {
    setFormError(null);
    const nextInflation = getDefaultInflationRate(nextCurrency);
    setCurrency(nextCurrency);
    setInflationRateAnnual(nextInflation);
    setParams(buildSyncedDefaults(templateType, nextCurrency, nextInflation));
  };

  const handleInflationChange = (nextInflation: number) => {
    setFormError(null);
    setInflationRateAnnual(nextInflation);
    if (templateType === "financial_investment") {
      setParams((prev) => ({
        ...(prev as FinancialInvestmentParams),
        expectedInflationPercent: nextInflation,
      }));
    }
  };

  const handleBusinessPresetSelect = (presetId: BusinessSectorPreset) => {
    setFormError(null);
    setParams(buildOperatingBusinessPresetParams(presetId, currency));
  };

  const updateParam = (
    key: string,
    value: number | string | ProductMixItem[]
  ) => {
    setFormError(null);
    setParams((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "productMix" && Array.isArray(value)) {
        const mixSummary = calculateProductMixSummary(value);
        return {
          ...next,
          variableCostPercent: mixSummary.weightedVariableCostPercent,
        } as OperatingBusinessParams;
      }
      return next as AnyTemplateParams;
    });
  };

  // Real-time quantitative preview powered by pure finance-engine.ts
  const preview = useMemo(() => {
    const draftProject = createProjectFromTemplate({
      id: "preview-draft",
      name: name || "Vista Previa",
      description,
      templateType,
      country,
      currency,
      startDate,
      discountRateAnnual,
      inflationRateAnnual,
      benchmarkRateAnnual,
      params,
    });
    const evaluation = evaluateProject(draftProject);
    return { draftProject, evaluation };
  }, [
    name,
    description,
    templateType,
    country,
    currency,
    startDate,
    discountRateAnnual,
    inflationRateAnnual,
    benchmarkRateAnnual,
    params,
  ]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim()) {
      reportFormError("Ingresa un nombre para el proyecto antes de continuar.");
      return;
    }

    if (!startDate || !/^\d{4}-\d{2}$/.test(startDate)) {
      reportFormError("Selecciona un mes de inicio válido (Año-Mes).");
      return;
    }

    let finalParams: AnyTemplateParams = params;

    if (templateType === "real_estate_dev") {
      const p = params as RealEstateDevParams;
      if (p.sellableAreaM2 <= 0) {
        reportFormError("La superficie vendible (m²) debe ser mayor a 0.");
        return;
      }
      if (p.durationMonths < 3) {
        reportFormError("La duración de obra debe ser de al menos 3 meses.");
        return;
      }
    } else if (templateType === "rental_property") {
      const p = params as RentalPropertyParams;
      if (p.horizonMonths < 3) {
        reportFormError("El horizonte de evaluación debe ser de al menos 3 meses.");
        return;
      }
    } else if (templateType === "short_term_rental") {
      const p = params as ShortTermRentalParams;
      if (p.horizonMonths < 3) {
        reportFormError("El horizonte de evaluación debe ser de al menos 3 meses.");
        return;
      }
      if (p.adrNightly <= 0) {
        reportFormError("La tarifa diaria promedio (ADR) debe ser mayor a 0.");
        return;
      }
    } else if (templateType === "fix_and_flip") {
      const p = params as FixAndFlipParams;
      if (p.holdingMonths < 2) {
        reportFormError("El plazo de remodelación y venta debe ser de al menos 2 meses.");
        return;
      }
      if (p.purchasePrice <= 0 || p.targetSalePrice <= 0) {
        reportFormError("El precio de compra y el precio objetivo de venta deben ser mayores a 0.");
        return;
      }
    } else if (templateType === "operating_business") {
      const p = params as OperatingBusinessParams;
      if (p.horizonMonths < 3) {
        reportFormError("El horizonte de evaluación debe ser de al menos 3 meses.");
        return;
      }
      // Smart non-blocking normalization of Product Mix to 100%
      const normalizedMix = normalizeProductMixTo100(p.productMix);
      const summary = calculateProductMixSummary(normalizedMix);
      finalParams = {
        ...p,
        productMix: normalizedMix,
        variableCostPercent: summary.weightedVariableCostPercent,
      };
    } else if (templateType === "financial_investment") {
      const p = params as FinancialInvestmentParams;
      if (p.horizonMonths < 3) {
        reportFormError("El plazo de inversión debe ser de al menos 3 meses.");
        return;
      }
      if (p.initialCapital <= 0 && p.monthlyContribution <= 0) {
        reportFormError(
          "Ingresa un capital inicial o un aporte mensual mayor a 0."
        );
        return;
      }
    }

    const id = `proj-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    const finalProject = createProjectFromTemplate({
      id,
      name: name.trim(),
      description,
      templateType,
      country,
      currency,
      startDate,
      discountRateAnnual,
      inflationRateAnnual,
      benchmarkRateAnnual,
      params: finalParams,
      timestamp: new Date().toISOString(),
    });
    addProject(finalProject);
    router.push(`/proyectos/${finalProject.id}`);
  };

  const ev = preview.evaluation;
  const showHurdleRateNotice =
    ev.baselineNPV < 0 &&
    ev.baselineTotalNet > 0 &&
    ev.baselineIRRAnnual !== null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="border-b border-[#E5E7EB] pb-5">
        <h1 className="text-xl font-semibold tracking-tight text-zinc-950 sm:text-2xl">
          Nuevo Proyecto de Inversión
        </h1>
        <p className="mt-1 text-xs text-zinc-500 sm:text-sm">
          Selecciona una de las 6 plantillas sectoriales, configura país, moneda,
          financiamiento o mix de productos, y genera la curva mensual de Mes 0 a
          Mes N.
        </p>
      </div>

      {/* Step 1: Template Cards */}
      <section aria-label="Plantillas de inversión">
        <div className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-zinc-500">
          1. Plantilla de Modelo Financiero (6 Modelos)
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TEMPLATE_CATALOG.map((tpl) => {
            const Icon = TEMPLATE_ICONS[tpl.type];
            const selected = templateType === tpl.type;
            return (
              <button
                key={tpl.type}
                type="button"
                onClick={() => handleTemplateSelect(tpl.type)}
                className={`flex flex-col justify-between rounded-lg border p-4 text-left transition-all ${
                  selected
                    ? "border-[#2563EB] bg-blue-50/20 ring-1 ring-[#2563EB]/20"
                    : "border-[#E5E7EB] bg-white hover:border-zinc-300 hover:bg-[#FAFAFA]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-md border ${
                        selected
                          ? "border-blue-200 bg-blue-50 text-[#2563EB]"
                          : "border-[#E5E7EB] bg-[#FAFAFA] text-zinc-600"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    {selected && (
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#2563EB] text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </div>

                  <h2 className="mt-3 text-sm font-semibold text-zinc-950">
                    {tpl.title}
                  </h2>
                  <p className="text-[11px] font-medium text-zinc-500">
                    {tpl.subtitle}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                    {tpl.description}
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap gap-1 pt-2 border-t border-[#E5E7EB]/70">
                  {tpl.keyMetrics.map((m) => (
                    <span
                      key={m}
                      className="rounded bg-[#FAFAFA] border border-[#E5E7EB] px-1.5 py-0.5 text-[10px] font-medium text-zinc-600"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Split: Form (Left) + Real-Time Quantitative Preview (Right) */}
      <form
        noValidate
        onSubmit={handleCreate}
        className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start"
      >
        {/* Left Form Column */}
        <div className="space-y-6 lg:col-span-7">
          {formError && (
            <div
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              aria-live="polite"
              className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50/60 px-4 py-3 text-xs text-[#EF4444] focus:outline-none focus:ring-2 focus:ring-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="font-medium">{formError}</span>
            </div>
          )}

          {/* Step 2: General & Regional Settings */}
          <div className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              2. Identificación, País y Divisa
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                  placeholder="Ej. Edificio Aurora — Asunción"
                  className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-zinc-950 focus:border-[#2563EB] focus:outline-none"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-medium text-zinc-700">
                  Descripción / Alcance
                </span>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Breve resumen ejecutivo del proyecto..."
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

              <label className="block space-y-1">
                <span className="text-xs font-medium text-zinc-700">
                  <FinanceTerm
                    termKey="wacc"
                    label="Tasa de Descuento Anual (%)"
                  />
                </span>
                <NumericInput
                  value={discountRateAnnual}
                  decimals={2}
                  min={0}
                  max={100}
                  ariaLabel="Tasa de descuento anual"
                  onChange={setDiscountRateAnnual}
                  className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-zinc-700">
                  Inflación Anual Esperada ({currency}, %)
                </span>
                <NumericInput
                  value={inflationRateAnnual}
                  decimals={2}
                  min={0}
                  max={300}
                  ariaLabel="Inflación anual esperada"
                  onChange={handleInflationChange}
                  className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
                />
                <span className="block text-[10px] text-zinc-400">
                  Autoajustada según la divisa ({currency}); se usa en OPEX y
                  retorno real.
                </span>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-zinc-700">
                  Alternativa Pasiva / Benchmark (%)
                </span>
                <NumericInput
                  value={benchmarkRateAnnual}
                  decimals={2}
                  min={0}
                  max={100}
                  ariaLabel="Tasa de alternativa pasiva benchmark"
                  onChange={setBenchmarkRateAnnual}
                  className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
                />
                <span className="block text-[10px] text-zinc-400">
                  Para comparar contra plazo fijo o bonos del tesoro.
                </span>
              </label>
            </div>

            <div className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5 text-[11px] text-zinc-600">
              <strong className="font-semibold text-zinc-800">
                Referencia Fiscal {countryCfg.name}:
              </strong>{" "}
              {countryCfg.vatNote} · {countryCfg.incomeTaxNote}.
            </div>
          </div>

          {/* Step 3: Template-specific parameters */}
          <div className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              3. Parámetros Cuantitativos ({currency})
            </div>

            <TemplateParameterFields
              templateType={templateType}
              params={params}
              currency={currency}
              inflationRateAnnual={inflationRateAnnual}
              onChange={updateParam}
              onSelectBusinessPreset={handleBusinessPresetSelect}
              onInflationSync={setInflationRateAnnual}
            />
          </div>
        </div>

        {/* Right Sticky Quantitative Preview Panel */}
        <div className="space-y-4 lg:col-span-5 lg:sticky lg:top-20">
          <div className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <div>
                <h2 className="text-sm font-semibold text-zinc-950">
                  Simulación en Tiempo Real
                </h2>
                <p className="text-[11px] text-zinc-500">
                  Calculado con motor determinístico ({ev.totalPeriodsCount}{" "}
                  períodos)
                </p>
              </div>
              <span className="rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-700">
                {currency}
              </span>
            </div>

            {showHurdleRateNotice && (
              <div className="flex items-start gap-2 rounded-md border border-red-200/80 bg-red-50/50 p-3 text-[11px] leading-relaxed text-zinc-700">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#EF4444]" />
                <div>
                  <strong className="font-semibold text-[#EF4444]">
                    VAN negativo por tasa de descuento exigida:
                  </strong>{" "}
                  el proyecto genera ganancia nominal positiva (
                  <span className="tabular-nums font-medium">
                    {formatCurrency(ev.baselineTotalNet, currency, {
                      compact: true,
                      signed: true,
                    })}
                  </span>
                  ), pero su TIR (
                  <span className="tabular-nums font-medium">
                    {formatPercent(ev.baselineIRRAnnual)}
                  </span>
                  ) es menor que tu tasa de descuento (
                  <span className="tabular-nums font-medium">
                    {discountRateAnnual}%
                  </span>
                  ).
                </div>
              </div>
            )}

            {/* Key simulated metrics */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-3">
                <div className="text-[11px] text-zinc-500">
                  <FinanceTerm termKey="tir" label="TIR Anual Proyectada" />
                </div>
                <div
                  className={`mt-1 text-lg font-semibold tabular-nums ${
                    ev.baselineIRRAnnual !== null &&
                    ev.baselineIRRAnnual * 100 >= discountRateAnnual
                      ? "text-[#10B981]"
                      : "text-zinc-950"
                  }`}
                >
                  {formatPercent(ev.baselineIRRAnnual)}
                </div>
                {ev.baselineMIRRAnnual !== null && (
                  <div className="text-[10px] text-zinc-400 tabular-nums">
                    <FinanceTerm termKey="tirm" label="TIRM" showIcon={false} />:{" "}
                    {formatPercent(ev.baselineMIRRAnnual)}
                  </div>
                )}
              </div>

              <div className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-3">
                <div className="text-[11px] text-zinc-500">
                  <FinanceTerm termKey="van" label="VAN (NPV)" />
                </div>
                <div
                  className={`mt-1 text-lg font-semibold tabular-nums ${
                    ev.baselineNPV >= 0 ? "text-[#10B981]" : "text-[#EF4444]"
                  }`}
                >
                  {formatCurrency(ev.baselineNPV, currency, {
                    compact: true,
                    signed: true,
                  })}
                </div>
              </div>

              <div className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-3">
                <div className="text-[11px] text-zinc-500">
                  <FinanceTerm
                    termKey="payback-simple"
                    label="Payback Simple"
                  />
                </div>
                <div className="mt-1 text-sm font-semibold tabular-nums text-zinc-950">
                  {formatMonths(ev.baselineSimplePayback)}
                </div>
                <div className="text-[10px] text-zinc-400 tabular-nums">
                  Desc.: {formatMonths(ev.baselineDiscountedPayback)}
                </div>
              </div>

              <div className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-3">
                <div className="text-[11px] text-zinc-500">
                  <FinanceTerm termKey="roi" label="ROI Total" />
                </div>
                <div className="mt-1 text-sm font-semibold tabular-nums text-zinc-950">
                  {formatPercent(ev.baselineTotalROI)}
                </div>
                <div className="text-[10px] text-zinc-400 tabular-nums">
                  Anualizado: {formatPercent(ev.baselineAnnualizedROI)}
                </div>
              </div>
            </div>

            {/* Template-specific highlight rows */}
            <div className="divide-y divide-[#E5E7EB] rounded-md border border-[#E5E7EB] text-xs">
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-zinc-500">CAPEX Presupuestado</span>
                <span className="font-semibold tabular-nums text-zinc-900">
                  {formatCurrency(ev.capexPlanned, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-zinc-500">Flujo Neto Total</span>
                <span
                  className={`font-semibold tabular-nums ${
                    ev.baselineTotalNet >= 0
                      ? "text-[#10B981]"
                      : "text-[#EF4444]"
                  }`}
                >
                  {formatCurrency(ev.baselineTotalNet, currency, {
                    signed: true,
                  })}
                </span>
              </div>

              {ev.dscrMin !== null && (
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="text-zinc-500">
                    <FinanceTerm termKey="dscr" label="DSCR Bancario (Mín / Prom)" />
                  </span>
                  <span
                    className={`font-semibold tabular-nums ${
                      ev.dscrMin >= 1.25 ? "text-[#10B981]" : "text-[#EF4444]"
                    }`}
                  >
                    {ev.dscrMin.toFixed(2)}x ·{" "}
                    {ev.dscrAvg !== null ? `${ev.dscrAvg.toFixed(2)}x` : "—"}
                  </span>
                </div>
              )}

              {(preview.draftProject.debtAmount ?? 0) > 0 &&
                (ev.periods[0]?.availableCashBalance ?? 0) > 0 && (
                  <div className="flex items-center justify-between bg-sky-50/50 px-3 py-2">
                    <span className="font-medium text-[#0284C7]">
                      Efectivo Disponible en Caja (Mes 0)
                    </span>
                    <span className="font-semibold tabular-nums text-[#0284C7]">
                      {formatCurrency(
                        ev.periods[0].availableCashBalance,
                        currency
                      )}
                    </span>
                  </div>
                )}

              {(preview.draftProject.debtAmount ?? 0) > 0 &&
                ev.unleveredIRRAnnual !== null && (
                  <div className="flex items-center justify-between px-3 py-2">
                    <span className="text-zinc-500">
                      <FinanceTerm
                        termKey="tir-economica"
                        label="TIR Económica (Sin Deuda)"
                      />
                    </span>
                    <span className="font-semibold tabular-nums text-zinc-900">
                      {formatPercent(ev.unleveredIRRAnnual)}
                    </span>
                  </div>
                )}

              {ev.capRate !== null && (
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="text-zinc-500">
                    <FinanceTerm termKey="cap-rate" label="Cap Rate" /> /{" "}
                    <FinanceTerm termKey="cash-on-cash" label="CoC" />
                  </span>
                  <span className="font-semibold tabular-nums text-zinc-900">
                    {formatPercent(ev.capRate)} ·{" "}
                    {formatPercent(ev.cashOnCash)}
                  </span>
                </div>
              )}

              {ev.noiAnnual !== null && (
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="text-zinc-500">
                    <FinanceTerm termKey="noi" label="NOI Anual" />
                  </span>
                  <span className="font-semibold tabular-nums text-zinc-900">
                    {formatCurrency(ev.noiAnnual, currency)}
                  </span>
                </div>
              )}

              {ev.breakEvenMonthlyRevenue !== null && (
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="text-zinc-500">
                    <FinanceTerm
                      termKey="punto-equilibrio"
                      label="Punto de Equilibrio"
                    />
                  </span>
                  <span className="font-semibold tabular-nums text-zinc-900">
                    {formatCurrency(ev.breakEvenMonthlyRevenue, currency)} / mes
                  </span>
                </div>
              )}

              {templateType === "financial_investment" &&
                ev.realAnnualReturn !== null && (
                  <div className="flex items-center justify-between px-3 py-2">
                    <span className="text-zinc-500">
                      Rendimiento Nominal vs. Real
                    </span>
                    <span className="font-semibold tabular-nums text-zinc-900">
                      {formatPercent(ev.nominalAnnualReturn)} nom. ·{" "}
                      <span
                        className={
                          ev.realAnnualReturn >= 0
                            ? "text-[#10B981]"
                            : "text-[#EF4444]"
                        }
                      >
                        {formatPercent(ev.realAnnualReturn)} real
                      </span>
                    </span>
                  </div>
                )}
            </div>

            {/* Sample generated periods */}
            <div>
              <div className="mb-1.5 text-[11px] font-medium text-zinc-500">
                Muestra del Flujo Generado (Mes 0 a Mes{" "}
                {ev.periods.length - 1})
              </div>
              <div className="overflow-hidden rounded-md border border-[#E5E7EB]">
                <table className="w-full text-[11px]">
                  <thead className="bg-[#FAFAFA] text-zinc-500">
                    <tr>
                      <th className="px-2.5 py-1.5 text-left font-medium">
                        Período
                      </th>
                      <th className="px-2.5 py-1.5 text-right font-medium">
                        Flujo Neto
                      </th>
                      {(preview.draftProject.debtAmount ?? 0) > 0 ? (
                        <th className="px-2.5 py-1.5 text-right font-medium text-[#0284C7]">
                          Caja Disp.
                        </th>
                      ) : (
                        <th className="px-2.5 py-1.5 text-right font-medium">
                          Acumulado
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {[
                      ...ev.periods.slice(0, 4),
                      ...(ev.periods.length > 6
                        ? ev.periods.slice(-2)
                        : ev.periods.slice(4)),
                    ].map((row) => (
                      <tr key={row.periodId} className="bg-white">
                        <td className="px-2.5 py-1.5 text-zinc-700 truncate max-w-[140px]">
                          {row.label}
                        </td>
                        <td
                          className={`px-2.5 py-1.5 text-right tabular-nums font-medium ${
                            row.plannedNet >= 0
                              ? "text-[#10B981]"
                              : "text-zinc-700"
                          }`}
                        >
                          {formatCurrency(row.plannedNet, currency, {
                            compact: true,
                            signed: true,
                          })}
                        </td>
                        {(preview.draftProject.debtAmount ?? 0) > 0 ? (
                          <td
                            className={`px-2.5 py-1.5 text-right tabular-nums font-medium ${
                              row.availableCashBalance > 0.01
                                ? "text-[#0284C7]"
                                : row.availableCashBalance < -0.01
                                  ? "text-[#EF4444]"
                                  : "text-zinc-400"
                            }`}
                          >
                            {formatCurrency(
                              row.availableCashBalance,
                              currency,
                              {
                                compact: true,
                                signed: row.availableCashBalance < 0,
                              }
                            )}
                          </td>
                        ) : (
                          <td className="px-2.5 py-1.5 text-right tabular-nums text-zinc-500">
                            {formatCurrency(row.plannedCumulative, currency, {
                              compact: true,
                              signed: true,
                            })}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-md bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
            >
              Crear Proyecto y Abrir Control Real
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
