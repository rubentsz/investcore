export type CountryCode =
  | "PY"
  | "US"
  | "ES"
  | "BR"
  | "AR"
  | "MX"
  | "CO"
  | "CL"
  | "UY";

export type CurrencyCode =
  | "PYG"
  | "USD"
  | "EUR"
  | "BRL"
  | "ARS"
  | "MXN"
  | "COP"
  | "CLP"
  | "UYU";

export type DisplayCurrencyMode = "ORIGINAL" | "USD" | "EUR" | "PYG";

export type ProjectTemplateType =
  | "real_estate_dev"
  | "rental_property"
  | "short_term_rental"
  | "fix_and_flip"
  | "operating_business"
  | "financial_investment";

export type BusinessSectorPreset =
  | "generico"
  | "comercio"
  | "gastronomia"
  | "servicios"
  | "distribuidora";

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
  loanDisbursement?: number; // Desembolso del préstamo que ingresa a caja en este período (ej. Mes 0)
  escrowCapexUsed?: number; // CAPEX/obra cubierto con efectivo disponible del préstamo en este período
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
  benchmarkRateAnnual?: number; // Passive alternative investment benchmark % (e.g. 6.5%)
  taxRateReference: number; // Percentage
  vatRateReference: number; // Percentage
  applyIncomeTax?: boolean; // Simulate after-tax cashflows with loss carryforward
  equityInvested?: number; // Capital propio invertido (for Cash-on-Cash)
  propertyValue?: number; // Valor total de inversión inmobiliaria (for Cap Rate & LTV)
  debtAmount?: number; // Deuda financiera (for LTV & Amortization)
  loanRateAnnual?: number; // Tasa anual del préstamo (%) for French amortization
  loanTermMonths?: number; // Plazo del préstamo en meses (default 180)
  loanGraceMonths?: number; // Meses de gracia de capital (solo intereses)
  fixedMonthlyCosts?: number; // Gastos fijos mensuales operativos (sin deuda ni costos variables)
  adjustFixedCostsForInflation?: boolean; // Escalar gastos fijos anualmente por inflación desde Año 2
  variableMarginRatio?: number; // Margen de contribución neto 0..1 (for Break-even)
  commercialVariableCostPercent?: number; // Gastos variables comerciales sobre ventas % (POS, comisiones, delivery)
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
  moic: number | null;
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
  iterations: number;
  inflowVolatilityPct: number;
  outflowVolatilityPct: number;
  maxDelayMonths: number;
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
  probPositiveNPV: number;
  probBeatsWacc: number;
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
  monthKey: string;
  label: string;
  byProject: Record<string, number>;
  totalNet: number;
  cumulativeWithoutCash: number;
  treasuryBalance: number;
  isCashCall: boolean;
  isShortfall: boolean;
}

export interface TreasurySummary {
  initialCash: number;
  peakFundingRequired: number;
  peakFundingMonth: string | null;
  lowestTreasuryBalance: number;
  lowestBalanceMonth: string | null;
  maxCashShortfall: number;
  totalCashCalls: number;
  totalSurplusDistributions: number;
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
  /** Outflow covered directly by the bank loan at M0 (land/asset purchase) or from loan escrow in M1..N (construction/reno). */
  loanFundedOutflow: number;
  /** 100% real planned project outflow (= plannedOutflow + loanFundedOutflow). */
  totalPlannedOutflow: number;
  /** 100% real actual project outflow (= actualOutflow + loanFundedOutflow when executed, else null). */
  totalActualOutflow: number | null;
  effectiveForecastNet: number;
  estimatedTax: number;
  plannedCumulative: number;
  actualCumulative: number | null;
  forecastCumulative: number;
  loanDisbursement: number;
  escrowCapexUsed: number;
  remainingLoanEscrow: number;
  availableCashBalance: number;
  varianceAmount: number | null;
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
  capexExecutionPct: number;
  capexVariance: number;
  capexVariancePct: number;

  // To-date execution
  executedPeriodsCount: number;
  closedPeriodsCount: number;
  totalPeriodsCount: number;
  toDatePlannedNet: number;
  toDateActualNet: number;
  toDateVariance: number;
  toDateVariancePct: number | null;

  // Total flows
  baselineTotalInflow: number;
  baselineTotalOutflow: number;
  baselineTotalProjectOutflow: number;
  baselineTotalNet: number;
  forecastTotalInflow: number;
  forecastTotalOutflow: number;
  forecastTotalProjectOutflow: number;
  forecastTotalNet: number;

  // Discounted metrics (VAN / NPV)
  monthlyDiscountRate: number;
  baselineNPV: number;
  forecastNPV: number;
  npvVariance: number;

  // IRR (TIR) & MIRR (TIRM)
  baselineIRRMonthly: number | null;
  baselineIRRAnnual: number | null;
  forecastIRRMonthly: number | null;
  forecastIRRAnnual: number | null;
  irrVariancePts: number | null;
  baselineMIRRAnnual: number | null;
  forecastMIRRAnnual: number | null;
  hasMultipleSignChanges: boolean;

  // Unlevered Economic Return & Banking DSCR
  unleveredIRRAnnual: number | null;
  unleveredNPV: number | null;
  dscrMin: number | null;
  dscrAvg: number | null;

  // Payback (in months)
  baselineSimplePayback: number | null;
  forecastSimplePayback: number | null;
  baselineDiscountedPayback: number | null;
  forecastDiscountedPayback: number | null;

  // ROI
  baselineTotalROI: number | null;
  forecastTotalROI: number | null;
  baselineAnnualizedROI: number | null;
  forecastAnnualizedROI: number | null;

  // Real estate & operating metrics
  noiAnnual: number | null;
  capRate: number | null;
  cashOnCash: number | null;
  ltv: number | null;
  breakEvenMonthlyRevenue: number | null;

  // Financial investment nominal vs real
  nominalAnnualReturn: number | null;
  realAnnualReturn: number | null;

  // Period-by-period evaluated series
  periods: PeriodEvaluation[];
}

export interface FourLevelBreakEvenPoint {
  sales: number;
  ingresos: number;
  costosOperativos: number;
  salidasTotales: number;
}

export interface FourLevelBreakEven {
  currentMonthlySales: number;
  contributionMarginRatio: number;
  fixedMonthlyOpex: number;
  monthlyDepreciation: number;
  monthlyInterest: number;
  monthlyPrincipal: number;
  monthlyDebtService: number;
  peOperativo: number | null; // EBITDA = 0
  peContable: number | null; // EBIT / Utilidad = 0
  peCajaDeuda: number | null; // FCFE = 0 (OPEX + cuota bancaria + impuestos)
  peInversion: number | null; // VAN = 0 via bisection
  safetyOperativoPct: number | null;
  safetyContablePct: number | null;
  safetyCajaPct: number | null;
  safetyInversionPct: number | null;
  scaleMax: number;
  curve: FourLevelBreakEvenPoint[];
}

export interface ImpactLever {
  id: string;
  label: string;
  changeDescription: string;
  npvDelta: number;
  newNPV: number;
  newIRRAnnual: number | null;
  irrDeltaPts: number | null;
}

export interface BenchmarkSeriesPoint {
  periodIndex: number;
  label: string;
  projectCumulativeWealth: number;
  benchmarkCumulativeWealth: number;
  advantage: number;
}

export interface BenchmarkComparison {
  benchmarkRateAnnual: number;
  projectFinalWealth: number;
  benchmarkFinalWealth: number;
  netAdvantage: number;
  outperformsBenchmark: boolean;
  series: BenchmarkSeriesPoint[];
}

export type SankeyCutKey = "m0" | "y1" | "regime" | "total";

export interface SankeyItem {
  id: string;
  label: string;
  amount: number;
  sharePct: number;
  tone: "inflow" | "cost" | "finance" | "tax" | "positive" | "negative";
  description: string;
}

export interface SankeyFlowData {
  cut: SankeyCutKey;
  cutLabel: string;
  totalInflow: number;
  totalOutflow: number;
  netFlow: number;
  sources: SankeyItem[];
  uses: SankeyItem[];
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
  isGrace: boolean;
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
  graceMonths: number;
  monthlyPayment: number;
  monthlyGraceInterest: number;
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

export interface FinancialStatementPeriodRow {
  key: string;
  label: string;
  shortLabel: string;
  periodStart: number;
  periodEnd: number;
  revenue: number;
  variableCosts: number;
  grossMargin: number;
  grossMarginPct: number | null;
  commercialVariableCosts: number;
  contributionMargin: number;
  contributionMarginPct: number | null;
  fixedOpex: number;
  ebitda: number;
  ebitdaMarginPct: number | null;
  depreciation: number;
  ebit: number;
  debtInterest: number;
  incomeTax: number;
  netIncome: number;
  capex: number;
  loanDisbursement: number;
  debtPrincipal: number;
  freeCashFlowProject: number; // Unlevered FCF (sin deuda)
  freeCashFlowEquity: number; // Levered FCFE (neto inversor)
  cumulativeCashFlow: number;
  remainingLoanEscrow: number; // Saldo remanente del préstamo aún sin gastar en obra/CAPEX
  availableCashBalance: number; // Saldo de efectivo disponible en caja del proyecto
  dscr: number | null;
  hasActuals: boolean;
}

export interface DetailedFinancialProjection {
  monthlyRows: FinancialStatementPeriodRow[];
  annualRows: FinancialStatementPeriodRow[];
  totals: FinancialStatementPeriodRow;
  hasDebt: boolean;
  hasLoanEscrow: boolean;
  hasVariableCosts: boolean;
  hasCommercialVariableCosts: boolean;
}
