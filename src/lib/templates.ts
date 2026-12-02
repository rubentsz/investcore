import type {
  CashflowPeriod,
  CountryCode,
  CurrencyCode,
  FinancialPayoutMode,
  InvestmentProject,
  ProductMixItem,
  ProjectTemplateType,
} from "@/types/investcore";
import { COUNTRIES, DEFAULT_EXCHANGE_RATES, convertAmount } from "./currency";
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
    shortTitle: "Desarrollo Inmobiliario",
    subtitle: "Pozo / Construcción y Venta",
    description:
      "Modela adquisición de terreno, curva de desembolsos de obra por m², preventas escalonadas y entregas finales.",
    keyMetrics: ["TIR", "VAN", "Payback", "CAPEX Ejecutado"],
    accentTag: "Obra y Venta",
  },
  {
    type: "rental_property",
    title: "Inmueble para Renta",
    shortTitle: "Inmueble para Renta",
    subtitle: "Alquiler Residencial o Comercial",
    description:
      "Evalúa compra, escritura/reforma, renta neta de vacancia, OPEX, Cap Rate, Cash-on-Cash y amortización de deuda.",
    keyMetrics: ["Cap Rate", "Cash-on-Cash", "NOI", "Amortización"],
    accentTag: "Flujo Recurrente",
  },
  {
    type: "operating_business",
    title: "Negocio Operativo",
    shortTitle: "Negocio Operativo",
    subtitle: "Comercio / Servicios / Industria",
    description:
      "Proyecta CAPEX, capital de trabajo, crecimiento de ventas, mix de productos con márgenes ponderados y punto de equilibrio.",
    keyMetrics: ["Mix Productos", "Punto Equilibrio", "TIR", "ROI"],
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

export interface RealEstateDevParams {
  landCost: number;
  constructionCostPerM2: number;
  sellableAreaM2: number;
  salePricePerM2: number;
  durationMonths: number;
  disbursementCurve: DisbursementCurve;
  presalePercent: number;
  commercialExpensePercent: number;
}

export interface RentalPropertyParams {
  acquisitionPrice: number;
  closingAndRenovation: number;
  financedPercent: number;
  annualLoanRate: number;
  loanTermMonths: number;
  monthlyRent: number;
  annualVacancyPercent: number;
  monthlyOpex: number;
  horizonMonths: number;
  annualAppreciationPercent: number;
  includeExitSale: number; // 1 = yes, 0 = no
}

export interface OperatingBusinessParams {
  initialCapex: number;
  workingCapital: number;
  initialMonthlyRevenue: number;
  monthlyGrowthPercent: number;
  variableCostPercent: number;
  fixedMonthlyOpex: number;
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
  | OperatingBusinessParams
  | FinancialInvestmentParams;

export function getDefaultProductMix(): ProductMixItem[] {
  return [
    {
      id: "prod-core",
      name: "Producto Principal (Core)",
      salesSharePercent: 55,
      grossMarginPercent: 52,
    },
    {
      id: "prod-premium",
      name: "Línea Premium / Servicios",
      salesSharePercent: 30,
      grossMarginPercent: 72,
    },
    {
      id: "prod-addons",
      name: "Accesorios / Complementarios",
      salesSharePercent: 15,
      grossMarginPercent: 45,
    },
  ];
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
  if (currency === "PYG") {
    return Math.round(value);
  }
  return Math.round(value * 100) / 100;
}

function scaleFromUsd(usdAmount: number, currency: CurrencyCode): number {
  const raw = convertAmount(usdAmount, "USD", currency, DEFAULT_EXCHANGE_RATES);
  if (currency === "PYG") {
    return Math.round(raw / 100_000) * 100_000;
  }
  if (currency === "ARS") {
    return Math.round(raw / 10_000) * 10_000;
  }
  return Math.round(raw / 100) * 100;
}

export function getDefaultTemplateParams(
  templateType: ProjectTemplateType,
  currency: CurrencyCode
): AnyTemplateParams {
  switch (templateType) {
    case "real_estate_dev":
      return {
        landCost: scaleFromUsd(180_000, currency),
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
      };

    case "rental_property":
      return {
        acquisitionPrice: scaleFromUsd(220_000, currency),
        closingAndRenovation: scaleFromUsd(18_000, currency),
        financedPercent: 0,
        annualLoanRate: 7.5,
        loanTermMonths: 180,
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
        horizonMonths: 36,
        annualAppreciationPercent: 3.5,
        includeExitSale: 1,
      };

    case "operating_business": {
      const defaultMix = getDefaultProductMix();
      const mixSummary = calculateProductMixSummary(defaultMix);
      return {
        initialCapex: scaleFromUsd(65_000, currency),
        workingCapital: scaleFromUsd(20_000, currency),
        initialMonthlyRevenue: scaleFromUsd(14_000, currency),
        monthlyGrowthPercent: 4.5,
        variableCostPercent: mixSummary.weightedVariableCostPercent,
        fixedMonthlyOpex: scaleFromUsd(6_200, currency),
        horizonMonths: 24,
        productMix: defaultMix,
      };
    }

    case "financial_investment":
      return {
        initialCapital: scaleFromUsd(50_000, currency),
        monthlyContribution: scaleFromUsd(1_500, currency),
        expectedAnnualTeaPercent:
          currency === "BRL" ? 12.0 : currency === "PYG" ? 11.5 : 8.5,
        expectedInflationPercent:
          currency === "BRL" ? 4.5 : currency === "PYG" ? 4.2 : 2.8,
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
  idPrefix: string
): {
  periods: CashflowPeriod[];
  equityInvested?: number;
  propertyValue?: number;
  debtAmount?: number;
  loanRateAnnual?: number;
  loanTermMonths?: number;
  fixedMonthlyCosts?: number;
  variableMarginRatio?: number;
  monthlyDebtService?: number;
  productMix?: ProductMixItem[];
} {
  const periods: CashflowPeriod[] = [];

  if (templateType === "real_estate_dev") {
    const p = params as RealEstateDevParams;
    const months = Math.max(3, Math.min(60, Math.round(p.durationMonths)));
    const totalConstruction = p.constructionCostPerM2 * p.sellableAreaM2;
    const grossSales = p.salePricePerM2 * p.sellableAreaM2;
    const presaleTotal = grossSales * (p.presalePercent / 100);
    const finalSalesTotal = grossSales - presaleTotal;
    const weights = buildDisbursementWeights(months, p.disbursementCurve);

    periods.push({
      id: `${idPrefix}-m0`,
      periodIndex: 0,
      label: formatPeriodLabel(startDate, 0),
      plannedInflow: 0,
      plannedOutflow: roundForCurrency(p.landCost, currency),
      actualInflow: null,
      actualOutflow: null,
      isCapex: true,
      status: "open",
      notes: "Adquisición de terreno, proyecto ejecutivo y permisos",
    });

    const presaleStart = Math.min(2, months);
    const presaleEnd = Math.max(presaleStart, months - 2);
    const presaleWindow = presaleEnd - presaleStart + 1;
    const deliveryMonths = Math.min(2, months);

    for (let m = 1; m <= months; m++) {
      const constructionDraw = totalConstruction * weights[m - 1];
      let inflow = 0;

      if (m >= presaleStart && m <= presaleEnd && presaleWindow > 0) {
        inflow += presaleTotal / presaleWindow;
      }
      if (m > months - deliveryMonths) {
        inflow += finalSalesTotal / deliveryMonths;
      }

      const commercialCost = inflow * (p.commercialExpensePercent / 100);
      const totalOutflow = constructionDraw + commercialCost;

      periods.push({
        id: `${idPrefix}-m${m}`,
        periodIndex: m,
        label: formatPeriodLabel(startDate, m),
        plannedInflow: roundForCurrency(inflow, currency),
        plannedOutflow: roundForCurrency(totalOutflow, currency),
        actualInflow: null,
        actualOutflow: null,
        isCapex: m <= months - 1,
        status: "open",
        notes:
          m > months - deliveryMonths
            ? "Entrega de unidades y cobro saldo final"
            : m >= presaleStart && m <= presaleEnd
              ? "Avance de obra y cuotas de preventa"
              : "Inicio de obra y fundaciones",
      });
    }

    const totalCost = p.landCost + totalConstruction;
    return {
      periods,
      propertyValue: roundForCurrency(totalCost, currency),
      equityInvested: roundForCurrency(totalCost * 0.65, currency),
    };
  }

  if (templateType === "rental_property") {
    const p = params as RentalPropertyParams;
    const months = Math.max(6, Math.min(120, Math.round(p.horizonMonths)));
    const loanTerm = Math.max(12, Math.round(p.loanTermMonths || 180));
    const totalPropertyCost = p.acquisitionPrice + p.closingAndRenovation;
    const debtAmount = p.acquisitionPrice * (p.financedPercent / 100);
    const equityInvested = Math.max(0, totalPropertyCost - debtAmount);

    const debtSchedule =
      debtAmount > 0
        ? calculateDebtAmortization(debtAmount, p.annualLoanRate, loanTerm, months)
        : null;
    const monthlyDebtService = debtSchedule?.monthlyPayment ?? 0;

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
      notes: "Adquisición de propiedad, escritura y puesta a punto",
    });

    for (let m = 1; m <= months; m++) {
      const yearIndex = Math.floor((m - 1) / 12);
      const rentEscalator = Math.pow(
        1 + p.annualAppreciationPercent / 100,
        yearIndex
      );
      let inflow = effectiveMonthlyRent * rentEscalator;
      const periodDebtService =
        debtSchedule && m <= debtSchedule.termMonths ? monthlyDebtService : 0;
      const outflow = p.monthlyOpex + periodDebtService;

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
      fixedMonthlyCosts: roundForCurrency(
        p.monthlyOpex + monthlyDebtService,
        currency
      ),
      variableMarginRatio: 1 - p.annualVacancyPercent / 100,
      monthlyDebtService: roundForCurrency(monthlyDebtService, currency),
    };
  }

  if (templateType === "operating_business") {
    const p = params as OperatingBusinessParams;
    const months = Math.max(6, Math.min(60, Math.round(p.horizonMonths)));
    const initialInvestment = p.initialCapex + p.workingCapital;

    const mixItems =
      p.productMix && p.productMix.length > 0
        ? p.productMix
        : getDefaultProductMix();
    const mixSummary = calculateProductMixSummary(mixItems);
    const effectiveVarCostPct = mixSummary.weightedVariableCostPercent;

    periods.push({
      id: `${idPrefix}-m0`,
      periodIndex: 0,
      label: formatPeriodLabel(startDate, 0),
      plannedInflow: 0,
      plannedOutflow: roundForCurrency(initialInvestment, currency),
      actualInflow: null,
      actualOutflow: null,
      isCapex: true,
      status: "open",
      notes: "CAPEX en equipamiento, adecuación y capital de trabajo inicial",
    });

    for (let m = 1; m <= months; m++) {
      const revenue =
        p.initialMonthlyRevenue *
        Math.pow(1 + p.monthlyGrowthPercent / 100, m - 1);
      const variableCost = revenue * (effectiveVarCostPct / 100);
      const totalOutflow = variableCost + p.fixedMonthlyOpex;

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
        notes: `Operación Mes ${m} (margen ponderado ${mixSummary.weightedGrossMarginPercent.toFixed(1)}%)`,
      });
    }

    return {
      periods,
      equityInvested: roundForCurrency(initialInvestment, currency),
      fixedMonthlyCosts: roundForCurrency(p.fixedMonthlyOpex, currency),
      variableMarginRatio: mixSummary.weightedMarginRatio,
      productMix: mixItems,
    };
  }

  // financial_investment
  const p = params as FinancialInvestmentParams;
  const months = Math.max(6, Math.min(120, Math.round(p.horizonMonths)));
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
    // Periodic contributions occur on months 1..(months - 1) so the final maturity month is a clean redemption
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
      // compound_maturity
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
  params: AnyTemplateParams;
  timestamp?: string;
}): InvestmentProject {
  const countryCfg = COUNTRIES[input.country];
  const generated = generateCashflowPeriods(
    input.templateType,
    input.params,
    input.currency,
    input.startDate,
    input.id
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
    inflationRateAnnual:
      input.inflationRateAnnual ?? countryCfg.defaultInflationRate,
    taxRateReference: countryCfg.incomeTaxRate,
    vatRateReference: countryCfg.vatRate,
    applyIncomeTax: false,
    equityInvested: generated.equityInvested,
    propertyValue: generated.propertyValue,
    debtAmount: generated.debtAmount,
    loanRateAnnual: generated.loanRateAnnual,
    loanTermMonths: generated.loanTermMonths,
    fixedMonthlyCosts: generated.fixedMonthlyCosts,
    variableMarginRatio: generated.variableMarginRatio,
    productMix: generated.productMix,
    templateParams,
    periods: generated.periods,
    createdAt: now,
    updatedAt: now,
  };
}
