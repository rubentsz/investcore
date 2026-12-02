export type CountryCode = "PY" | "US" | "ES" | "BR" | "AR";

export type CurrencyCode = "PYG" | "USD" | "EUR" | "BRL" | "ARS";

export type DisplayCurrencyMode = "ORIGINAL" | "USD" | "EUR" | "PYG";

export type ProjectTemplateType =
  | "real_estate_dev"
  | "rental_property"
  | "operating_business"
  | "financial_investment";

export type PeriodStatus = "open" | "closed";

export interface CashflowPeriod {
  id: string;
  periodIndex: number; // 0 = Mes 0 (Inicial), 1..N = Meses operativos
  label: string;
  plannedInflow: number;
  plannedOutflow: number; // Stored as positive number; net = inflow - outflow
  actualInflow: number | null;
  actualOutflow: number | null;
  isCapex: boolean;
  status: PeriodStatus;
  notes: string;
}

export interface InvestmentProject {
  id: string;
  name: string;
  description: string;
  templateType: ProjectTemplateType;
  country: CountryCode;
  currency: CurrencyCode;
  startDate: string; // YYYY-MM
  discountRateAnnual: number; // Percentage, e.g. 12 = 12%
  inflationRateAnnual?: number; // Percentage, e.g. 4 = 4%
  taxRateReference: number; // Percentage
  vatRateReference: number; // Percentage
  equityInvested?: number; // Capital propio invertido (for Cash-on-Cash)
  propertyValue?: number; // Valor total de inversión inmobiliaria (for Cap Rate & LTV)
  debtAmount?: number; // Deuda financiera (for LTV)
  fixedMonthlyCosts?: number; // Gastos fijos mensuales (for Break-even)
  variableMarginRatio?: number; // Margen de contribución 0..1 (for Break-even)
  templateParams: Record<string, number | string>;
  periods: CashflowPeriod[];
  createdAt: string;
  updatedAt: string;
}

export type ExchangeRates = Record<CurrencyCode, number>; // Units per 1 USD

export interface PeriodEvaluation {
  periodId: string;
  periodIndex: number;
  label: string;
  status: PeriodStatus;
  isCapex: boolean;
  hasActuals: boolean;
  plannedInflow: number;
  plannedOutflow: number;
  plannedNet: number;
  actualInflow: number | null;
  actualOutflow: number | null;
  actualNet: number | null;
  effectiveForecastNet: number;
  plannedCumulative: number;
  actualCumulative: number | null;
  forecastCumulative: number;
  varianceAmount: number | null; // actualNet - plannedNet (positive = favorable)
  variancePct: number | null;
  notes: string;
}

export interface ProjectEvaluation {
  // Capital & CAPEX
  capexPlanned: number;
  capexActual: number;
  capexExecutionPct: number; // Actual / Planned * 100
  capexVariance: number; // Planned - Actual (positive = under budget / savings)
  capexVariancePct: number;

  // To-date execution (all closed periods or periods with actuals)
  executedPeriodsCount: number;
  closedPeriodsCount: number;
  totalPeriodsCount: number;
  toDatePlannedNet: number;
  toDateActualNet: number;
  toDateVariance: number; // actual - planned (positive = favorable)
  toDateVariancePct: number | null;

  // Total flows (entire horizon)
  baselineTotalInflow: number;
  baselineTotalOutflow: number;
  baselineTotalNet: number;
  forecastTotalInflow: number;
  forecastTotalOutflow: number;
  forecastTotalNet: number;

  // Discounted metrics (VAN / NPV)
  monthlyDiscountRate: number;
  baselineNPV: number;
  forecastNPV: number;
  npvVariance: number;

  // IRR (TIR)
  baselineIRRMonthly: number | null;
  baselineIRRAnnual: number | null; // decimal e.g. 0.185 = 18.5%
  forecastIRRMonthly: number | null;
  forecastIRRAnnual: number | null;
  irrVariancePts: number | null; // forecast - baseline in decimal (e.g. -0.012 = -1.2pp)

  // Payback (in months)
  baselineSimplePayback: number | null;
  forecastSimplePayback: number | null;
  baselineDiscountedPayback: number | null;
  forecastDiscountedPayback: number | null;

  // ROI
  baselineTotalROI: number | null; // decimal
  forecastTotalROI: number | null;
  baselineAnnualizedROI: number | null;
  forecastAnnualizedROI: number | null;

  // Real estate & operating metrics
  noiAnnual: number | null;
  capRate: number | null; // decimal
  cashOnCash: number | null; // decimal
  ltv: number | null; // decimal
  breakEvenMonthlyRevenue: number | null;

  // Financial investment nominal vs real
  nominalAnnualReturn: number | null;
  realAnnualReturn: number | null;

  // Period-by-period evaluated series
  periods: PeriodEvaluation[];
}

export type GlossaryCategory =
  | "Rentabilidad"
  | "Inmobiliario"
  | "Flujos y Costos"
  | "Riesgo y Valoración";

export interface GlossaryTerm {
  id: string;
  term: string;
  acronym: string;
  category: GlossaryCategory;
  shortDefinition: string;
  detailedExplanation: string;
  formula: string;
  interpretationRule: string;
  example: string;
}
