import type {
  BusinessSectorPreset,
  CashflowPeriod,
  CountryCode,
  CurrencyCode,
  FinancialPayoutMode,
  InvestmentProject,
  ProductMixItem,
  ProjectTemplateType,
} from "@/types/investcore";
import {
  COUNTRIES,
  DEFAULT_EXCHANGE_RATES,
  convertAmount,
  getDefaultInflationRate,
} from "./currency";
import {
  calculateDebtAmortization,
  calculateProductMixSummary,
} from "./finance-engine";

export interface TemplateMetadata {
  type: ProjectTemplateType;
  title: string;
  shortTitle: string;
  subtitle: string;
  description: string;
  keyMetrics: string[];
  accentTag: string;
}

export const TEMPLATE_CATALOG: TemplateMetadata[] = [
  {
    type: "real_estate_dev",
    title: "Desarrollo Inmobiliario",
    shortTitle: "Desarrollo en Pozo",
    subtitle: "Pozo / Construcción y Venta",
    description:
      "Modela adquisición de terreno, curva de desembolsos de obra por m², preventas escalonadas y entregas finales.",
    keyMetrics: ["TIR / TIRM", "VAN", "Payback", "CAPEX Ejecutado"],
    accentTag: "Obra y Venta",
  },
  {
    type: "rental_property",
    title: "Inmueble para Renta",
    shortTitle: "Renta Largo Plazo",
    subtitle: "Alquiler Residencial o Comercial",
    description:
      "Evalúa compra, escritura/reforma, renta mensual neta de vacancia, OPEX, Cap Rate, DSCR e hipoteca con gracia.",
    keyMetrics: ["Cap Rate", "Cash-on-Cash", "DSCR", "NOI"],
    accentTag: "Renta Tradicional",
  },
  {
    type: "short_term_rental",
    title: "Airbnb / Renta Temporal",
    shortTitle: "Airbnb / Temporal",
    subtitle: "Alquiler por Noche (ADR + Ocupación)",
    description:
      "Proyecta tarifa diaria (ADR), tasa de ocupación, comisión de plataforma/gestión, servicios y retorno vs. benchmark.",
    keyMetrics: ["ADR × Ocup.", "Cap Rate", "Cash-on-Cash", "DSCR"],
    accentTag: "Renta Corta",
  },
  {
    type: "fix_and_flip",
    title: "Fix & Flip",
    shortTitle: "Fix & Flip",
    subtitle: "Comprar, Remodelar y Revender",
    description:
      "Simula compra, remodelación con contingencia, gastos de tenencia, crédito puente opcional y salida con plusvalía.",
    keyMetrics: ["TIR Anual", "ROI", "MOIC", "Payback"],
    accentTag: "Plusvalía Corta",
  },
  {
    type: "operating_business",
    title: "Negocio Operativo",
    shortTitle: "Negocio Operativo",
    subtitle: "Comercio / Gastronomía / SaaS / Industria",
    description:
      "Presets por rubro, mix de productos ponderado, rampa comercial Año 1, préstamo CAPEX con gracia y 4 niveles de equilibrio.",
    keyMetrics: ["Mix Productos", "4 Niveles PE", "TIRM", "DSCR"],
    accentTag: "Operación",
  },
  {
    type: "financial_investment",
    title: "Inversión Financiera",
    shortTitle: "Inversión Financiera",
    subtitle: "Renta Fija o Interés Compuesto",
    description:
      "Simula capital inicial, aportes periódicos, cobro mensual de intereses o reinversión compuesta, TEA nominal y tasa real.",
    keyMetrics: ["TEA Nominal", "Tasa Real", "ROI Total", "VAN"],
    accentTag: "Capital & Bonos",
  },
];

export type DisbursementCurve = "uniforme" | "curva_s" | "acelerada";
export type LandPaymentMode = "cash" | "barter_m2";

export interface RealEstateDevParams {
  landPaymentMode: LandPaymentMode;
  landCost: number;
  landBarterPercent: number;
  landBarterUpfrontCost: number;
  constructionCostPerM2: number;
  sellableAreaM2: number;
  salePricePerM2: number;
  durationMonths: number;
  disbursementCurve: DisbursementCurve;
  presalePercent: number;
  commercialExpensePercent: number;
  financedPercent: number;
  annualLoanRate: number;
  loanTermMonths: number;
  loanGraceMonths: number;
}

export interface RentalPropertyParams {
  acquisitionPrice: number;
  closingAndRenovation: number;
  financedPercent: number;
  annualLoanRate: number;
  loanTermMonths: number;
  loanGraceMonths: number;
  monthlyRent: number;
  annualVacancyPercent: number;
  monthlyOpex: number;
  adjustFixedCostsForInflation: number; // 1 = annual step escalation by project inflation, 0 = flat
  horizonMonths: number;
  annualAppreciationPercent: number;
  includeExitSale: number; // 1 = yes, 0 = no
}

export interface ShortTermRentalParams {
  acquisitionPrice: number;
  closingAndFurnishing: number;
  financedPercent: number;
  annualLoanRate: number;
  loanTermMonths: number;
  loanGraceMonths: number;
  adrNightly: number;
  occupancyPercent: number;
  platformFeePercent: number;
  monthlyFixedOpex: number;
  adjustFixedCostsForInflation: number; // 1 = annual step escalation by project inflation, 0 = flat
  horizonMonths: number;
  annualAppreciationPercent: number;
  includeExitSale: number;
}

export interface FixAndFlipParams {
  purchasePrice: number;
  closingCostsPercent: number;
  renovationBudget: number;
  contingencyPercent: number;
  holdingMonths: number;
  monthlyHoldingCosts: number;
  targetSalePrice: number;
  sellingCommissionPercent: number;
  bridgeLoanPercent: number;
  bridgeLoanAnnualRate: number;
}

export interface OperatingBusinessParams {
  sectorPreset: BusinessSectorPreset;
  initialCapex: number;
  workingCapital: number;
  financedCapexPercent: number;
  annualLoanRate: number;
  loanTermMonths: number;
  loanGraceMonths: number;
  initialMonthlyRevenue: number;
  monthlyGrowthPercent: number;
  enableYear1Ramp: number; // 1 = gradual 50%..100% ramp over months 1..12
  variableCostPercent: number; // Derived automatically from productMix (100 - weighted gross margin)
  commercialVariableCostPercent: number; // Optional commercial variable expenses on sales % (POS, commissions, delivery)
  fixedMonthlyOpex: number; // Pure fixed operating expenses (rent, payroll, utilities)
  adjustFixedCostsForInflation: number; // 1 = annual step escalation by project inflation, 0 = flat
  horizonMonths: number;
  productMix: ProductMixItem[];
}

export interface FinancialInvestmentParams {
  initialCapital: number;
  monthlyContribution: number;
  expectedAnnualTeaPercent: number;
  expectedInflationPercent: number;
  horizonMonths: number;
  payoutMode: FinancialPayoutMode;
}

export type AnyTemplateParams =
  | RealEstateDevParams
  | RentalPropertyParams
  | ShortTermRentalParams
  | FixAndFlipParams
  | OperatingBusinessParams
  | FinancialInvestmentParams;

export interface BusinessPresetDefinition {
  id: BusinessSectorPreset;
  label: string;
  description: string;
  capexUsd: number;
  workingCapitalUsd: number;
  monthlyRevenueUsd: number;
  monthlyOpexUsd: number;
  monthlyGrowthPercent: number;
  productMix: ProductMixItem[];
}

export const BUSINESS_SECTOR_PRESETS: Record<
  BusinessSectorPreset,
  BusinessPresetDefinition
> = {
  generico: {
    id: "generico",
    label: "Proyecto Genérico",
    description: "Equilibrado para cualquier negocio o emprendimiento",
    capexUsd: 65_000,
    workingCapitalUsd: 20_000,
    monthlyRevenueUsd: 16_000,
    monthlyOpexUsd: 5_800,
    monthlyGrowthPercent: 3.5,
    productMix: [
      { id: "prod-core", name: "Producto Principal (Core)", salesSharePercent: 55, grossMarginPercent: 52 },
      { id: "prod-premium", name: "Línea Premium / Servicios", salesSharePercent: 30, grossMarginPercent: 72 },
      { id: "prod-addons", name: "Accesorios / Complementarios", salesSharePercent: 15, grossMarginPercent: 45 },
    ],
  },
  comercio: {
    id: "comercio",
    label: "Comercio / Retail",
    description: "Tienda física u online con stock y alta rotación",
    capexUsd: 55_000,
    workingCapitalUsd: 28_000,
    monthlyRevenueUsd: 28_000,
    monthlyOpexUsd: 5_400,
    monthlyGrowthPercent: 2.5,
    productMix: [
      { id: "com-rot", name: "Artículos Alta Rotación", salesSharePercent: 45, grossMarginPercent: 32 },
      { id: "com-dest", name: "Línea Destacada", salesSharePercent: 35, grossMarginPercent: 46 },
      { id: "com-acc", name: "Accesorios y Extras", salesSharePercent: 20, grossMarginPercent: 60 },
    ],
  },
  gastronomia: {
    id: "gastronomia",
    label: "Gastronomía / Café",
    description: "Restaurante, cafetería o bar con salón y delivery",
    capexUsd: 95_000,
    workingCapitalUsd: 15_000,
    monthlyRevenueUsd: 32_000,
    monthlyOpexUsd: 10_200,
    monthlyGrowthPercent: 2.0,
    productMix: [
      { id: "gas-platos", name: "Platos Principales", salesSharePercent: 45, grossMarginPercent: 58 },
      { id: "gas-beb", name: "Bebidas y Cafetería", salesSharePercent: 35, grossMarginPercent: 74 },
      { id: "gas-post", name: "Postres y Combos", salesSharePercent: 20, grossMarginPercent: 65 },
    ],
  },
  servicios: {
    id: "servicios",
    label: "Servicios / SaaS",
    description: "Agencia, clínica, consultora o software sin inventario",
    capexUsd: 30_000,
    workingCapitalUsd: 10_000,
    monthlyRevenueUsd: 18_000,
    monthlyOpexUsd: 7_400,
    monthlyGrowthPercent: 4.5,
    productMix: [
      { id: "srv-rec", name: "Planes Recurrentes (MRR)", salesSharePercent: 60, grossMarginPercent: 80 },
      { id: "srv-proj", name: "Proyectos a Medida", salesSharePercent: 25, grossMarginPercent: 65 },
      { id: "srv-sup", name: "Consultoría y Soporte", salesSharePercent: 15, grossMarginPercent: 75 },
    ],
  },
  distribuidora: {
    id: "distribuidora",
    label: "Distribuidora / Industria",
    description: "Alto volumen mayorista con galpón, flota y stock",
    capexUsd: 260_000,
    workingCapitalUsd: 90_000,
    monthlyRevenueUsd: 145_000,
    monthlyOpexUsd: 11_500,
    monthlyGrowthPercent: 1.8,
    productMix: [
      { id: "dist-mas", name: "Línea Masiva (Volumen)", salesSharePercent: 50, grossMarginPercent: 18 },
      { id: "dist-int", name: "Línea Intermedia", salesSharePercent: 30, grossMarginPercent: 25 },
      { id: "dist-esp", name: "Especialidades", salesSharePercent: 20, grossMarginPercent: 36 },
    ],
  },
};

// Commercial ramp-up curve over months 1..12 (gradual traction from 55% to 100%)
const YEAR1_RAMP_WEIGHTS = [
  0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1.0, 1.0, 1.0,
];

export function getDefaultProductMix(): ProductMixItem[] {
  return BUSINESS_SECTOR_PRESETS.generico.productMix.map((p) => ({ ...p }));
}

const MONTH_NAMES = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

export function formatPeriodLabel(startDate: string, periodIndex: number): string {
  const [yearStr, monthStr] = startDate.split("-");
  const baseYear = Number(yearStr) || 2026;
  const baseMonth = (Number(monthStr) || 1) - 1;
  const totalMonths = baseMonth + periodIndex;
  const year = baseYear + Math.floor(totalMonths / 12);
  const monthIdx = ((totalMonths % 12) + 12) % 12;

  if (periodIndex === 0) {
    return `Mes 0 · Inicial (${MONTH_NAMES[monthIdx]} ${year})`;
  }
  return `Mes ${periodIndex} · ${MONTH_NAMES[monthIdx]} ${year}`;
}

function roundForCurrency(value: number, currency: CurrencyCode): number {
  if (currency === "PYG" || currency === "CLP" || currency === "COP") {
    return Math.round(value);
  }
  return Math.round(value * 100) / 100;
}

function scaleFromUsd(usdAmount: number, currency: CurrencyCode): number {
  const raw = convertAmount(usdAmount, "USD", currency, DEFAULT_EXCHANGE_RATES);
  if (currency === "PYG" || currency === "COP") {
    return Math.round(raw / 100_000) * 100_000;
  }
  if (currency === "ARS" || currency === "CLP") {
    return Math.round(raw / 10_000) * 10_000;
  }
  return Math.round(raw / 100) * 100;
}

export function buildOperatingBusinessPresetParams(
  presetId: BusinessSectorPreset,
  currency: CurrencyCode
): OperatingBusinessParams {
  const preset = BUSINESS_SECTOR_PRESETS[presetId];
  const mix = preset.productMix.map((m) => ({ ...m }));
  const summary = calculateProductMixSummary(mix);

  return {
    sectorPreset: presetId,
    initialCapex: scaleFromUsd(preset.capexUsd, currency),
    workingCapital: scaleFromUsd(preset.workingCapitalUsd, currency),
    financedCapexPercent: 0,
    annualLoanRate: 9.5,
    loanTermMonths: 60,
    loanGraceMonths: 0,
    initialMonthlyRevenue: scaleFromUsd(preset.monthlyRevenueUsd, currency),
    monthlyGrowthPercent: preset.monthlyGrowthPercent,
    enableYear1Ramp: 1,
    variableCostPercent: summary.weightedVariableCostPercent,
    commercialVariableCostPercent: 0,
    fixedMonthlyOpex: scaleFromUsd(preset.monthlyOpexUsd, currency),
    adjustFixedCostsForInflation: 1,
    horizonMonths: 24,
    productMix: mix,
  };
}

export function getDefaultTemplateParams(
  templateType: ProjectTemplateType,
  currency: CurrencyCode
): AnyTemplateParams {
  switch (templateType) {
    case "real_estate_dev":
      return {
        landPaymentMode: "cash",
        landCost: scaleFromUsd(180_000, currency),
        landBarterPercent: 20,
        landBarterUpfrontCost: scaleFromUsd(25_000, currency),
        constructionCostPerM2:
          currency === "PYG"
            ? 5_400_000
            : Math.round(
                convertAmount(720, "USD", currency, DEFAULT_EXCHANGE_RATES)
              ),
        sellableAreaM2: 1_100,
        salePricePerM2:
          currency === "PYG"
            ? 10_200_000
            : Math.round(
                convertAmount(1_380, "USD", currency, DEFAULT_EXCHANGE_RATES)
              ),
        durationMonths: 18,
        disbursementCurve: "curva_s",
        presalePercent: 45,
        commercialExpensePercent: 4,
        financedPercent: 0,
        annualLoanRate: 9.5,
        loanTermMonths: 24,
        loanGraceMonths: 0,
      };

    case "rental_property":
      return {
        acquisitionPrice: scaleFromUsd(220_000, currency),
        closingAndRenovation: scaleFromUsd(18_000, currency),
        financedPercent: 0,
        annualLoanRate: 7.5,
        loanTermMonths: 180,
        loanGraceMonths: 0,
        monthlyRent:
          currency === "PYG"
            ? 16_000_000
            : Math.round(
                convertAmount(2_150, "USD", currency, DEFAULT_EXCHANGE_RATES)
              ),
        annualVacancyPercent: 6,
        monthlyOpex:
          currency === "PYG"
            ? 3_200_000
            : Math.round(
                convertAmount(480, "USD", currency, DEFAULT_EXCHANGE_RATES)
              ),
        adjustFixedCostsForInflation: 1,
        horizonMonths: 36,
        annualAppreciationPercent: 3.5,
        includeExitSale: 1,
      };

    case "short_term_rental":
      return {
        acquisitionPrice: scaleFromUsd(145_000, currency),
        closingAndFurnishing: scaleFromUsd(18_000, currency),
        financedPercent: 0,
        annualLoanRate: 8.0,
        loanTermMonths: 180,
        loanGraceMonths: 0,
        adrNightly:
          currency === "PYG"
            ? 820_000
            : Math.round(
                convertAmount(105, "USD", currency, DEFAULT_EXCHANGE_RATES)
              ),
        occupancyPercent: 68,
        platformFeePercent: 18,
        monthlyFixedOpex:
          currency === "PYG"
            ? 3_100_000
            : Math.round(
                convertAmount(420, "USD", currency, DEFAULT_EXCHANGE_RATES)
              ),
        adjustFixedCostsForInflation: 1,
        horizonMonths: 36,
        annualAppreciationPercent: 4.0,
        includeExitSale: 1,
      };

    case "fix_and_flip":
      return {
        purchasePrice: scaleFromUsd(125_000, currency),
        closingCostsPercent: 4,
        renovationBudget: scaleFromUsd(32_000, currency),
        contingencyPercent: 10,
        holdingMonths: 9,
        monthlyHoldingCosts: scaleFromUsd(450, currency),
        targetSalePrice: scaleFromUsd(215_000, currency),
        sellingCommissionPercent: 4,
        bridgeLoanPercent: 0,
        bridgeLoanAnnualRate: 12,
      };

    case "operating_business":
      return buildOperatingBusinessPresetParams("generico", currency);

    case "financial_investment":
      return {
        initialCapital: scaleFromUsd(50_000, currency),
        monthlyContribution: scaleFromUsd(1_500, currency),
        expectedAnnualTeaPercent:
          currency === "BRL"
            ? 12.0
            : currency === "PYG" || currency === "COP"
              ? 11.5
              : currency === "MXN"
                ? 10.5
                : 8.5,
        expectedInflationPercent:
          currency === "BRL"
            ? 4.5
            : currency === "PYG"
              ? 4.2
              : currency === "COP"
                ? 5.5
                : currency === "MXN"
                  ? 4.4
                  : 2.8,
        horizonMonths: 36,
        payoutMode: "compound_maturity",
      };
  }
}

function buildDisbursementWeights(
  months: number,
  curve: DisbursementCurve
): number[] {
  const weights: number[] = [];
  for (let m = 1; m <= months; m++) {
    const x = m / months;
    if (curve === "uniforme") {
      weights.push(1);
    } else if (curve === "acelerada") {
      weights.push(1.6 - 0.9 * x);
    } else {
      const bell = Math.sin(Math.PI * ((m - 0.5) / months));
      weights.push(0.25 + bell * bell);
    }
  }
  const sum = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => w / sum);
}

export function generateCashflowPeriods(
  templateType: ProjectTemplateType,
  params: AnyTemplateParams,
  currency: CurrencyCode,
  startDate: string,
  idPrefix: string,
  inflationRateAnnual = 0
): {
  periods: CashflowPeriod[];
  equityInvested?: number;
  propertyValue?: number;
  debtAmount?: number;
  loanRateAnnual?: number;
  loanTermMonths?: number;
  loanGraceMonths?: number;
  fixedMonthlyCosts?: number;
  adjustFixedCostsForInflation?: boolean;
  variableMarginRatio?: number;
  commercialVariableCostPercent?: number;
  monthlyDebtService?: number;
  productMix?: ProductMixItem[];
} {
  const periods: CashflowPeriod[] = [];

  if (templateType === "real_estate_dev") {
    const p = params as RealEstateDevParams;
    const months = Math.max(3, Math.min(60, Math.round(p.durationMonths)));
    const isBarter = p.landPaymentMode === "barter_m2";
    const barterPct = isBarter
      ? Math.min(70, Math.max(0, p.landBarterPercent || 0))
      : 0;
    const developerSellableM2 = p.sellableAreaM2 * (1 - barterPct / 100);
    const totalConstruction = p.constructionCostPerM2 * p.sellableAreaM2;
    const upfrontLandCash = isBarter
      ? Math.max(0, p.landBarterUpfrontCost || 0)
      : Math.max(0, p.landCost);
    const totalCost = upfrontLandCash + totalConstruction;
    const grossSales = p.salePricePerM2 * developerSellableM2;
    const presaleTotal = grossSales * (p.presalePercent / 100);
    const finalSalesTotal = grossSales - presaleTotal;
    const weights = buildDisbursementWeights(months, p.disbursementCurve);

    const finRatio = Math.min(100, Math.max(0, p.financedPercent || 0)) / 100;
    const debtAmount = totalCost * finRatio;
    const loanTerm = Math.max(3, Math.round(p.loanTermMonths || months));
    const loanGrace = Math.max(
      0,
      Math.min(loanTerm - 1, Math.round(p.loanGraceMonths || 0))
    );
    const loanRate = Math.max(0, p.annualLoanRate ?? 9.5);
    const debtSchedule =
      debtAmount > 0
        ? calculateDebtAmortization(
            debtAmount,
            loanRate,
            loanTerm,
            months,
            loanGrace
          )
        : null;

    // Full loan disbursement enters project cash at Month 0:
    // covers upfront land/permits first, and any remainder stays as Available Cash (escrow) for construction draws.
    const equityUpfront = Math.max(0, upfrontLandCash - debtAmount);
    let escrowRemaining = Math.max(0, debtAmount - upfrontLandCash);

    periods.push({
      id: `${idPrefix}-m0`,
      periodIndex: 0,
      label: formatPeriodLabel(startDate, 0),
      plannedInflow: 0,
      plannedOutflow: roundForCurrency(equityUpfront, currency),
      actualInflow: null,
      actualOutflow: null,
      isCapex: true,
      status: "open",
      loanDisbursement:
        debtAmount > 0 ? roundForCurrency(debtAmount, currency) : undefined,
      notes: isBarter
        ? debtAmount > 0
          ? `Canje por m² (${barterPct.toFixed(1)}% cedido) · desembolso préstamo en caja (${Math.round(finRatio * 100)}% LTC)`
          : `Canje por m² (${barterPct.toFixed(1)}% cedido al terrenista) · proyecto ejecutivo y permisos`
        : debtAmount > 0
          ? escrowRemaining > 0
            ? `Desembolso préstamo (${Math.round(finRatio * 100)}% LTC): cubre terreno y deja saldo en caja para obra`
            : `Aporte propio de terreno neto de préstamo (${Math.round(finRatio * 100)}% LTC)`
          : "Adquisición de terreno, proyecto ejecutivo y permisos",
    });

    const presaleStart = Math.min(2, months);
    const presaleEnd = Math.max(presaleStart, months - 2);
    const presaleWindow = presaleEnd - presaleStart + 1;
    const deliveryMonths = Math.min(2, months);

    for (let m = 1; m <= months; m++) {
      const constructionDraw = totalConstruction * weights[m - 1];
      const escrowUsed = Math.min(escrowRemaining, constructionDraw);
      escrowRemaining = Math.max(0, escrowRemaining - escrowUsed);
      const equityConstructionDraw = Math.max(0, constructionDraw - escrowUsed);
      let inflow = 0;

      if (m >= presaleStart && m <= presaleEnd && presaleWindow > 0) {
        inflow += presaleTotal / presaleWindow;
      }
      if (m > months - deliveryMonths) {
        inflow += finalSalesTotal / deliveryMonths;
      }

      const commercialCost = inflow * (p.commercialExpensePercent / 100);
      const debtRow = debtSchedule?.rows[m - 1];
      const periodDebtService = debtRow ? debtRow.payment : 0;
      const debtPayoffAtDelivery =
        m === months ? (debtSchedule?.remainingBalanceAtHorizon ?? 0) : 0;
      const totalOutflow =
        equityConstructionDraw +
        commercialCost +
        periodDebtService +
        debtPayoffAtDelivery;

      periods.push({
        id: `${idPrefix}-m${m}`,
        periodIndex: m,
        label: formatPeriodLabel(startDate, m),
        plannedInflow: roundForCurrency(inflow, currency),
        plannedOutflow: roundForCurrency(totalOutflow, currency),
        actualInflow: null,
        actualOutflow: null,
        isCapex: true,
        status: "open",
        escrowCapexUsed:
          escrowUsed > 0 ? roundForCurrency(escrowUsed, currency) : undefined,
        notes:
          m === months && debtPayoffAtDelivery > 0
            ? isBarter
              ? "Entrega final (incl. m² de canje), cobro saldo y cancelación de crédito"
              : "Entrega final, cobro saldo y cancelación de crédito de obra"
            : m > months - deliveryMonths
              ? isBarter
                ? "Entrega de unidades (incl. m² de canje) y cobro saldo final"
                : "Entrega de unidades y cobro saldo final"
              : m >= presaleStart && m <= presaleEnd
                ? escrowUsed > 0
                  ? "Obra cubierta con caja del préstamo, servicio de deuda y preventas"
                  : debtAmount > 0
                    ? "Avance de obra (aporte propio), servicio de deuda y preventas"
                    : "Avance de obra y cuotas de preventa"
                : escrowUsed > 0
                  ? "Obra cubierta con caja del préstamo y servicio de deuda"
                  : debtAmount > 0
                    ? "Inicio de obra (aporte propio) y servicio de deuda"
                    : "Inicio de obra y fundaciones",
      });
    }

    // Peak equity required = deepest cumulative cash deficit across land + construction net of presales & debt
    let runningCum = 0;
    let peakDeficit = equityUpfront;
    for (const per of periods) {
      runningCum += per.plannedInflow - per.plannedOutflow;
      if (-runningCum > peakDeficit) {
        peakDeficit = -runningCum;
      }
    }

    return {
      periods,
      propertyValue: roundForCurrency(totalCost, currency),
      equityInvested: roundForCurrency(peakDeficit, currency),
      debtAmount: debtAmount > 0 ? roundForCurrency(debtAmount, currency) : undefined,
      loanRateAnnual: debtAmount > 0 ? loanRate : undefined,
      loanTermMonths: debtAmount > 0 ? loanTerm : undefined,
      loanGraceMonths: debtAmount > 0 ? loanGrace : undefined,
      monthlyDebtService:
        debtAmount > 0
          ? roundForCurrency(debtSchedule?.monthlyPayment ?? 0, currency)
          : undefined,
    };
  }

  if (templateType === "rental_property") {
    const p = params as RentalPropertyParams;
    const months = Math.max(3, Math.min(120, Math.round(p.horizonMonths)));
    const loanTerm = Math.max(12, Math.round(p.loanTermMonths || 180));
    const loanGrace = Math.max(
      0,
      Math.min(loanTerm - 1, Math.round(p.loanGraceMonths || 0))
    );
    const totalPropertyCost = p.acquisitionPrice + p.closingAndRenovation;
    const finRatio = Math.min(100, Math.max(0, p.financedPercent || 0)) / 100;
    const debtAmount = totalPropertyCost * finRatio;
    const equityInvested = Math.max(0, totalPropertyCost - debtAmount);
    const adjustOpex = p.adjustFixedCostsForInflation !== 0;

    const debtSchedule =
      debtAmount > 0
        ? calculateDebtAmortization(
            debtAmount,
            p.annualLoanRate,
            loanTerm,
            months,
            loanGrace
          )
        : null;

    const effectiveMonthlyRent =
      p.monthlyRent * (1 - p.annualVacancyPercent / 100);

    periods.push({
      id: `${idPrefix}-m0`,
      periodIndex: 0,
      label: formatPeriodLabel(startDate, 0),
      plannedInflow: 0,
      plannedOutflow: roundForCurrency(equityInvested, currency),
      actualInflow: null,
      actualOutflow: null,
      isCapex: true,
      status: "open",
      loanDisbursement:
        debtAmount > 0 ? roundForCurrency(debtAmount, currency) : undefined,
      notes:
        debtAmount > 0
          ? `Adquisición, escritura y reforma (${Math.round(finRatio * 100)}% financiado)`
          : "Adquisición de propiedad, escritura y puesta a punto",
    });

    for (let m = 1; m <= months; m++) {
      const yearIndex = Math.floor((m - 1) / 12);
      const rentEscalator = Math.pow(
        1 + p.annualAppreciationPercent / 100,
        yearIndex
      );
      const opexEscalator =
        adjustOpex && inflationRateAnnual > 0
          ? Math.pow(1 + inflationRateAnnual / 100, yearIndex)
          : 1;
      let inflow = effectiveMonthlyRent * rentEscalator;
      const debtRow = debtSchedule?.rows[m - 1];
      const periodDebtService = debtRow ? debtRow.payment : 0;
      const periodOpex = p.monthlyOpex * opexEscalator;
      const outflow = periodOpex + periodDebtService;

      if (m === months && p.includeExitSale === 1) {
        const exitValue =
          p.acquisitionPrice *
          Math.pow(1 + p.annualAppreciationPercent / 100, months / 12);
        const remainingDebt = debtSchedule?.remainingBalanceAtHorizon ?? 0;
        inflow += Math.max(0, exitValue - remainingDebt);
      }

      periods.push({
        id: `${idPrefix}-m${m}`,
        periodIndex: m,
        label: formatPeriodLabel(startDate, m),
        plannedInflow: roundForCurrency(inflow, currency),
        plannedOutflow: roundForCurrency(outflow, currency),
        actualInflow: null,
        actualOutflow: null,
        isCapex: false,
        status: "open",
        notes:
          m === months && p.includeExitSale === 1
            ? "Renta mensual + valor residual neto de deuda"
            : debtRow?.isGrace
              ? "Renta mensual menos OPEX e interés (período de gracia)"
              : yearIndex > 0 && adjustOpex && inflationRateAnnual > 0
                ? `Renta mensual menos OPEX ajustado por inflación (Año ${yearIndex + 1})`
                : "Renta neta de vacancia menos OPEX",
      });
    }

    return {
      periods,
      propertyValue: roundForCurrency(totalPropertyCost, currency),
      equityInvested: roundForCurrency(equityInvested, currency),
      debtAmount: roundForCurrency(debtAmount, currency),
      loanRateAnnual: debtAmount > 0 ? p.annualLoanRate : undefined,
      loanTermMonths: debtAmount > 0 ? loanTerm : undefined,
      loanGraceMonths: debtAmount > 0 ? loanGrace : undefined,
      fixedMonthlyCosts: roundForCurrency(p.monthlyOpex, currency),
      adjustFixedCostsForInflation: adjustOpex,
      variableMarginRatio: Math.max(0.05, 1 - p.annualVacancyPercent / 100),
      monthlyDebtService: roundForCurrency(
        debtSchedule?.monthlyPayment ?? 0,
        currency
      ),
    };
  }

  if (templateType === "short_term_rental") {
    const p = params as ShortTermRentalParams;
    const months = Math.max(3, Math.min(120, Math.round(p.horizonMonths)));
    const loanTerm = Math.max(12, Math.round(p.loanTermMonths || 180));
    const loanGrace = Math.max(
      0,
      Math.min(loanTerm - 1, Math.round(p.loanGraceMonths || 0))
    );
    const totalPropertyCost = p.acquisitionPrice + p.closingAndFurnishing;
    const finRatio = Math.min(100, Math.max(0, p.financedPercent || 0)) / 100;
    const debtAmount = totalPropertyCost * finRatio;
    const equityInvested = Math.max(0, totalPropertyCost - debtAmount);
    const adjustOpex = p.adjustFixedCostsForInflation !== 0;

    const debtSchedule =
      debtAmount > 0
        ? calculateDebtAmortization(
            debtAmount,
            p.annualLoanRate,
            loanTerm,
            months,
            loanGrace
          )
        : null;

    const grossMonthlyRevenue =
      p.adrNightly * 30.4 * (Math.min(100, Math.max(0, p.occupancyPercent)) / 100);
    const platformRatio = Math.min(60, Math.max(0, p.platformFeePercent)) / 100;

    periods.push({
      id: `${idPrefix}-m0`,
      periodIndex: 0,
      label: formatPeriodLabel(startDate, 0),
      plannedInflow: 0,
      plannedOutflow: roundForCurrency(equityInvested, currency),
      actualInflow: null,
      actualOutflow: null,
      isCapex: true,
      status: "open",
      loanDisbursement:
        debtAmount > 0 ? roundForCurrency(debtAmount, currency) : undefined,
      notes:
        debtAmount > 0
          ? `Adquisición, reforma y amoblamiento Airbnb (${Math.round(finRatio * 100)}% financiado)`
          : "Adquisición, escritura y equipamiento / amoblamiento Airbnb",
    });

    for (let m = 1; m <= months; m++) {
      const yearIndex = Math.floor((m - 1) / 12);
      const adrEscalator = Math.pow(
        1 + p.annualAppreciationPercent / 100,
        yearIndex
      );
      const opexEscalator =
        adjustOpex && inflationRateAnnual > 0
          ? Math.pow(1 + inflationRateAnnual / 100, yearIndex)
          : 1;
      const monthlyRevenue = grossMonthlyRevenue * adrEscalator;
      const platformFee = monthlyRevenue * platformRatio;
      const debtRow = debtSchedule?.rows[m - 1];
      const periodDebtService = debtRow ? debtRow.payment : 0;
      const periodFixedOpex = p.monthlyFixedOpex * opexEscalator;

      let inflow = monthlyRevenue;
      const outflow = platformFee + periodFixedOpex + periodDebtService;

      if (m === months && p.includeExitSale === 1) {
        const exitValue =
          p.acquisitionPrice *
          Math.pow(1 + p.annualAppreciationPercent / 100, months / 12);
        const remainingDebt = debtSchedule?.remainingBalanceAtHorizon ?? 0;
        inflow += Math.max(0, exitValue - remainingDebt);
      }

      periods.push({
        id: `${idPrefix}-m${m}`,
        periodIndex: m,
        label: formatPeriodLabel(startDate, m),
        plannedInflow: roundForCurrency(inflow, currency),
        plannedOutflow: roundForCurrency(outflow, currency),
        actualInflow: null,
        actualOutflow: null,
        isCapex: false,
        status: "open",
        notes:
          m === months && p.includeExitSale === 1
            ? "Ingreso Airbnb + venta residual neta de deuda"
            : yearIndex > 0 && adjustOpex && inflationRateAnnual > 0
              ? `ADR × ${p.occupancyPercent}% ocup. · OPEX ajustado por inflación (Año ${yearIndex + 1})`
              : `ADR × ${p.occupancyPercent}% ocup. menos gestión y servicios`,
      });
    }

    return {
      periods,
      propertyValue: roundForCurrency(totalPropertyCost, currency),
      equityInvested: roundForCurrency(equityInvested, currency),
      debtAmount: roundForCurrency(debtAmount, currency),
      loanRateAnnual: debtAmount > 0 ? p.annualLoanRate : undefined,
      loanTermMonths: debtAmount > 0 ? loanTerm : undefined,
      loanGraceMonths: debtAmount > 0 ? loanGrace : undefined,
      fixedMonthlyCosts: roundForCurrency(p.monthlyFixedOpex, currency),
      adjustFixedCostsForInflation: adjustOpex,
      variableMarginRatio: Math.max(0.05, 1 - platformRatio),
      monthlyDebtService: roundForCurrency(
        debtSchedule?.monthlyPayment ?? 0,
        currency
      ),
    };
  }

  if (templateType === "fix_and_flip") {
    const p = params as FixAndFlipParams;
    const months = Math.max(3, Math.min(36, Math.round(p.holdingMonths)));
    const closingCost = p.purchasePrice * (p.closingCostsPercent / 100);
    const totalReno =
      p.renovationBudget * (1 + p.contingencyPercent / 100);
    const upfrontPurchase = p.purchasePrice + closingCost;
    const totalCost = upfrontPurchase + totalReno;
    const finRatio = Math.min(100, Math.max(0, p.bridgeLoanPercent || 0)) / 100;
    const debtAmount = totalCost * finRatio;
    const equityAtPurchase = Math.max(0, upfrontPurchase - debtAmount);
    let escrowRemaining = Math.max(0, debtAmount - upfrontPurchase);

    const monthlyBridgeInterest =
      debtAmount > 0 ? (debtAmount * (p.bridgeLoanAnnualRate / 100)) / 12 : 0;

    // Renovation deployed across months 1 .. max(1, months - 2)
    const renoMonths = Math.max(1, months - 2);
    const monthlyRenoDraw = totalReno / renoMonths;

    periods.push({
      id: `${idPrefix}-m0`,
      periodIndex: 0,
      label: formatPeriodLabel(startDate, 0),
      plannedInflow: 0,
      plannedOutflow: roundForCurrency(equityAtPurchase, currency),
      actualInflow: null,
      actualOutflow: null,
      isCapex: true,
      status: "open",
      loanDisbursement:
        debtAmount > 0 ? roundForCurrency(debtAmount, currency) : undefined,
      notes:
        debtAmount > 0 && escrowRemaining > 0
          ? "Desembolso crédito puente: cubre compra/cierre y deja saldo en caja para remodelación"
          : "Compra del inmueble y gastos de escritura (neto crédito puente)",
    });

    let totalEquityReno = 0;
    for (let m = 1; m <= months; m++) {
      const isFinal = m === months;
      const renoDraw = m <= renoMonths ? monthlyRenoDraw : 0;
      const escrowUsed = Math.min(escrowRemaining, renoDraw);
      escrowRemaining = Math.max(0, escrowRemaining - escrowUsed);
      const equityRenoDraw = Math.max(0, renoDraw - escrowUsed);
      totalEquityReno += equityRenoDraw;
      const sellCommission = isFinal
        ? p.targetSalePrice * (p.sellingCommissionPercent / 100)
        : 0;
      const bridgePayoff = isFinal ? debtAmount : 0;

      const inflow = isFinal ? p.targetSalePrice : 0;
      const outflow =
        equityRenoDraw +
        p.monthlyHoldingCosts +
        monthlyBridgeInterest +
        sellCommission +
        bridgePayoff;

      periods.push({
        id: `${idPrefix}-m${m}`,
        periodIndex: m,
        label: formatPeriodLabel(startDate, m),
        plannedInflow: roundForCurrency(inflow, currency),
        plannedOutflow: roundForCurrency(outflow, currency),
        actualInflow: null,
        actualOutflow: null,
        isCapex: m <= renoMonths,
        status: "open",
        escrowCapexUsed:
          escrowUsed > 0 ? roundForCurrency(escrowUsed, currency) : undefined,
        notes: isFinal
          ? "Venta final del inmueble, comisión y cancelación crédito puente"
          : m <= renoMonths
            ? escrowUsed > 0
              ? "Remodelación cubierta con caja del crédito puente + tenencia"
              : "Obra de remodelación + gastos de tenencia"
            : "Comercialización y gastos de tenencia",
      });
    }

    return {
      periods,
      propertyValue: roundForCurrency(totalCost, currency),
      equityInvested: roundForCurrency(equityAtPurchase + totalEquityReno, currency),
      debtAmount: roundForCurrency(debtAmount, currency),
      loanRateAnnual: debtAmount > 0 ? p.bridgeLoanAnnualRate : undefined,
      loanTermMonths: debtAmount > 0 ? months : undefined,
      loanGraceMonths: debtAmount > 0 ? Math.max(0, months - 1) : undefined,
      fixedMonthlyCosts: roundForCurrency(
        p.monthlyHoldingCosts + monthlyBridgeInterest,
        currency
      ),
      variableMarginRatio: Math.max(0.05, 1 - p.sellingCommissionPercent / 100),
    };
  }

  if (templateType === "operating_business") {
    const p = params as OperatingBusinessParams;
    const months = Math.max(3, Math.min(60, Math.round(p.horizonMonths)));
    const totalInitialCapex = p.initialCapex + p.workingCapital;
    const finRatio = Math.min(100, Math.max(0, p.financedCapexPercent || 0)) / 100;
    const debtAmount = totalInitialCapex * finRatio;
    const equityInitial = Math.max(0, totalInitialCapex - debtAmount);
    const loanTerm = Math.max(12, Math.round(p.loanTermMonths || 60));
    const loanGrace = Math.max(
      0,
      Math.min(loanTerm - 1, Math.round(p.loanGraceMonths || 0))
    );

    const debtSchedule =
      debtAmount > 0
        ? calculateDebtAmortization(
            debtAmount,
            p.annualLoanRate || 9.5,
            loanTerm,
            months,
            loanGrace
          )
        : null;

    const mixItems =
      p.productMix && p.productMix.length > 0
        ? p.productMix
        : getDefaultProductMix();
    const mixSummary = calculateProductMixSummary(mixItems);
    const effectiveVarCostPct = mixSummary.weightedVariableCostPercent;
    const commercialVarPct = Math.max(
      0,
      Math.min(80, p.commercialVariableCostPercent || 0)
    );
    const netContributionRatio = Math.max(
      0.01,
      mixSummary.weightedMarginRatio - commercialVarPct / 100
    );
    const adjustOpex = p.adjustFixedCostsForInflation !== 0;

    periods.push({
      id: `${idPrefix}-m0`,
      periodIndex: 0,
      label: formatPeriodLabel(startDate, 0),
      plannedInflow: 0,
      plannedOutflow: roundForCurrency(equityInitial, currency),
      actualInflow: null,
      actualOutflow: null,
      isCapex: true,
      status: "open",
      loanDisbursement:
        debtAmount > 0 ? roundForCurrency(debtAmount, currency) : undefined,
      notes:
        debtAmount > 0
          ? debtAmount > p.initialCapex
            ? `Desembolso préstamo (${Math.round(finRatio * 100)}%): cubre equipamiento y deja capital de trabajo en caja`
            : "Aporte propio CAPEX y capital de trabajo (resto financiado con banco)"
          : "CAPEX en equipamiento, adecuación y capital de trabajo inicial",
    });

    for (let m = 1; m <= months; m++) {
      const yearIndex = Math.floor((m - 1) / 12);
      const rampFactor =
        p.enableYear1Ramp === 1 && m <= 12 ? YEAR1_RAMP_WEIGHTS[m - 1] : 1.0;
      const growthFactor = Math.pow(1 + p.monthlyGrowthPercent / 100, m - 1);
      const revenue = p.initialMonthlyRevenue * growthFactor * rampFactor;
      const cogsCost = revenue * (effectiveVarCostPct / 100);
      const commercialVarCost = revenue * (commercialVarPct / 100);
      const opexEscalator =
        adjustOpex && inflationRateAnnual > 0
          ? Math.pow(1 + inflationRateAnnual / 100, yearIndex)
          : 1;
      const periodFixedOpex = p.fixedMonthlyOpex * opexEscalator;
      const debtRow = debtSchedule?.rows[m - 1];
      const periodDebtService = debtRow ? debtRow.payment : 0;
      const totalOutflow =
        cogsCost + commercialVarCost + periodFixedOpex + periodDebtService;

      const inflationNote =
        yearIndex > 0 && adjustOpex && inflationRateAnnual > 0
          ? ` · OPEX +inf. Año ${yearIndex + 1}`
          : "";

      periods.push({
        id: `${idPrefix}-m${m}`,
        periodIndex: m,
        label: formatPeriodLabel(startDate, m),
        plannedInflow: roundForCurrency(revenue, currency),
        plannedOutflow: roundForCurrency(totalOutflow, currency),
        actualInflow: null,
        actualOutflow: null,
        isCapex: false,
        status: "open",
        notes:
          rampFactor < 1
            ? `Rampa Año 1 (${Math.round(rampFactor * 100)}%) · margen bruto ${mixSummary.weightedGrossMarginPercent.toFixed(1)}%${commercialVarPct > 0 ? ` · var. com. ${commercialVarPct.toFixed(1)}%` : ""}`
            : `Operación Mes ${m} (margen bruto ${mixSummary.weightedGrossMarginPercent.toFixed(1)}%${commercialVarPct > 0 ? ` · var. com. ${commercialVarPct.toFixed(1)}%` : ""}${inflationNote})`,
      });
    }

    return {
      periods,
      propertyValue: roundForCurrency(totalInitialCapex, currency),
      equityInvested: roundForCurrency(equityInitial, currency),
      debtAmount: roundForCurrency(debtAmount, currency),
      loanRateAnnual: debtAmount > 0 ? p.annualLoanRate || 9.5 : undefined,
      loanTermMonths: debtAmount > 0 ? loanTerm : undefined,
      loanGraceMonths: debtAmount > 0 ? loanGrace : undefined,
      fixedMonthlyCosts: roundForCurrency(p.fixedMonthlyOpex, currency),
      adjustFixedCostsForInflation: adjustOpex,
      variableMarginRatio: netContributionRatio,
      commercialVariableCostPercent: commercialVarPct,
      monthlyDebtService: roundForCurrency(
        debtSchedule?.monthlyPayment ?? 0,
        currency
      ),
      productMix: mixItems,
    };
  }

  // financial_investment
  const p = params as FinancialInvestmentParams;
  const months = Math.max(3, Math.min(120, Math.round(p.horizonMonths)));
  const monthlyRate = Math.pow(1 + p.expectedAnnualTeaPercent / 100, 1 / 12) - 1;
  const payoutMode: FinancialPayoutMode = p.payoutMode ?? "compound_maturity";

  periods.push({
    id: `${idPrefix}-m0`,
    periodIndex: 0,
    label: formatPeriodLabel(startDate, 0),
    plannedInflow: 0,
    plannedOutflow: roundForCurrency(p.initialCapital, currency),
    actualInflow: null,
    actualOutflow: null,
    isCapex: true,
    status: "open",
    notes: "Capital inicial invertido en instrumento financiero",
  });

  let portfolioBalance = p.initialCapital;
  let totalContributions = 0;

  for (let m = 1; m <= months; m++) {
    const isFinal = m === months;
    const contribution = isFinal ? 0 : p.monthlyContribution;
    totalContributions += contribution;

    if (payoutMode === "monthly_interest") {
      const interestEarned = portfolioBalance * monthlyRate;
      portfolioBalance += contribution;
      const inflow = isFinal ? interestEarned + portfolioBalance : interestEarned;

      periods.push({
        id: `${idPrefix}-m${m}`,
        periodIndex: m,
        label: formatPeriodLabel(startDate, m),
        plannedInflow: roundForCurrency(inflow, currency),
        plannedOutflow: roundForCurrency(contribution, currency),
        actualInflow: null,
        actualOutflow: null,
        isCapex: contribution > 0,
        status: "open",
        notes: isFinal
          ? "Último cupón de interés + rescate total de capital"
          : contribution > 0
            ? "Cobro mensual de intereses + aporte periódico"
            : "Cobro mensual de intereses / cupón",
      });
    } else {
      portfolioBalance = portfolioBalance * (1 + monthlyRate) + contribution;
      periods.push({
        id: `${idPrefix}-m${m}`,
        periodIndex: m,
        label: formatPeriodLabel(startDate, m),
        plannedInflow: isFinal ? roundForCurrency(portfolioBalance, currency) : 0,
        plannedOutflow: roundForCurrency(contribution, currency),
        actualInflow: null,
        actualOutflow: null,
        isCapex: contribution > 0,
        status: "open",
        notes: isFinal
          ? "Rescate de capital acumulado + rendimientos compuestos"
          : contribution > 0
            ? "Aporte mensual periódico (interés compuesto)"
            : "Devengamiento de interés compuesto",
      });
    }
  }

  return {
    periods,
    equityInvested: roundForCurrency(
      p.initialCapital + totalContributions,
      currency
    ),
  };
}

export function createProjectFromTemplate(input: {
  id: string;
  name: string;
  description: string;
  templateType: ProjectTemplateType;
  country: CountryCode;
  currency: CurrencyCode;
  startDate: string;
  discountRateAnnual: number;
  inflationRateAnnual?: number;
  benchmarkRateAnnual?: number;
  params: AnyTemplateParams;
  timestamp?: string;
}): InvestmentProject {
  const countryCfg = COUNTRIES[input.country];
  const resolvedInflation =
    input.inflationRateAnnual ?? getDefaultInflationRate(input.currency);
  const generated = generateCashflowPeriods(
    input.templateType,
    input.params,
    input.currency,
    input.startDate,
    input.id,
    resolvedInflation
  );

  const now = input.timestamp ?? "2026-01-01T00:00:00.000Z";
  const templateParams: Record<string, number | string> = {};
  for (const [k, v] of Object.entries(input.params)) {
    if (typeof v === "number" || typeof v === "string") {
      templateParams[k] = v;
    }
  }
  if (generated.monthlyDebtService !== undefined) {
    templateParams.monthlyDebtService = generated.monthlyDebtService;
  }

  return {
    id: input.id,
    name: input.name.trim(),
    description: input.description.trim(),
    templateType: input.templateType,
    country: input.country,
    currency: input.currency,
    startDate: input.startDate,
    discountRateAnnual: input.discountRateAnnual,
    inflationRateAnnual: resolvedInflation,
    benchmarkRateAnnual: input.benchmarkRateAnnual ?? 6.5,
    taxRateReference: countryCfg.incomeTaxRate,
    vatRateReference: countryCfg.vatRate,
    applyIncomeTax: false,
    equityInvested: generated.equityInvested,
    propertyValue: generated.propertyValue,
    debtAmount: generated.debtAmount,
    loanRateAnnual: generated.loanRateAnnual,
    loanTermMonths: generated.loanTermMonths,
    loanGraceMonths: generated.loanGraceMonths,
    fixedMonthlyCosts: generated.fixedMonthlyCosts,
    adjustFixedCostsForInflation: generated.adjustFixedCostsForInflation,
    variableMarginRatio: generated.variableMarginRatio,
    commercialVariableCostPercent: generated.commercialVariableCostPercent,
    productMix: generated.productMix,
    templateParams,
    periods: generated.periods,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Reprojects plannedInflow and plannedOutflow for open operating periods
 * (periodIndex > 0 && status === "open") when key assumptions are edited
 * (e.g. monthlyGrowthPercent, initialMonthlyRevenue, fixedMonthlyCosts,
 * adjustFixedCostsForInflation, inflationRateAnnual, commercialVariableCostPercent,
 * enableYear1Ramp, or debt parameters).
 * Preserves Month 0, all closed periods, and all recorded actuals untouched.
 */
export function reprojectOpenPeriodsForEdit(
  project: InvestmentProject,
  updates: {
    initialMonthlyRevenue?: number;
    monthlyGrowthPercent: number;
    enableYear1Ramp?: number;
    fixedMonthlyCosts: number;
    adjustFixedCostsForInflation?: boolean;
    inflationRateAnnual?: number;
    commercialVariableCostPercent: number;
    debtAmount: number;
    loanRateAnnual: number;
    loanTermMonths: number;
    loanGraceMonths: number;
  }
): {
  periods: CashflowPeriod[];
  variableMarginRatio: number | undefined;
  monthlyDebtService: number;
} {
  const months = Math.max(1, project.periods.length - 1);
  const debtSchedule =
    updates.debtAmount > 0
      ? calculateDebtAmortization(
          updates.debtAmount,
          updates.loanRateAnnual,
          Math.max(1, Math.round(updates.loanTermMonths)),
          months,
          Math.max(0, Math.round(updates.loanGraceMonths))
        )
      : null;
  const monthlyDebtService = debtSchedule?.monthlyPayment ?? 0;

  const adjustOpex =
    updates.adjustFixedCostsForInflation ??
    project.adjustFixedCostsForInflation !== false;
  const inflationPct =
    updates.inflationRateAnnual ?? project.inflationRateAnnual ?? 0;
  const getOpexEscalator = (periodIndex: number): number => {
    if (!adjustOpex || inflationPct <= 0 || periodIndex <= 0) return 1;
    const yearIndex = Math.floor((periodIndex - 1) / 12);
    return Math.pow(1 + inflationPct / 100, yearIndex);
  };

  if (project.templateType === "operating_business") {
    const mixItems =
      project.productMix && project.productMix.length > 0
        ? project.productMix
        : getDefaultProductMix();
    const mixSummary = calculateProductMixSummary(mixItems);
    const cogsRatio = mixSummary.weightedVariableCostPercent / 100;
    const commVarPct = Math.max(
      0,
      Math.min(80, updates.commercialVariableCostPercent)
    );
    const commVarRatio = commVarPct / 100;
    const netContribRatio = Math.max(
      0.01,
      mixSummary.weightedMarginRatio - commVarRatio
    );

    const baseRevenue =
      updates.initialMonthlyRevenue !== undefined &&
      updates.initialMonthlyRevenue >= 0
        ? updates.initialMonthlyRevenue
        : Number(
            project.templateParams.initialMonthlyRevenue ??
              project.periods[1]?.plannedInflow ??
              0
          );
    const rampEnabled =
      updates.enableYear1Ramp !== undefined
        ? updates.enableYear1Ramp === 1
        : Number(project.templateParams.enableYear1Ramp ?? 0) === 1;

    const periods = project.periods.map((period) => {
      if (period.periodIndex === 0 || period.status === "closed") {
        return period;
      }
      const m = period.periodIndex;
      const yearIndex = Math.floor((m - 1) / 12);
      const rampFactor =
        rampEnabled && m <= 12 ? YEAR1_RAMP_WEIGHTS[m - 1] : 1.0;
      const growthFactor = Math.pow(1 + updates.monthlyGrowthPercent / 100, m - 1);
      const revenue = baseRevenue * growthFactor * rampFactor;
      const periodFixedOpex = updates.fixedMonthlyCosts * getOpexEscalator(m);
      const periodDebt = debtSchedule?.rows[m - 1]?.payment ?? 0;
      const outflow =
        revenue * (cogsRatio + commVarRatio) + periodFixedOpex + periodDebt;

      const inflationNote =
        yearIndex > 0 && adjustOpex && inflationPct > 0
          ? ` · OPEX +inf. Año ${yearIndex + 1}`
          : "";

      return {
        ...period,
        plannedInflow: roundForCurrency(revenue, project.currency),
        plannedOutflow: roundForCurrency(outflow, project.currency),
        notes:
          rampFactor < 1
            ? `Rampa Año 1 (${Math.round(rampFactor * 100)}%) · crec. ${updates.monthlyGrowthPercent.toFixed(1)}%/m · margen bruto ${mixSummary.weightedGrossMarginPercent.toFixed(1)}%`
            : `Operación Mes ${m} (crec. ${updates.monthlyGrowthPercent.toFixed(1)}%/m · margen bruto ${mixSummary.weightedGrossMarginPercent.toFixed(1)}%${inflationNote})`,
      };
    });

    return {
      periods,
      variableMarginRatio: netContribRatio,
      monthlyDebtService: roundForCurrency(monthlyDebtService, project.currency),
    };
  }

  const prevDebtSchedule =
    project.debtAmount && project.debtAmount > 0
      ? calculateDebtAmortization(
          project.debtAmount,
          project.loanRateAnnual ??
            Number(project.templateParams.annualLoanRate ?? 7.5),
          Math.max(
            1,
            Math.round(
              project.loanTermMonths ??
                Number(project.templateParams.loanTermMonths ?? 180)
            )
          ),
          months,
          Math.max(
            0,
            Math.round(
              project.loanGraceMonths ??
                Number(project.templateParams.loanGraceMonths ?? 0)
            )
          )
        )
      : null;
  const exitDebtBalanceDelta =
    (prevDebtSchedule?.remainingBalanceAtHorizon ?? 0) -
    (debtSchedule?.remainingBalanceAtHorizon ?? 0);

  if (project.templateType === "rental_property") {
    const prevGrowth = Number(project.templateParams.monthlyGrowthPercent ?? 0);
    const commVarRatio =
      Math.max(0, Math.min(80, updates.commercialVariableCostPercent)) / 100;
    const includeExitSale = Number(project.templateParams.includeExitSale ?? 1) === 1;

    const periods = project.periods.map((period) => {
      if (period.periodIndex === 0 || period.status === "closed") {
        return period;
      }
      const m = period.periodIndex;
      const yearIndex = Math.floor((m - 1) / 12);
      const prevFactor = Math.pow(1 + prevGrowth / 100, m - 1);
      const nextFactor = Math.pow(1 + updates.monthlyGrowthPercent / 100, m - 1);
      const scale = prevFactor > 0 ? nextFactor / prevFactor : 1;
      const baseInflow = period.plannedInflow * scale;
      const nextInflow =
        m === months && includeExitSale
          ? Math.max(0, baseInflow + exitDebtBalanceDelta)
          : baseInflow;
      const periodFixedOpex = updates.fixedMonthlyCosts * getOpexEscalator(m);
      const periodDebt = debtSchedule?.rows[m - 1]?.payment ?? 0;
      const operatingRev =
        m === months && includeExitSale
          ? (project.periods[Math.max(1, m - 1)]?.plannedInflow ?? baseInflow) * scale
          : nextInflow;
      const outflow =
        operatingRev * commVarRatio + periodFixedOpex + periodDebt;

      return {
        ...period,
        plannedInflow: roundForCurrency(nextInflow, project.currency),
        plannedOutflow: roundForCurrency(outflow, project.currency),
        notes:
          m === months && includeExitSale
            ? "Renta mensual + valor residual neto de deuda"
            : yearIndex > 0 && adjustOpex && inflationPct > 0
              ? `Renta mensual menos OPEX ajustado por inflación (Año ${yearIndex + 1})`
              : "Renta neta de vacancia menos OPEX",
      };
    });

    return {
      periods,
      variableMarginRatio: project.variableMarginRatio,
      monthlyDebtService: roundForCurrency(monthlyDebtService, project.currency),
    };
  }

  if (project.templateType === "short_term_rental") {
    const prevGrowth = Number(project.templateParams.monthlyGrowthPercent ?? 0);
    const platformRatio =
      Math.min(60, Math.max(0, Number(project.templateParams.platformFeePercent ?? 18))) /
      100;
    const commVarRatio =
      Math.max(0, Math.min(80, updates.commercialVariableCostPercent)) / 100;
    const includeExitSale = Number(project.templateParams.includeExitSale ?? 1) === 1;
    const adrNightly = Number(project.templateParams.adrNightly ?? 0);
    const occupancyPct = Number(project.templateParams.occupancyPercent ?? 68);
    const annualApprec = Number(
      project.templateParams.annualAppreciationPercent ?? 3.5
    );

    const periods = project.periods.map((period) => {
      if (period.periodIndex === 0 || period.status === "closed") {
        return period;
      }
      const m = period.periodIndex;
      const yearIndex = Math.floor((m - 1) / 12);
      const prevFactor = Math.pow(1 + prevGrowth / 100, m - 1);
      const nextFactor = Math.pow(1 + updates.monthlyGrowthPercent / 100, m - 1);
      const scale = prevFactor > 0 ? nextFactor / prevFactor : 1;
      const baseInflow = period.plannedInflow * scale;
      const nextInflow =
        m === months && includeExitSale
          ? Math.max(0, baseInflow + exitDebtBalanceDelta)
          : baseInflow;
      const operatingRev =
        m === months && includeExitSale
          ? adrNightly > 0
            ? adrNightly *
              30.4 *
              (Math.min(100, Math.max(0, occupancyPct)) / 100) *
              Math.pow(1 + annualApprec / 100, yearIndex) *
              scale
            : (project.periods[Math.max(1, m - 1)]?.plannedInflow ?? baseInflow) *
              scale
          : nextInflow;
      const periodFixedOpex = updates.fixedMonthlyCosts * getOpexEscalator(m);
      const periodDebt = debtSchedule?.rows[m - 1]?.payment ?? 0;
      const outflow =
        operatingRev * (platformRatio + commVarRatio) +
        periodFixedOpex +
        periodDebt;

      return {
        ...period,
        plannedInflow: roundForCurrency(nextInflow, project.currency),
        plannedOutflow: roundForCurrency(outflow, project.currency),
        notes:
          m === months && includeExitSale
            ? "Ingreso Airbnb + venta residual neta de deuda"
            : yearIndex > 0 && adjustOpex && inflationPct > 0
              ? `ADR × ${occupancyPct}% ocup. · OPEX ajustado por inflación (Año ${yearIndex + 1})`
              : `ADR × ${occupancyPct}% ocup. menos gestión y servicios`,
      };
    });

    return {
      periods,
      variableMarginRatio: Math.max(0.05, 1 - platformRatio - commVarRatio),
      monthlyDebtService: roundForCurrency(monthlyDebtService, project.currency),
    };
  }

  if (project.templateType === "real_estate_dev") {
    const isBarter = project.templateParams.landPaymentMode === "barter_m2";
    const upfrontLandCash = isBarter
      ? Math.max(0, Number(project.templateParams.landBarterUpfrontCost ?? 0))
      : Math.max(0, Number(project.templateParams.landCost ?? 0));
    const totalConstruction =
      Number(project.templateParams.constructionCostPerM2 ?? 0) *
      Number(project.templateParams.sellableAreaM2 ?? 0);
    const curve = (String(
      project.templateParams.disbursementCurve ?? "curva_s"
    ) as DisbursementCurve);
    const weights = buildDisbursementWeights(months, curve);
    const commPct = Math.max(
      0,
      Number(project.templateParams.commercialExpensePercent ?? 4)
    );
    const prevGrowth = Number(project.templateParams.monthlyGrowthPercent ?? 0);
    const newDebt = Math.max(0, updates.debtAmount);
    const equityUpfront = Math.max(0, upfrontLandCash - newDebt);
    let escrowRemaining = Math.max(0, newDebt - upfrontLandCash);

    const periods = project.periods.map((period) => {
      if (period.periodIndex === 0) {
        if (period.status === "closed") {
          return {
            ...period,
            loanDisbursement:
              newDebt > 0
                ? roundForCurrency(newDebt, project.currency)
                : undefined,
          };
        }
        return {
          ...period,
          plannedOutflow: roundForCurrency(equityUpfront, project.currency),
          loanDisbursement:
            newDebt > 0
              ? roundForCurrency(newDebt, project.currency)
              : undefined,
        };
      }

      const m = period.periodIndex;
      const constructionDraw =
        totalConstruction > 0 ? totalConstruction * (weights[m - 1] ?? 0) : 0;
      const escrowUsed = Math.min(escrowRemaining, constructionDraw);
      escrowRemaining = Math.max(0, escrowRemaining - escrowUsed);

      if (period.status === "closed") {
        return {
          ...period,
          escrowCapexUsed:
            escrowUsed > 0
              ? roundForCurrency(escrowUsed, project.currency)
              : undefined,
        };
      }

      const prevFactor = Math.pow(1 + prevGrowth / 100, m - 1);
      const nextFactor = Math.pow(1 + updates.monthlyGrowthPercent / 100, m - 1);
      const scale = prevFactor > 0 ? nextFactor / prevFactor : 1;
      const nextInflow = period.plannedInflow * scale;
      const commercialCost = nextInflow * (commPct / 100);
      const equityConstructionDraw = Math.max(0, constructionDraw - escrowUsed);
      const periodDebt = debtSchedule?.rows[m - 1]?.payment ?? 0;
      const deliveryPayoff =
        m === months ? (debtSchedule?.remainingBalanceAtHorizon ?? 0) : 0;
      const outflow =
        equityConstructionDraw + commercialCost + periodDebt + deliveryPayoff;

      return {
        ...period,
        plannedInflow: roundForCurrency(nextInflow, project.currency),
        plannedOutflow: roundForCurrency(outflow, project.currency),
        escrowCapexUsed:
          escrowUsed > 0
            ? roundForCurrency(escrowUsed, project.currency)
            : undefined,
      };
    });

    return {
      periods,
      variableMarginRatio: project.variableMarginRatio,
      monthlyDebtService: roundForCurrency(monthlyDebtService, project.currency),
    };
  }

  // Generic reprojection for other templates when monthlyGrowthPercent is edited
  const prevGrowth = Number(project.templateParams.monthlyGrowthPercent ?? 0);
  const periods = project.periods.map((period) => {
    if (period.periodIndex === 0 || period.status === "closed") {
      return period;
    }
    const m = period.periodIndex;
    const prevFactor = Math.pow(1 + prevGrowth / 100, m - 1);
    const nextFactor = Math.pow(1 + updates.monthlyGrowthPercent / 100, m - 1);
    const scale = prevFactor > 0 ? nextFactor / prevFactor : 1;
    const nextInflow = period.plannedInflow * scale;

    return {
      ...period,
      plannedInflow: roundForCurrency(nextInflow, project.currency),
    };
  });

  return {
    periods,
    variableMarginRatio: project.variableMarginRatio,
    monthlyDebtService: roundForCurrency(monthlyDebtService, project.currency),
  };
}

/**
 * Reconstructs a complete, type-safe AnyTemplateParams object for any existing project
 * (including legacy/DB-loaded projects or projects edited across other tabs) so the
 * Edit Project drawer can expose 100% of the initial model variables without losing state.
 */
export function hydrateTemplateParamsForEdit(
  project: InvestmentProject
): AnyTemplateParams {
  const defaults = getDefaultTemplateParams(
    project.templateType,
    project.currency
  );
  const raw = project.templateParams ?? {};
  const merged: Record<string, unknown> = { ...defaults };

  for (const [k, v] of Object.entries(raw)) {
    if (v !== undefined && v !== null) {
      merged[k] = v;
    }
  }

  const operatingMonths = Math.max(3, project.periods.length - 1);

  if (project.templateType === "real_estate_dev") {
    const p = merged as unknown as RealEstateDevParams;
    const isBarter = p.landPaymentMode === "barter_m2";
    const upfrontLand = isBarter
      ? Math.max(0, Number(p.landBarterUpfrontCost ?? 0))
      : Math.max(0, Number(p.landCost ?? 0));
    const totalCost =
      upfrontLand +
      Math.max(0, Number(p.constructionCostPerM2 ?? 0)) *
        Math.max(0, Number(p.sellableAreaM2 ?? 0));
    const storedDebt = project.debtAmount ?? 0;
    const derivedFinPct =
      totalCost > 0 && storedDebt >= 0
        ? Math.round(Math.min(100, (storedDebt / totalCost) * 100) * 100) / 100
        : Number(p.financedPercent ?? 0);
    const syncedFinPct =
      project.debtAmount !== undefined &&
      Math.abs(totalCost * (Number(p.financedPercent ?? 0) / 100) - storedDebt) >
        Math.max(5, totalCost * 0.002)
        ? derivedFinPct
        : Number(p.financedPercent ?? 0);

    return {
      ...p,
      durationMonths:
        Number(raw.durationMonths ?? operatingMonths) || operatingMonths,
      financedPercent: syncedFinPct,
      annualLoanRate:
        project.loanRateAnnual ?? Number(p.annualLoanRate ?? 9.5),
      loanTermMonths:
        project.loanTermMonths ?? Number(p.loanTermMonths ?? 24),
      loanGraceMonths:
        project.loanGraceMonths ?? Number(p.loanGraceMonths ?? 0),
    };
  }

  if (project.templateType === "rental_property") {
    const p = merged as unknown as RentalPropertyParams;
    const totalCost =
      Math.max(0, Number(p.acquisitionPrice ?? 0)) +
      Math.max(0, Number(p.closingAndRenovation ?? 0));
    const storedDebt = project.debtAmount ?? 0;
    const derivedFinPct =
      totalCost > 0 && storedDebt >= 0
        ? Math.round(Math.min(100, (storedDebt / totalCost) * 100) * 100) / 100
        : Number(p.financedPercent ?? 0);
    const syncedFinPct =
      project.debtAmount !== undefined &&
      Math.abs(totalCost * (Number(p.financedPercent ?? 0) / 100) - storedDebt) >
        Math.max(5, totalCost * 0.002)
        ? derivedFinPct
        : Number(p.financedPercent ?? 0);

    return {
      ...p,
      monthlyOpex:
        project.fixedMonthlyCosts ?? Number(p.monthlyOpex ?? 0),
      adjustFixedCostsForInflation:
        project.adjustFixedCostsForInflation !== undefined
          ? project.adjustFixedCostsForInflation
            ? 1
            : 0
          : Number(p.adjustFixedCostsForInflation ?? 1),
      horizonMonths:
        Number(raw.horizonMonths ?? operatingMonths) || operatingMonths,
      financedPercent: syncedFinPct,
      annualLoanRate:
        project.loanRateAnnual ?? Number(p.annualLoanRate ?? 7.5),
      loanTermMonths:
        project.loanTermMonths ?? Number(p.loanTermMonths ?? 180),
      loanGraceMonths:
        project.loanGraceMonths ?? Number(p.loanGraceMonths ?? 0),
    };
  }

  if (project.templateType === "short_term_rental") {
    const p = merged as unknown as ShortTermRentalParams;
    const totalCost =
      Math.max(0, Number(p.acquisitionPrice ?? 0)) +
      Math.max(0, Number(p.closingAndFurnishing ?? 0));
    const storedDebt = project.debtAmount ?? 0;
    const derivedFinPct =
      totalCost > 0 && storedDebt >= 0
        ? Math.round(Math.min(100, (storedDebt / totalCost) * 100) * 100) / 100
        : Number(p.financedPercent ?? 0);
    const syncedFinPct =
      project.debtAmount !== undefined &&
      Math.abs(totalCost * (Number(p.financedPercent ?? 0) / 100) - storedDebt) >
        Math.max(5, totalCost * 0.002)
        ? derivedFinPct
        : Number(p.financedPercent ?? 0);

    return {
      ...p,
      monthlyFixedOpex:
        project.fixedMonthlyCosts ?? Number(p.monthlyFixedOpex ?? 0),
      adjustFixedCostsForInflation:
        project.adjustFixedCostsForInflation !== undefined
          ? project.adjustFixedCostsForInflation
            ? 1
            : 0
          : Number(p.adjustFixedCostsForInflation ?? 1),
      horizonMonths:
        Number(raw.horizonMonths ?? operatingMonths) || operatingMonths,
      financedPercent: syncedFinPct,
      annualLoanRate:
        project.loanRateAnnual ?? Number(p.annualLoanRate ?? 8.0),
      loanTermMonths:
        project.loanTermMonths ?? Number(p.loanTermMonths ?? 180),
      loanGraceMonths:
        project.loanGraceMonths ?? Number(p.loanGraceMonths ?? 0),
    };
  }

  if (project.templateType === "fix_and_flip") {
    const p = merged as unknown as FixAndFlipParams;
    const upfront =
      Math.max(0, Number(p.purchasePrice ?? 0)) *
      (1 + Math.max(0, Number(p.closingCostsPercent ?? 0)) / 100);
    const totalReno =
      Math.max(0, Number(p.renovationBudget ?? 0)) *
      (1 + Math.max(0, Number(p.contingencyPercent ?? 0)) / 100);
    const totalCost = upfront + totalReno;
    const storedDebt = project.debtAmount ?? 0;
    const derivedFinPct =
      totalCost > 0 && storedDebt >= 0
        ? Math.round(Math.min(100, (storedDebt / totalCost) * 100) * 100) / 100
        : Number(p.bridgeLoanPercent ?? 0);
    const syncedFinPct =
      project.debtAmount !== undefined &&
      Math.abs(
        totalCost * (Number(p.bridgeLoanPercent ?? 0) / 100) - storedDebt
      ) > Math.max(5, totalCost * 0.002)
        ? derivedFinPct
        : Number(p.bridgeLoanPercent ?? 0);

    return {
      ...p,
      holdingMonths:
        Number(raw.holdingMonths ?? operatingMonths) || operatingMonths,
      bridgeLoanPercent: syncedFinPct,
      bridgeLoanAnnualRate:
        project.loanRateAnnual ?? Number(p.bridgeLoanAnnualRate ?? 12),
    };
  }

  if (project.templateType === "operating_business") {
    const p = merged as unknown as OperatingBusinessParams;
    const liveMix =
      project.productMix && project.productMix.length > 0
        ? project.productMix
        : Array.isArray(p.productMix) && p.productMix.length > 0
          ? p.productMix
          : getDefaultProductMix();
    const totalInitial =
      Math.max(0, Number(p.initialCapex ?? 0)) +
      Math.max(0, Number(p.workingCapital ?? 0));
    const storedDebt = project.debtAmount ?? 0;
    const derivedFinPct =
      totalInitial > 0 && storedDebt >= 0
        ? Math.round(Math.min(100, (storedDebt / totalInitial) * 100) * 100) /
          100
        : Number(p.financedCapexPercent ?? 0);
    const syncedFinPct =
      project.debtAmount !== undefined &&
      Math.abs(
        totalInitial * (Number(p.financedCapexPercent ?? 0) / 100) - storedDebt
      ) > Math.max(5, totalInitial * 0.002)
        ? derivedFinPct
        : Number(p.financedCapexPercent ?? 0);

    return {
      ...p,
      productMix: liveMix.map((item) => ({ ...item })),
      fixedMonthlyOpex:
        project.fixedMonthlyCosts ?? Number(p.fixedMonthlyOpex ?? 0),
      adjustFixedCostsForInflation:
        project.adjustFixedCostsForInflation !== undefined
          ? project.adjustFixedCostsForInflation
            ? 1
            : 0
          : Number(p.adjustFixedCostsForInflation ?? 1),
      commercialVariableCostPercent:
        project.commercialVariableCostPercent ??
        Number(p.commercialVariableCostPercent ?? 0),
      horizonMonths:
        Number(raw.horizonMonths ?? operatingMonths) || operatingMonths,
      financedCapexPercent: syncedFinPct,
      annualLoanRate:
        project.loanRateAnnual ?? Number(p.annualLoanRate ?? 9.5),
      loanTermMonths:
        project.loanTermMonths ?? Number(p.loanTermMonths ?? 60),
      loanGraceMonths:
        project.loanGraceMonths ?? Number(p.loanGraceMonths ?? 0),
    };
  }

  // financial_investment
  const p = merged as unknown as FinancialInvestmentParams;
  return {
    ...p,
    expectedInflationPercent:
      project.inflationRateAnnual ?? Number(p.expectedInflationPercent ?? 2.8),
    horizonMonths:
      Number(raw.horizonMonths ?? operatingMonths) || operatingMonths,
  };
}

function normalizeMixForRebuild(items: ProductMixItem[]): ProductMixItem[] {
  const clean =
    items.length > 0
      ? items.map((item) => ({
          ...item,
          salesSharePercent: Math.max(0, item.salesSharePercent),
          grossMarginPercent: Math.min(
            100,
            Math.max(0, item.grossMarginPercent)
          ),
        }))
      : getDefaultProductMix();
  const sum = clean.reduce((s, it) => s + it.salesSharePercent, 0);
  if (sum <= 0.001) {
    const equal = Math.round((100 / clean.length) * 10) / 10;
    return clean.map((it, idx) => ({
      ...it,
      salesSharePercent:
        idx === clean.length - 1
          ? Math.round((100 - equal * (clean.length - 1)) * 10) / 10
          : equal,
    }));
  }
  if (Math.abs(sum - 100) <= 0.05) return clean;
  let running = 0;
  return clean.map((it, idx) => {
    if (idx === clean.length - 1) {
      return {
        ...it,
        salesSharePercent: Math.max(0, Math.round((100 - running) * 10) / 10),
      };
    }
    const scaled = Math.round(((it.salesSharePercent / sum) * 100) * 10) / 10;
    running += scaled;
    return { ...it, salesSharePercent: scaled };
  });
}

/**
 * Rebuilds a full InvestmentProject from edited initial variables across all 6 templates
 * using generateCashflowPeriods as the single source of truth, optionally preserving
 * closed periods and recorded actuals while keeping capTable and metadata intact.
 */
export function rebuildProjectFromEditedParams(
  project: InvestmentProject,
  next: {
    name: string;
    description: string;
    country: CountryCode;
    currency: CurrencyCode;
    startDate: string;
    discountRateAnnual: number;
    inflationRateAnnual: number;
    benchmarkRateAnnual: number;
    taxRateReference: number;
    applyIncomeTax: boolean;
    params: AnyTemplateParams;
    reprojectPeriods: boolean;
    preserveClosedAndActuals: boolean;
    timestamp?: string;
  }
): InvestmentProject {
  const countryCfg = COUNTRIES[next.country];
  let finalParams: AnyTemplateParams = next.params;

  if (project.templateType === "operating_business") {
    const op = next.params as OperatingBusinessParams;
    const normalizedMix = normalizeMixForRebuild(op.productMix);
    const mixSummary = calculateProductMixSummary(normalizedMix);
    finalParams = {
      ...op,
      productMix: normalizedMix,
      variableCostPercent: mixSummary.weightedVariableCostPercent,
    };
  } else if (project.templateType === "financial_investment") {
    const fin = next.params as FinancialInvestmentParams;
    finalParams = {
      ...fin,
      expectedInflationPercent: next.inflationRateAnnual,
    };
  }

  const generated = generateCashflowPeriods(
    project.templateType,
    finalParams,
    next.currency,
    next.startDate,
    project.id,
    next.inflationRateAnnual
  );

  let nextPeriods: CashflowPeriod[];
  if (next.reprojectPeriods) {
    const oldByIndex = new Map<number, CashflowPeriod>();
    for (const p of project.periods) {
      oldByIndex.set(p.periodIndex, p);
    }

    nextPeriods = generated.periods.map((genP) => {
      const oldP = oldByIndex.get(genP.periodIndex);
      if (!oldP) return genP;

      if (!next.preserveClosedAndActuals) {
        return {
          ...genP,
          id: oldP.id,
        };
      }

      const isClosed = oldP.status === "closed";
      return {
        ...genP,
        id: oldP.id,
        status: oldP.status,
        actualInflow: oldP.actualInflow,
        actualOutflow: oldP.actualOutflow,
        notes: isClosed && oldP.notes ? oldP.notes : genP.notes,
      };
    });
  } else {
    nextPeriods =
      next.startDate !== project.startDate
        ? project.periods.map((p) => ({
            ...p,
            label: formatPeriodLabel(next.startDate, p.periodIndex),
          }))
        : project.periods;
  }

  const storedParams: Record<string, number | string> = {};
  for (const [k, v] of Object.entries(finalParams)) {
    if (typeof v === "number" || typeof v === "string") {
      storedParams[k] = v;
    }
  }
  if (generated.monthlyDebtService !== undefined) {
    storedParams.monthlyDebtService = generated.monthlyDebtService;
  }

  return {
    ...project,
    name: next.name.trim() || project.name,
    description: next.description.trim(),
    country: next.country,
    currency: next.currency,
    startDate: next.startDate,
    discountRateAnnual: next.discountRateAnnual,
    inflationRateAnnual: next.inflationRateAnnual,
    benchmarkRateAnnual: next.benchmarkRateAnnual,
    taxRateReference: next.taxRateReference,
    vatRateReference:
      next.country !== project.country
        ? countryCfg.vatRate
        : project.vatRateReference,
    applyIncomeTax: next.applyIncomeTax,
    equityInvested: generated.equityInvested,
    propertyValue: generated.propertyValue,
    debtAmount: generated.debtAmount,
    loanRateAnnual: generated.loanRateAnnual,
    loanTermMonths: generated.loanTermMonths,
    loanGraceMonths: generated.loanGraceMonths,
    fixedMonthlyCosts: generated.fixedMonthlyCosts,
    adjustFixedCostsForInflation: generated.adjustFixedCostsForInflation,
    variableMarginRatio: generated.variableMarginRatio,
    commercialVariableCostPercent: generated.commercialVariableCostPercent,
    productMix: generated.productMix ?? project.productMix,
    templateParams: storedParams,
    periods: nextPeriods,
    updatedAt: next.timestamp ?? new Date().toISOString(),
  };
}
