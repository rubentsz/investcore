"use client";

import React from "react";
import type {
  BusinessSectorPreset,
  CurrencyCode,
  FinancialPayoutMode,
  ProductMixItem,
  ProjectTemplateType,
} from "@/types/investcore";
import { formatCurrency } from "@/lib/currency";
import { calculateProductMixSummary } from "@/lib/finance-engine";
import {
  type AnyTemplateParams,
  BUSINESS_SECTOR_PRESETS,
  type DisbursementCurve,
  type FinancialInvestmentParams,
  type FixAndFlipParams,
  type OperatingBusinessParams,
  type RealEstateDevParams,
  type RentalPropertyParams,
  type ShortTermRentalParams,
} from "@/lib/templates";
import { FinanceTerm } from "./FinanceTerm";
import { NumericInput } from "./NumericInput";
import { ProductMixEditor } from "./ProductMixEditor";

export function FieldInput({
  label,
  value,
  onChange,
  currency,
  decimals,
  min = 0,
  max,
  suffix,
}: {
  label: React.ReactNode;
  value: number;
  onChange: (val: number) => void;
  currency?: CurrencyCode;
  decimals?: number;
  min?: number;
  max?: number;
  suffix?: string;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-zinc-700">{label}</span>
      <div className="relative">
        <NumericInput
          value={value}
          onChange={onChange}
          currency={currency}
          decimals={decimals}
          min={min}
          max={max}
          className={`w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-zinc-950 focus:border-[#2563EB] focus:outline-none ${
            suffix ? "pr-14" : ""
          }`}
        />
        {suffix && (
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-zinc-400">
            {suffix}
          </span>
        )}
      </div>
    </label>
  );
}

export function RealEstateDevFields({
  params,
  currency,
  onChange,
}: {
  params: RealEstateDevParams;
  currency: CurrencyCode;
  onChange: (k: string, v: number | string) => void;
}) {
  const isBarter = params.landPaymentMode === "barter_m2";
  const totalArea = Math.max(0, params.sellableAreaM2);
  const barterPct = isBarter
    ? Math.min(70, Math.max(0, params.landBarterPercent || 0))
    : 0;
  const barterAreaM2 = totalArea * (barterPct / 100);
  const developerAreaM2 = Math.max(0, totalArea - barterAreaM2);
  const impliedLandValue = barterAreaM2 * Math.max(0, params.salePricePerM2);
  const developerGrossSales =
    developerAreaM2 * Math.max(0, params.salePricePerM2);

  const totalConstruction =
    Math.max(0, params.constructionCostPerM2) * totalArea;
  const upfrontLandCash = isBarter
    ? Math.max(0, params.landBarterUpfrontCost || 0)
    : Math.max(0, params.landCost);
  const totalCost = upfrontLandCash + totalConstruction;
  const finPct = Math.min(100, Math.max(0, params.financedPercent || 0));
  const financedAmount = totalCost * (finPct / 100);
  const equityCostShare = Math.max(0, totalCost - financedAmount);

  return (
    <div className="space-y-5">
      {/* Land Structure Mode Selector: Cash Purchase vs Barter by m2 */}
      <div className="space-y-2">
        <div className="text-xs font-medium text-zinc-700">
          Modalidad de Adquisición del Terreno
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => onChange("landPaymentMode", "cash")}
            className={`rounded-md border px-3 py-2.5 text-left transition-colors ${
              !isBarter
                ? "border-[#2563EB] bg-blue-50/40 ring-1 ring-[#2563EB]/20"
                : "border-[#E5E7EB] bg-white hover:bg-[#FAFAFA]"
            }`}
          >
            <div
              className={`text-xs font-semibold ${
                !isBarter ? "text-[#2563EB]" : "text-zinc-900"
              }`}
            >
              Compra al Contado (Mes 0)
            </div>
            <div className="mt-0.5 text-[11px] text-zinc-500">
              Abonas el terreno al inicio y vendes el 100% de los m².
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChange("landPaymentMode", "barter_m2")}
            className={`rounded-md border px-3 py-2.5 text-left transition-colors ${
              isBarter
                ? "border-[#2563EB] bg-blue-50/40 ring-1 ring-[#2563EB]/20"
                : "border-[#E5E7EB] bg-white hover:bg-[#FAFAFA]"
            }`}
          >
            <div
              className={`text-xs font-semibold ${
                isBarter ? "text-[#2563EB]" : "text-zinc-900"
              }`}
            >
              Canje por m² (Permuta de Terreno)
            </div>
            <div className="mt-0.5 text-[11px] text-zinc-500">
              Sin compra de terreno en Mes 0; cedes un % de m² terminados.
            </div>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {!isBarter ? (
          <FieldInput
            label={`Costo de Terreno — Mes 0 (${currency})`}
            value={params.landCost}
            currency={currency}
            onChange={(v) => onChange("landCost", v)}
          />
        ) : (
          <>
            <FieldInput
              label="% de m² Cedidos en Canje (Incidencia)"
              value={params.landBarterPercent}
              decimals={1}
              min={1}
              max={70}
              onChange={(v) => onChange("landBarterPercent", v)}
              suffix="% m²"
            />
            <FieldInput
              label={`Gastos Iniciales: Proyecto/Permisos Mes 0 (${currency})`}
              value={params.landBarterUpfrontCost}
              currency={currency}
              onChange={(v) => onChange("landBarterUpfrontCost", v)}
            />
          </>
        )}

        <FieldInput
          label={`Costo de Construcción / m² (${currency})`}
          value={params.constructionCostPerM2}
          currency={currency}
          onChange={(v) => onChange("constructionCostPerM2", v)}
        />
        <FieldInput
          label={
            isBarter
              ? "Superficie Total Construida / Vendible (m²)"
              : "Superficie Vendible (m²)"
          }
          value={params.sellableAreaM2}
          decimals={0}
          min={1}
          onChange={(v) => onChange("sellableAreaM2", v)}
          suffix="m²"
        />
        <FieldInput
          label={`Precio de Venta / m² (${currency})`}
          value={params.salePricePerM2}
          currency={currency}
          onChange={(v) => onChange("salePricePerM2", v)}
        />
        <FieldInput
          label="Duración de Obra (meses)"
          value={params.durationMonths}
          decimals={0}
          min={3}
          max={60}
          onChange={(v) => onChange("durationMonths", v)}
          suffix="meses"
        />
        <label className="block space-y-1">
          <span className="text-xs font-medium text-zinc-700">
            Curva de Desembolsos de Obra
          </span>
          <select
            value={params.disbursementCurve}
            onChange={(e) =>
              onChange("disbursementCurve", e.target.value as DisbursementCurve)
            }
            className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
          >
            <option value="curva_s">Curva S (estándar obra)</option>
            <option value="uniforme">Uniforme mensual</option>
            <option value="acelerada">Acelerada inicial</option>
          </select>
        </label>
        <FieldInput
          label={
            <FinanceTerm
              termKey="tasa-absorcion"
              label={
                isBarter
                  ? "Porcentaje de Preventa sobre m² Propios (%)"
                  : "Porcentaje de Preventa (%)"
              }
            />
          }
          value={params.presalePercent}
          decimals={2}
          max={100}
          onChange={(v) => onChange("presalePercent", v)}
          suffix="%"
        />
        <FieldInput
          label="Gastos Comerciales y Comisiones (%)"
          value={params.commercialExpensePercent}
          decimals={2}
          max={50}
          onChange={(v) => onChange("commercialExpensePercent", v)}
          suffix="%"
        />
      </div>

      {/* Live Barter Breakdown Card */}
      {isBarter && (
        <div className="rounded-lg border border-blue-200/80 bg-blue-50/30 p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200/60 pb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#2563EB]">
              Resumen del Canje por m² (Permuta)
            </span>
            <span className="text-[11px] font-medium tabular-nums text-zinc-600">
              Construyes {totalArea.toLocaleString("es-ES")} m² (100% de obra)
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
            <div className="rounded-md border border-[#E5E7EB] bg-white px-3 py-2">
              <div className="text-[10px] text-zinc-500">
                m² Cedidos al Terrenista ({barterPct.toFixed(1)}%)
              </div>
              <div className="mt-0.5 font-semibold tabular-nums text-zinc-900">
                {barterAreaM2.toLocaleString("es-ES", {
                  maximumFractionDigits: 1,
                })}{" "}
                m²
              </div>
              <div className="text-[10px] text-zinc-400 tabular-nums">
                Valor implícito:{" "}
                {formatCurrency(impliedLandValue, currency, { compact: true })}
              </div>
            </div>
            <div className="rounded-md border border-[#E5E7EB] bg-white px-3 py-2">
              <div className="text-[10px] text-zinc-500">
                m² Comercializables Propios ({(100 - barterPct).toFixed(1)}%)
              </div>
              <div className="mt-0.5 font-semibold tabular-nums text-[#10B981]">
                {developerAreaM2.toLocaleString("es-ES", {
                  maximumFractionDigits: 1,
                })}{" "}
                m²
              </div>
              <div className="text-[10px] text-zinc-400 tabular-nums">
                Ventas brutas:{" "}
                {formatCurrency(developerGrossSales, currency, {
                  compact: true,
                })}
              </div>
            </div>
            <div className="rounded-md border border-[#E5E7EB] bg-white px-3 py-2">
              <div className="text-[10px] text-zinc-500">
                Caja Inicial Requerida (Mes 0)
              </div>
              <div className="mt-0.5 font-semibold tabular-nums text-zinc-900">
                {formatCurrency(upfrontLandCash, currency, { compact: true })}
              </div>
              <div className="text-[10px] text-zinc-400">
                Solo proyecto/permisos (sin compra)
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Optional Construction / Development Bank Financing */}
      <div className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA]/60 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Financiamiento Bancario de Obra / Deuda (Opcional)
            </div>
            <p className="text-[11px] text-zinc-500">
              {isBarter
                ? "Financia un porcentaje del costo efectivo de obra + gastos iniciales; el saldo remanente se cancela al entregar las unidades."
                : "Financia un porcentaje del costo total (terreno + construcción); el saldo remanente se cancela al entregar las unidades."}
            </p>
          </div>
          {finPct > 0 && (
            <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#2563EB]">
              Deuda:{" "}
              {formatCurrency(financedAmount, currency, { compact: true })} ·
              Costo Propio:{" "}
              {formatCurrency(equityCostShare, currency, { compact: true })}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FieldInput
            label={
              <FinanceTerm
                termKey="ltv"
                label={
                  isBarter
                    ? "% Costo de Obra Financiado con Deuda (LTC)"
                    : "% Costo Total Financiado con Deuda (LTC)"
                }
              />
            }
            value={params.financedPercent}
            decimals={1}
            min={0}
            max={100}
            onChange={(v) => onChange("financedPercent", v)}
            suffix="%"
          />
          <FieldInput
            label="Tasa Anual del Préstamo (%)"
            value={params.annualLoanRate}
            decimals={2}
            min={0}
            max={60}
            onChange={(v) => onChange("annualLoanRate", v)}
            suffix="%"
          />
          <FieldInput
            label="Plazo del Préstamo (meses)"
            value={params.loanTermMonths}
            decimals={0}
            min={6}
            max={180}
            onChange={(v) => onChange("loanTermMonths", v)}
            suffix="meses"
          />
          <FieldInput
            label="Meses de Gracia de Capital (solo interés)"
            value={params.loanGraceMonths}
            decimals={0}
            min={0}
            max={60}
            onChange={(v) => onChange("loanGraceMonths", v)}
            suffix="meses"
          />
        </div>
      </div>
    </div>
  );
}

export function OpexInflationToggle({
  checked,
  inflationRateAnnual,
  onToggle,
}: {
  checked: boolean;
  inflationRateAnnual: number;
  onToggle: (next: number) => void;
}) {
  return (
    <label className="flex items-start justify-between gap-3 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2.5 text-xs sm:col-span-2">
      <div className="min-w-0">
        <span className="font-medium text-zinc-800 block">
          Ajustar gastos fijos anualmente por inflación (+
          {inflationRateAnnual.toFixed(1)}%/año desde Año 2)
        </span>
        <span className="text-[10px] text-zinc-500">
          Año 1 usa el monto base; desde el Mes 13 escala cada 12 meses según la
          inflación anual configurada.
        </span>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onToggle(e.target.checked ? 1 : 0)}
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-zinc-300 text-[#2563EB] focus:ring-[#2563EB]"
      />
    </label>
  );
}

export function RentalPropertyFields({
  params,
  currency,
  inflationRateAnnual,
  onChange,
}: {
  params: RentalPropertyParams;
  currency: CurrencyCode;
  inflationRateAnnual: number;
  onChange: (k: string, v: number | string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <FieldInput
        label={`Precio de Adquisición (${currency})`}
        value={params.acquisitionPrice}
        currency={currency}
        onChange={(v) => onChange("acquisitionPrice", v)}
      />
      <FieldInput
        label={`Gastos de Escritura y Reforma (${currency})`}
        value={params.closingAndRenovation}
        currency={currency}
        onChange={(v) => onChange("closingAndRenovation", v)}
      />
      <FieldInput
        label={`Alquiler Mensual Estimado (${currency})`}
        value={params.monthlyRent}
        currency={currency}
        onChange={(v) => onChange("monthlyRent", v)}
      />
      <FieldInput
        label="Vacancia Anual Estimada (%)"
        value={params.annualVacancyPercent}
        decimals={2}
        max={90}
        onChange={(v) => onChange("annualVacancyPercent", v)}
        suffix="%"
      />
      <FieldInput
        label={
          <FinanceTerm
            termKey="opex"
            label={`OPEX Mensual — Mantenimiento/Imp. (${currency})`}
          />
        }
        value={params.monthlyOpex}
        currency={currency}
        onChange={(v) => onChange("monthlyOpex", v)}
      />
      <FieldInput
        label={<FinanceTerm termKey="ltv" label="Financiamiento / Deuda (%)" />}
        value={params.financedPercent}
        decimals={2}
        max={100}
        onChange={(v) => onChange("financedPercent", v)}
        suffix="%"
      />
      <OpexInflationToggle
        checked={params.adjustFixedCostsForInflation !== 0}
        inflationRateAnnual={inflationRateAnnual}
        onToggle={(v) => onChange("adjustFixedCostsForInflation", v)}
      />
      <FieldInput
        label="Tasa Anual del Préstamo (%)"
        value={params.annualLoanRate}
        decimals={2}
        max={60}
        onChange={(v) => onChange("annualLoanRate", v)}
        suffix="%"
      />
      <FieldInput
        label="Plazo del Préstamo (meses)"
        value={params.loanTermMonths}
        decimals={0}
        min={12}
        max={360}
        onChange={(v) => onChange("loanTermMonths", v)}
        suffix="meses"
      />
      <FieldInput
        label="Meses de Gracia de Capital (solo interés)"
        value={params.loanGraceMonths}
        decimals={0}
        min={0}
        max={60}
        onChange={(v) => onChange("loanGraceMonths", v)}
        suffix="meses"
      />
      <FieldInput
        label="Horizonte de Evaluación (meses)"
        value={params.horizonMonths}
        decimals={0}
        min={3}
        max={120}
        onChange={(v) => onChange("horizonMonths", v)}
        suffix="meses"
      />
      <FieldInput
        label="Apreciación / Ajuste Anual (%)"
        value={params.annualAppreciationPercent}
        decimals={2}
        max={50}
        onChange={(v) => onChange("annualAppreciationPercent", v)}
        suffix="%"
      />
      <label className="block space-y-1 sm:col-span-2">
        <span className="text-xs font-medium text-zinc-700">
          Incluir Venta Residual al Final
        </span>
        <select
          value={params.includeExitSale}
          onChange={(e) => onChange("includeExitSale", Number(e.target.value))}
          className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
        >
          <option value={1}>
            Sí, incluir valor de salida neto de deuda en Mes N
          </option>
          <option value={0}>No, evaluar solo flujos de alquiler</option>
        </select>
      </label>
    </div>
  );
}

export function ShortTermRentalFields({
  params,
  currency,
  inflationRateAnnual,
  onChange,
}: {
  params: ShortTermRentalParams;
  currency: CurrencyCode;
  inflationRateAnnual: number;
  onChange: (k: string, v: number | string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <FieldInput
        label={`Precio de Adquisición (${currency})`}
        value={params.acquisitionPrice}
        currency={currency}
        onChange={(v) => onChange("acquisitionPrice", v)}
      />
      <FieldInput
        label={`Escritura, Reforma y Amoblamiento (${currency})`}
        value={params.closingAndFurnishing}
        currency={currency}
        onChange={(v) => onChange("closingAndFurnishing", v)}
      />
      <FieldInput
        label={`Tarifa Diaria Promedio — ADR (${currency})`}
        value={params.adrNightly}
        currency={currency}
        onChange={(v) => onChange("adrNightly", v)}
      />
      <FieldInput
        label="Ocupación Promedio Esperada (%)"
        value={params.occupancyPercent}
        decimals={1}
        min={5}
        max={100}
        onChange={(v) => onChange("occupancyPercent", v)}
        suffix="%"
      />
      <FieldInput
        label="Comisión Plataforma + Gestión Airbnb (%)"
        value={params.platformFeePercent}
        decimals={1}
        min={0}
        max={50}
        onChange={(v) => onChange("platformFeePercent", v)}
        suffix="%"
      />
      <FieldInput
        label={
          <FinanceTerm
            termKey="opex"
            label={`OPEX Fijo Mensual — Servicios/Expensas (${currency})`}
          />
        }
        value={params.monthlyFixedOpex}
        currency={currency}
        onChange={(v) => onChange("monthlyFixedOpex", v)}
      />
      <OpexInflationToggle
        checked={params.adjustFixedCostsForInflation !== 0}
        inflationRateAnnual={inflationRateAnnual}
        onToggle={(v) => onChange("adjustFixedCostsForInflation", v)}
      />
      <FieldInput
        label={<FinanceTerm termKey="ltv" label="Financiamiento / Hipoteca (%)" />}
        value={params.financedPercent}
        decimals={2}
        max={100}
        onChange={(v) => onChange("financedPercent", v)}
        suffix="%"
      />
      <FieldInput
        label="Tasa Anual del Préstamo (%)"
        value={params.annualLoanRate}
        decimals={2}
        max={60}
        onChange={(v) => onChange("annualLoanRate", v)}
        suffix="%"
      />
      <FieldInput
        label="Plazo del Préstamo (meses)"
        value={params.loanTermMonths}
        decimals={0}
        min={12}
        max={360}
        onChange={(v) => onChange("loanTermMonths", v)}
        suffix="meses"
      />
      <FieldInput
        label="Meses de Gracia de Capital"
        value={params.loanGraceMonths}
        decimals={0}
        min={0}
        max={60}
        onChange={(v) => onChange("loanGraceMonths", v)}
        suffix="meses"
      />
      <FieldInput
        label="Horizonte de Evaluación (meses)"
        value={params.horizonMonths}
        decimals={0}
        min={3}
        max={120}
        onChange={(v) => onChange("horizonMonths", v)}
        suffix="meses"
      />
      <FieldInput
        label="Apreciación Anual del Inmueble (%)"
        value={params.annualAppreciationPercent}
        decimals={2}
        max={50}
        onChange={(v) => onChange("annualAppreciationPercent", v)}
        suffix="%"
      />
      <label className="block space-y-1 sm:col-span-2">
        <span className="text-xs font-medium text-zinc-700">
          Incluir Venta Residual al Final
        </span>
        <select
          value={params.includeExitSale}
          onChange={(e) => onChange("includeExitSale", Number(e.target.value))}
          className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
        >
          <option value={1}>
            Sí, incluir valor de salida neto de deuda en Mes N
          </option>
          <option value={0}>No, evaluar solo renta temporal operativa</option>
        </select>
      </label>
    </div>
  );
}

export function FixAndFlipFields({
  params,
  currency,
  onChange,
}: {
  params: FixAndFlipParams;
  currency: CurrencyCode;
  onChange: (k: string, v: number | string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <FieldInput
        label={`Precio de Compra de la Propiedad (${currency})`}
        value={params.purchasePrice}
        currency={currency}
        onChange={(v) => onChange("purchasePrice", v)}
      />
      <FieldInput
        label="Gastos de Escrituración / Cierre Compra (%)"
        value={params.closingCostsPercent}
        decimals={2}
        max={20}
        onChange={(v) => onChange("closingCostsPercent", v)}
        suffix="%"
      />
      <FieldInput
        label={`Presupuesto de Remodelación (${currency})`}
        value={params.renovationBudget}
        currency={currency}
        onChange={(v) => onChange("renovationBudget", v)}
      />
      <FieldInput
        label="Contingencia de Obra (%)"
        value={params.contingencyPercent}
        decimals={1}
        max={50}
        onChange={(v) => onChange("contingencyPercent", v)}
        suffix="%"
      />
      <FieldInput
        label="Plazo Total: Obra + Venta (meses)"
        value={params.holdingMonths}
        decimals={0}
        min={2}
        max={36}
        onChange={(v) => onChange("holdingMonths", v)}
        suffix="meses"
      />
      <FieldInput
        label={`Gastos Mensuales de Tenencia (${currency})`}
        value={params.monthlyHoldingCosts}
        currency={currency}
        onChange={(v) => onChange("monthlyHoldingCosts", v)}
      />
      <FieldInput
        label={`Precio Objetivo de Reventa — ARV (${currency})`}
        value={params.targetSalePrice}
        currency={currency}
        onChange={(v) => onChange("targetSalePrice", v)}
      />
      <FieldInput
        label="Comisión Inmobiliaria y Cierre Venta (%)"
        value={params.sellingCommissionPercent}
        decimals={2}
        max={20}
        onChange={(v) => onChange("sellingCommissionPercent", v)}
        suffix="%"
      />
      <FieldInput
        label="Crédito Puente / Financiamiento (%)"
        value={params.bridgeLoanPercent}
        decimals={1}
        max={100}
        onChange={(v) => onChange("bridgeLoanPercent", v)}
        suffix="%"
      />
      <FieldInput
        label="Tasa Anual Crédito Puente (%)"
        value={params.bridgeLoanAnnualRate}
        decimals={2}
        max={60}
        onChange={(v) => onChange("bridgeLoanAnnualRate", v)}
        suffix="%"
      />
    </div>
  );
}

export function OperatingBusinessFields({
  params,
  currency,
  inflationRateAnnual,
  onChange,
  onSelectPreset,
}: {
  params: OperatingBusinessParams;
  currency: CurrencyCode;
  inflationRateAnnual: number;
  onChange: (k: string, v: number | string | ProductMixItem[]) => void;
  onSelectPreset: (presetId: BusinessSectorPreset) => void;
}) {
  const mixSummary = calculateProductMixSummary(params.productMix);
  const commercialVarPct = Math.max(
    0,
    Math.min(80, params.commercialVariableCostPercent || 0)
  );
  const regimeRevenue = Math.max(0, params.initialMonthlyRevenue || 0);
  const cogsAmount =
    regimeRevenue * (mixSummary.weightedVariableCostPercent / 100);
  const grossMarginAmount = regimeRevenue - cogsAmount;
  const commercialVarAmount = regimeRevenue * (commercialVarPct / 100);
  const contributionAmount = grossMarginAmount - commercialVarAmount;
  const contributionPct =
    regimeRevenue > 0 ? (contributionAmount / regimeRevenue) * 100 : 0;
  const fixedOpex = Math.max(0, params.fixedMonthlyOpex || 0);
  const ebitdaAmount = contributionAmount - fixedOpex;
  const ebitdaPct = regimeRevenue > 0 ? (ebitdaAmount / regimeRevenue) * 100 : 0;
  const opexInflationOn =
    params.adjustFixedCostsForInflation !== 0 && inflationRateAnnual > 0;

  return (
    <div className="space-y-5">
      {/* Sector Preset Pills */}
      <div className="space-y-2">
        <div className="text-xs font-medium text-zinc-700">
          Presets por Rubro (precarga CAPEX, OPEX y Mix de Productos)
        </div>
        <div className="flex flex-wrap gap-1.5">
          {Object.values(BUSINESS_SECTOR_PRESETS).map((preset) => {
            const active = params.sectorPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                title={preset.description}
                className={`rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                  active
                    ? "border-[#2563EB] bg-blue-50/70 text-[#2563EB]"
                    : "border-[#E5E7EB] bg-[#FAFAFA] text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Block 1: Initial Investment, Sales & Horizon */}
      <div className="space-y-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          A. Inversión Inicial, Ventas y Horizonte
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FieldInput
            label={
              <FinanceTerm
                termKey="capex"
                label={`CAPEX Inicial Equipamiento (${currency})`}
              />
            }
            value={params.initialCapex}
            currency={currency}
            onChange={(v) => onChange("initialCapex", v)}
          />
          <FieldInput
            label={`Capital de Trabajo Inicial (${currency})`}
            value={params.workingCapital}
            currency={currency}
            onChange={(v) => onChange("workingCapital", v)}
          />
          <FieldInput
            label={`Ingresos Mensuales en Régimen (${currency})`}
            value={params.initialMonthlyRevenue}
            currency={currency}
            onChange={(v) => onChange("initialMonthlyRevenue", v)}
          />
          <FieldInput
            label="Crecimiento Mensual Proyectado (%)"
            value={params.monthlyGrowthPercent}
            decimals={2}
            min={-50}
            max={100}
            onChange={(v) => onChange("monthlyGrowthPercent", v)}
            suffix="% / mes"
          />
          <FieldInput
            label="Horizonte de Evaluación (meses)"
            value={params.horizonMonths}
            decimals={0}
            min={3}
            max={60}
            onChange={(v) => onChange("horizonMonths", v)}
            suffix="meses"
          />
          <label className="flex items-center justify-between gap-3 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-xs">
            <div className="min-w-0">
              <span className="font-medium text-zinc-800 block">
                Rampa Año 1 (55% → 100%)
              </span>
              <span className="text-[10px] text-zinc-500">
                Tracción gradual meses 1–12
              </span>
            </div>
            <input
              type="checkbox"
              checked={params.enableYear1Ramp === 1}
              onChange={(e) =>
                onChange("enableYear1Ramp", e.target.checked ? 1 : 0)
              }
              className="h-4 w-4 shrink-0 rounded border-zinc-300 text-[#2563EB] focus:ring-[#2563EB]"
            />
          </label>
        </div>
      </div>

      {/* Block 2: Variable Costs (Product Mix + Optional Commercial Variable %) */}
      <div className="space-y-3 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA]/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#2563EB]">
              B. Costos Variables (escalan automáticamente con las ventas)
            </div>
            <p className="text-[11px] text-zinc-500">
              El costo de mercadería/insumos sale del Mix de Productos. Abajo
              puedes sumar gastos variables comerciales opcionales.
            </p>
          </div>
          <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#2563EB]">
            Var. Total:{" "}
            {(
              mixSummary.weightedVariableCostPercent + commercialVarPct
            ).toFixed(1)}
            % s/ ventas
          </span>
        </div>

        {/* Dynamic Product Mix Table */}
        <ProductMixEditor
          items={params.productMix}
          onChange={(nextMix) => onChange("productMix", nextMix)}
          fixedMonthlyCosts={params.fixedMonthlyOpex}
          currency={currency}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 items-start pt-1">
          <FieldInput
            label="Gastos Variables Comerciales (% sobre ventas — opcional)"
            value={params.commercialVariableCostPercent}
            decimals={2}
            min={0}
            max={80}
            onChange={(v) => onChange("commercialVariableCostPercent", v)}
            suffix="% ventas"
          />
          <div className="rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-[11px] leading-relaxed text-zinc-500 sm:mt-5">
            Ej.: <strong>3%</strong> POS/tarjetas, <strong>5%</strong>{" "}
            comisiones de venta, <strong>10%</strong> delivery. Déjalo en{" "}
            <strong>0%</strong> si no aplica.
          </div>
        </div>
      </div>

      {/* Block 3: Pure Fixed Monthly Operating Costs */}
      <div className="space-y-3 rounded-lg border border-[#E5E7EB] bg-white p-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-700">
            C. Gastos Fijos Operativos Mensuales (no dependen del volumen de
            ventas)
          </div>
          <p className="text-[11px] text-zinc-500">
            Carga <strong>únicamente</strong> alquiler, sueldos fijos, servicios,
            seguros, contador y marketing fijo.{" "}
            <strong className="text-zinc-700">
              No incluyas mercadería ni comisiones variables
            </strong>{" "}
            (ya se descuentan arriba en el bloque B).
          </p>
        </div>

        <FieldInput
          label={
            <FinanceTerm
              termKey="opex"
              label={`Gastos Fijos Operativos Mensuales — Base Año 1 (${currency})`}
            />
          }
          value={params.fixedMonthlyOpex}
          currency={currency}
          onChange={(v) => onChange("fixedMonthlyOpex", v)}
        />

        <OpexInflationToggle
          checked={params.adjustFixedCostsForInflation !== 0}
          inflationRateAnnual={inflationRateAnnual}
          onToggle={(v) => onChange("adjustFixedCostsForInflation", v)}
        />
      </div>

      {/* Live Monthly Unit Economics / EBITDA Breakdown Card */}
      <div className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-4 space-y-2">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-700">
            Estructura Mensual en Régimen ({opexInflationOn ? "Base Año 1" : "Vista Previa"})
          </span>
          <span className="text-[10px] font-mono text-zinc-400">
            {currency} / mes
          </span>
        </div>

        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-zinc-600">Ingresos Mensuales en Régimen</span>
            <span className="font-semibold tabular-nums text-zinc-950">
              {formatCurrency(regimeRevenue, currency)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">
              (-) Costo de Ventas / Mix (
              {mixSummary.weightedVariableCostPercent.toFixed(1)}%)
            </span>
            <span className="tabular-nums text-zinc-600">
              {formatCurrency(-cogsAmount, currency)}
            </span>
          </div>
          <div className="flex items-center justify-between font-medium">
            <span className="text-zinc-800">
              (=) Margen Bruto ({mixSummary.weightedGrossMarginPercent.toFixed(1)}
              %)
            </span>
            <span className="tabular-nums text-zinc-900">
              {formatCurrency(grossMarginAmount, currency)}
            </span>
          </div>
          {commercialVarPct > 0 && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">
                  (-) Gastos Variables Comerciales ({commercialVarPct.toFixed(1)}
                  %)
                </span>
                <span className="tabular-nums text-zinc-600">
                  {formatCurrency(-commercialVarAmount, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between font-medium">
                <span className="text-zinc-800">
                  (=) Margen de Contribución ({contributionPct.toFixed(1)}%)
                </span>
                <span className="tabular-nums text-zinc-900">
                  {formatCurrency(contributionAmount, currency)}
                </span>
              </div>
            </>
          )}
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">(-) Gastos Fijos Operativos</span>
            <span className="tabular-nums text-zinc-600">
              {formatCurrency(-fixedOpex, currency)}
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-2 text-xs font-semibold">
            <span className="text-zinc-950">
              (=) EBITDA Mensual ({ebitdaPct.toFixed(1)}%)
            </span>
            <span
              className={`tabular-nums ${
                ebitdaAmount >= 0 ? "text-[#10B981]" : "text-[#EF4444]"
              }`}
            >
              {formatCurrency(ebitdaAmount, currency, { signed: true })}
            </span>
          </div>
        </div>
      </div>

      {/* Block 4: Optional CAPEX Loan Financing */}
      <div className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA]/60 p-3.5 space-y-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          D. Financiamiento Bancario de CAPEX (Opcional)
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FieldInput
            label="% Inversión Inicial Financiada con Deuda"
            value={params.financedCapexPercent}
            decimals={1}
            max={100}
            onChange={(v) => onChange("financedCapexPercent", v)}
            suffix="%"
          />
          <FieldInput
            label="Tasa Anual del Préstamo (%)"
            value={params.annualLoanRate}
            decimals={2}
            max={60}
            onChange={(v) => onChange("annualLoanRate", v)}
            suffix="%"
          />
          <FieldInput
            label="Plazo del Préstamo (meses)"
            value={params.loanTermMonths}
            decimals={0}
            min={6}
            max={180}
            onChange={(v) => onChange("loanTermMonths", v)}
            suffix="meses"
          />
          <FieldInput
            label="Meses de Gracia de Capital"
            value={params.loanGraceMonths}
            decimals={0}
            min={0}
            max={24}
            onChange={(v) => onChange("loanGraceMonths", v)}
            suffix="meses"
          />
        </div>
      </div>
    </div>
  );
}

export function FinancialInvestmentFields({
  params,
  currency,
  onChange,
}: {
  params: FinancialInvestmentParams;
  currency: CurrencyCode;
  onChange: (k: string, v: number | string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <FieldInput
        label={`Capital Inicial (${currency})`}
        value={params.initialCapital}
        currency={currency}
        onChange={(v) => onChange("initialCapital", v)}
      />
      <FieldInput
        label={`Aportes Periódicos Mensuales (${currency})`}
        value={params.monthlyContribution}
        currency={currency}
        onChange={(v) => onChange("monthlyContribution", v)}
      />
      <FieldInput
        label="Tasa de Rendimiento Anual Esperada — TEA (%)"
        value={params.expectedAnnualTeaPercent}
        decimals={2}
        max={200}
        onChange={(v) => onChange("expectedAnnualTeaPercent", v)}
        suffix="% anual"
      />
      <FieldInput
        label="Inflación Anual Estimada (%)"
        value={params.expectedInflationPercent}
        decimals={2}
        max={200}
        onChange={(v) => onChange("expectedInflationPercent", v)}
        suffix="% anual"
      />
      <FieldInput
        label="Plazo / Horizonte (meses)"
        value={params.horizonMonths}
        decimals={0}
        min={3}
        max={120}
        onChange={(v) => onChange("horizonMonths", v)}
        suffix="meses"
      />
      <label className="block space-y-1">
        <span className="text-xs font-medium text-zinc-700">
          Modalidad de Cobro de Rendimientos
        </span>
        <select
          value={params.payoutMode}
          onChange={(e) =>
            onChange("payoutMode", e.target.value as FinancialPayoutMode)
          }
          className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-zinc-900 focus:border-[#2563EB] focus:outline-none"
        >
          <option value="compound_maturity">
            Reinversión compuesta (rescate total al vencimiento)
          </option>
          <option value="monthly_interest">
            Cobro de intereses / cupones mensuales (capital al final)
          </option>
        </select>
      </label>
    </div>
  );
}

export function TemplateParameterFields({
  templateType,
  params,
  currency,
  inflationRateAnnual,
  onChange,
  onSelectBusinessPreset,
  onInflationSync,
}: {
  templateType: ProjectTemplateType;
  params: AnyTemplateParams;
  currency: CurrencyCode;
  inflationRateAnnual: number;
  onChange: (k: string, v: number | string | ProductMixItem[]) => void;
  onSelectBusinessPreset: (presetId: BusinessSectorPreset) => void;
  onInflationSync?: (nextInflation: number) => void;
}) {
  switch (templateType) {
    case "real_estate_dev":
      return (
        <RealEstateDevFields
          params={params as RealEstateDevParams}
          currency={currency}
          onChange={onChange}
        />
      );
    case "rental_property":
      return (
        <RentalPropertyFields
          params={params as RentalPropertyParams}
          currency={currency}
          inflationRateAnnual={inflationRateAnnual}
          onChange={onChange}
        />
      );
    case "short_term_rental":
      return (
        <ShortTermRentalFields
          params={params as ShortTermRentalParams}
          currency={currency}
          inflationRateAnnual={inflationRateAnnual}
          onChange={onChange}
        />
      );
    case "fix_and_flip":
      return (
        <FixAndFlipFields
          params={params as FixAndFlipParams}
          currency={currency}
          onChange={onChange}
        />
      );
    case "operating_business":
      return (
        <OperatingBusinessFields
          params={params as OperatingBusinessParams}
          currency={currency}
          inflationRateAnnual={inflationRateAnnual}
          onChange={onChange}
          onSelectPreset={onSelectBusinessPreset}
        />
      );
    case "financial_investment":
      return (
        <FinancialInvestmentFields
          params={params as FinancialInvestmentParams}
          currency={currency}
          onChange={(k, v) => {
            onChange(k, v);
            if (
              k === "expectedInflationPercent" &&
              typeof v === "number" &&
              onInflationSync
            ) {
              onInflationSync(v);
            }
          }}
        />
      );
  }
}
