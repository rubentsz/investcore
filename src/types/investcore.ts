export type CountryCode = "PY" | "US" | "ES" | "BR" | "AR";

export type CurrencyCode = "PYG" | "USD" | "EUR" | "BRL" | "ARS";

export type DisplayCurrencyMode = "ORIGINAL" | "USD" | "EUR" | "PYG";

export type ProjectTemplateType =
  | "real_estate_dev"
  | "rental_property"
  | "operating_business"
  | "financial_investment";

export type PeriodStatus = "open" | "closed";

export type FinancialPayoutMode = "compound_maturity" | "monthly_interest";

export interface ProductMixItem {
  id: string;
  name: string;
  salesSharePercent: number; // % of total sales (target sum = 100)
  grossMarginPercent: number; // Gross margin % (0..99)
}

export interface ProductMixSummary {
  totalSharePercent: number;
  isValidSum: boolean;
  weightedGrossMarginPercent: number;
  weightedVariableCostPercent: number;
  weightedMarginRatio: number; // 0..1
}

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
  applyIncomeTax?: boolean; // Simulate after-tax cashflows with loss carryforward
  equityInvested?: number; // Capital propio invertido (for Cash-on-Cash)
  propertyValue?: number; // Valor total de inversión inmobiliaria (for Cap Rate & LTV)
  debtAmount?: number; // Deuda financiera (for LTV & Amortization)
  loanRateAnnual?: number; // Tasa anual del préstamo (%) for French amortization
  loanTermMonths?: number; // Plazo del préstamo en meses (default 180)
  fixedMonthlyCosts?: number; // Gastos fijos mensuales (for Break-even)
  variableMarginRatio?: number; // Margen de contribución 0..1 (for Break-even)
  productMix?: ProductMixItem[]; // Operating business product mix
  capTable?: CapTableConfig; // Partner ownership & distribution waterfall
  templateParams: Record<string, number | string>;
  periods: CashflowPeriod[];
  createdAt: string;
  updatedAt: string;
}

export type PartnerRole = "LP" | "GP";

export type DistributionMode = "pro_rata" | "waterfall";

export interface PartnerShare {
  id: string;
  name: string;
  role: PartnerRole;
  capitalSharePercent: number;
}

export interface CapTableConfig {
  mode: DistributionMode;
  preferredReturnAnnual: number; // Annual preferred hurdle % (e.g. 8)
  gpPromotePercent: number; // GP carry / promote % on excess profit (e.g. 20)
  partners: PartnerShare[];
}

export interface PartnerEvaluation {
  partnerId: string;
  name: string;
  role: PartnerRole;
  capitalSharePercent: number;
  capitalContributed: number;
  totalDistributed: number;
  netProfit: number;
  moic: number | null; // Multiple on Invested Capital (Distributed / Contributed)
  irrAnnual: number | null;
  profitSharePercent: number;
}

export interface CapTableEvaluation {
  mode: DistributionMode;
  totalCapitalSharePercent: number;
  isValidSum: boolean;
  totalContributed: number;
  totalDistributed: number;
  totalNetProfit: number;
  partners: PartnerEvaluation[];
}

export interface MonteCarloConfig {
  iterations: number; // e.g. 1000
  inflowVolatilityPct: number; // e.g. 15 (±15% 1-sigma)
  outflowVolatilityPct: number; // e.g. 10 (±10% 1-sigma)
  maxDelayMonths: number; // 0..6 months probabilistic shift on open inflows
  seed?: number;
}

export interface MonteCarloHistogramBin {
  binStart: number;
  binEnd: number;
  midpoint: number;
  count: number;
  isPositive: boolean;
}

export interface MonteCarloResult {
  iterations: number;
  probPositiveNPV: number; // 0..100
  probBeatsWacc: number; // 0..100
  meanNPV: number;
  npvP10: number;
  npvP50: number;
  npvP90: number;
  irrP10: number | null;
  irrP50: number | null;
  irrP90: number | null;
  histogram: MonteCarloHistogramBin[];
}

export interface TreasuryMonthRow {
  monthKey: string; // YYYY-MM
  label: string; // e.g. "Ene 2026"
  byProject: Record<string, number>;
  totalNet: number;
  cumulativeWithoutCash: number;
  treasuryBalance: number;
  isCashCall: boolean;
  isShortfall: boolean;
}

export interface TreasurySummary {
  initialCash: number;
  peakFundingRequired: number; // Positive magnitude of worst negative cumulative cashflow
  peakFundingMonth: string | null;
  lowestTreasuryBalance: number;
  lowestBalanceMonth: string | null;
  maxCashShortfall: number; // Positive magnitude if treasuryBalance ever drops < 0
  totalCashCalls: number; // Sum of negative monthly portfolio flows
  totalSurplusDistributions: number; // Sum of positive monthly portfolio flows
  endingTreasuryBalance: number;
  months: TreasuryMonthRow[];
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
  estimatedTax: number; // Tax applied in this period when applyIncomeTax is active
  plannedCumulative: number;
  actualCumulative: number | null;
  forecastCumulative: number;
  varianceAmount: number | null; // actualNet - plannedNet (positive = favorable)
  variancePct: number | null;
  notes: string;
}

export interface ProjectEvaluation {
  // Tax mode metadata
  isAfterTax: boolean;
  baselineTotalTax: number;
  forecastTotalTax: number;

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
  irrVariancePts: number | null; // forecast - baseline in decimal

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

export interface ScenarioEvaluation {
  key: "pessimistic" | "base" | "optimistic";
  label: string;
  description: string;
  inflowDeltaPct: number;
  outflowDeltaPct: number;
  npv: number;
  irrAnnual: number | null;
  simplePayback: number | null;
  discountedPayback: number | null;
  totalROI: number | null;
  totalNet: number;
}

export interface SensitivityCell {
  inflowDeltaPct: number;
  outflowDeltaPct: number;
  npv: number;
  irrAnnual: number | null;
}

export interface DebtAmortizationRow {
  month: number;
  openingBalance: number;
  payment: number;
  interest: number;
  principal: number;
  closingBalance: number;
}

export interface DebtAmortizationSummary {
  principalAmount: number;
  annualRatePercent: number;
  termMonths: number;
  monthlyPayment: number;
  totalPayments: number;
  totalInterest: number;
  remainingBalanceAtHorizon: number;
  rows: DebtAmortizationRow[];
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
