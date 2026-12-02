import type {
  CapTableConfig,
  CapTableEvaluation,
  CurrencyCode,
  DebtAmortizationRow,
  DebtAmortizationSummary,
  ExchangeRates,
  InvestmentProject,
  MonteCarloConfig,
  MonteCarloHistogramBin,
  MonteCarloResult,
  PartnerEvaluation,
  PeriodEvaluation,
  ProductMixItem,
  ProductMixSummary,
  ProjectEvaluation,
  ScenarioEvaluation,
  SensitivityCell,
  TreasuryMonthRow,
  TreasurySummary,
} from "@/types/investcore";
import { convertAmount } from "./currency";

/**
 * Pure, deterministic quantitative finance engine for InvestCore.
 * All financial metrics across dashboards, charts, tables, scenarios,
 * debt schedules, and comparators MUST originate from these pure functions.
 */

const EPSILON = 1e-9;
const MAX_NEWTON_ITERATIONS = 100;
const MAX_BISECTION_ITERATIONS = 200;

/**
 * Converts an effective annual rate (percentage, e.g. 12 for 12%)
 * into an effective monthly decimal rate: r_m = (1 + r_a)^(1/12) - 1
 */
export function annualPercentToMonthlyRate(annualRatePercent: number): number {
  const annualDecimal = annualRatePercent / 100;
  if (annualDecimal <= -1) return -0.9999;
  return Math.pow(1 + annualDecimal, 1 / 12) - 1;
}

/**
 * Converts an effective monthly decimal rate into an effective annual decimal rate:
 * r_a = (1 + r_m)^12 - 1
 */
export function monthlyToAnnualRate(monthlyRate: number): number {
  if (monthlyRate <= -1) return -1;
  return Math.pow(1 + monthlyRate, 12) - 1;
}

/**
 * Computes weighted product mix summary (margin %, variable cost %, 100% validation).
 */
export function calculateProductMixSummary(
  items: readonly ProductMixItem[]
): ProductMixSummary {
  if (items.length === 0) {
    return {
      totalSharePercent: 0,
      isValidSum: false,
      weightedGrossMarginPercent: 50,
      weightedVariableCostPercent: 50,
      weightedMarginRatio: 0.5,
    };
  }

  const totalSharePercent = items.reduce(
    (sum, item) =>
      sum + (Number.isFinite(item.salesSharePercent) ? Math.max(0, item.salesSharePercent) : 0),
    0
  );

  const isValidSum = Math.abs(totalSharePercent - 100) < 0.05;

  let weightedGrossMarginPercent = 0;
  if (totalSharePercent > EPSILON) {
    for (const item of items) {
      const share = Number.isFinite(item.salesSharePercent)
        ? Math.max(0, item.salesSharePercent)
        : 0;
      const margin = Number.isFinite(item.grossMarginPercent)
        ? Math.min(99, Math.max(0, item.grossMarginPercent))
        : 0;
      weightedGrossMarginPercent += (share / totalSharePercent) * margin;
    }
  }

  const weightedVariableCostPercent = Math.max(
    0,
    100 - weightedGrossMarginPercent
  );
  const weightedMarginRatio = Math.max(0.01, weightedGrossMarginPercent / 100);

  return {
    totalSharePercent: Math.round(totalSharePercent * 100) / 100,
    isValidSum,
    weightedGrossMarginPercent:
      Math.round(weightedGrossMarginPercent * 100) / 100,
    weightedVariableCostPercent:
      Math.round(weightedVariableCostPercent * 100) / 100,
    weightedMarginRatio,
  };
}

/**
 * Applies income tax with cumulative loss carryforward:
 * Losses from initial CAPEX or early operating deficits offset subsequent gains
 * before corporate/income tax is levied on net positive cumulative earnings.
 */
export function applyLossCarryforwardTax(
  netFlows: readonly number[],
  taxRatePercent: number
): { afterTaxFlows: number[]; periodTaxes: number[]; totalTax: number } {
  const rate = Math.max(0, Math.min(100, taxRatePercent)) / 100;
  const afterTaxFlows: number[] = [];
  const periodTaxes: number[] = [];
  let cumulativeTaxBase = 0;
  let totalTax = 0;

  for (const cf of netFlows) {
    const prevBase = cumulativeTaxBase;
    cumulativeTaxBase += cf;

    let tax = 0;
    if (rate > EPSILON && cf > EPSILON && cumulativeTaxBase > EPSILON) {
      const taxableIncrement = prevBase < 0 ? cumulativeTaxBase : cf;
      tax = taxableIncrement * rate;
    }

    periodTaxes.push(tax);
    afterTaxFlows.push(cf - tax);
    totalTax += tax;
  }

  return { afterTaxFlows, periodTaxes, totalTax };
}

/**
 * Computes Net Present Value (VAN / NPV) for a periodic cashflow stream CF[0..N]
 * at a given periodic discount rate (decimal).
 */
export function calculateNPV(
  cashflows: readonly number[],
  periodDiscountRate: number
): number {
  if (cashflows.length === 0) return 0;
  if (periodDiscountRate <= -1) return Number.NaN;

  let npv = 0;
  for (let t = 0; t < cashflows.length; t++) {
    const cf = cashflows[t];
    if (t === 0) {
      npv += cf;
    } else {
      npv += cf / Math.pow(1 + periodDiscountRate, t);
    }
  }
  return npv;
}

function calculateNPVDerivative(
  cashflows: readonly number[],
  rate: number
): number {
  let derivative = 0;
  for (let t = 1; t < cashflows.length; t++) {
    derivative += (-t * cashflows[t]) / Math.pow(1 + rate, t + 1);
  }
  return derivative;
}

function hasSignChange(cashflows: readonly number[]): boolean {
  let hasPositive = false;
  let hasNegative = false;
  for (const cf of cashflows) {
    if (cf > EPSILON) hasPositive = true;
    if (cf < -EPSILON) hasNegative = true;
    if (hasPositive && hasNegative) return true;
  }
  return false;
}

/**
 * Computes periodic Internal Rate of Return (TIR / IRR) using:
 * 1. Newton-Raphson with multiple deterministic initial guesses.
 * 2. Automatic Bisection fallback scanning bracketed intervals in [-0.90, 5.0]
 *    to guarantee convergence even on non-conventional cashflows.
 */
export function calculateIRR(cashflows: readonly number[]): number | null {
  if (cashflows.length < 2 || !hasSignChange(cashflows)) {
    return null;
  }

  let maxAbs = 0;
  for (const cf of cashflows) {
    const abs = Math.abs(cf);
    if (abs > maxAbs) maxAbs = abs;
  }
  if (maxAbs < EPSILON) return null;
  const scaled = cashflows.map((cf) => cf / maxAbs);

  const seeds = [0.01, 0.02, 0.05, 0.005, 0.1, -0.02, 0.25, -0.1];
  for (const seed of seeds) {
    let rate = seed;
    for (let i = 0; i < MAX_NEWTON_ITERATIONS; i++) {
      if (!Number.isFinite(rate) || rate <= -0.99 || rate > 10) {
        break;
      }
      const f = calculateNPV(scaled, rate);
      if (Math.abs(f) < 1e-8) {
        return rate;
      }
      const df = calculateNPVDerivative(scaled, rate);
      if (Math.abs(df) < 1e-12) {
        break;
      }
      const nextRate = rate - f / df;
      if (!Number.isFinite(nextRate)) break;
      if (Math.abs(nextRate - rate) < 1e-9) {
        if (Math.abs(calculateNPV(scaled, nextRate)) < 1e-6) {
          return nextRate;
        }
        break;
      }
      rate = nextRate;
    }
  }

  const grid: number[] = [];
  for (let r = -0.9; r <= 0.5; r += 0.02) {
    grid.push(Math.round(r * 1000) / 1000);
  }
  for (let r = 0.55; r <= 5.0; r += 0.1) {
    grid.push(Math.round(r * 1000) / 1000);
  }

  const brackets: Array<[number, number]> = [];
  for (let i = 0; i < grid.length - 1; i++) {
    const a = grid[i];
    const b = grid[i + 1];
    const fa = calculateNPV(scaled, a);
    const fb = calculateNPV(scaled, b);
    if (Math.abs(fa) < 1e-8) return a;
    if (fa * fb < 0) {
      brackets.push([a, b]);
    }
  }

  if (brackets.length === 0) {
    return null;
  }

  brackets.sort(
    (left, right) =>
      Math.abs((left[0] + left[1]) / 2 - 0.01) -
      Math.abs((right[0] + right[1]) / 2 - 0.01)
  );

  let [low, high] = brackets[0];
  let fLow = calculateNPV(scaled, low);

  for (let iter = 0; iter < MAX_BISECTION_ITERATIONS; iter++) {
    const mid = (low + high) / 2;
    const fMid = calculateNPV(scaled, mid);
    if (Math.abs(fMid) < 1e-9 || Math.abs(high - low) < 1e-10) {
      return mid;
    }
    if (fLow * fMid < 0) {
      high = mid;
    } else {
      low = mid;
      fLow = fMid;
    }
  }

  return (low + high) / 2;
}

/**
 * Simple Payback Period in periods (months) with exact linear interpolation.
 */
export function calculateSimplePayback(
  cashflows: readonly number[]
): number | null {
  if (cashflows.length === 0) return null;

  let cumulative = 0;
  let wentNegative = false;

  for (let t = 0; t < cashflows.length; t++) {
    const prevCumulative = cumulative;
    const cf = cashflows[t];
    cumulative += cf;

    if (cumulative < -EPSILON) {
      wentNegative = true;
    }

    if (wentNegative && cumulative >= -EPSILON) {
      if (t === 0) return 0;
      if (cf > EPSILON && prevCumulative < 0) {
        const fraction = Math.abs(prevCumulative) / cf;
        return t - 1 + Math.min(1, Math.max(0, fraction));
      }
      return t;
    }
  }

  if (!wentNegative && cumulative > EPSILON) {
    return 0;
  }

  return null;
}

/**
 * Discounted Payback Period in periods (months) with exact linear interpolation.
 */
export function calculateDiscountedPayback(
  cashflows: readonly number[],
  periodDiscountRate: number
): number | null {
  if (cashflows.length === 0 || periodDiscountRate <= -1) return null;

  const discounted = cashflows.map((cf, t) =>
    t === 0 ? cf : cf / Math.pow(1 + periodDiscountRate, t)
  );
  return calculateSimplePayback(discounted);
}

/**
 * Total ROI = Net Profit / Capital Invested.
 */
export function calculateTotalROI(
  cashflows: readonly number[],
  explicitCapitalInvested?: number
): number | null {
  if (cashflows.length === 0) return null;
  const netProfit = cashflows.reduce((sum, cf) => sum + cf, 0);

  let investedCapital = explicitCapitalInvested ?? 0;
  if (investedCapital <= EPSILON) {
    investedCapital = cashflows
      .filter((cf) => cf < 0)
      .reduce((sum, cf) => sum + Math.abs(cf), 0);
  }

  if (investedCapital <= EPSILON) return null;
  return netProfit / investedCapital;
}

/**
 * Annualized ROI from total ROI and number of operating months.
 */
export function calculateAnnualizedROI(
  totalROI: number | null,
  months: number
): number | null {
  if (totalROI === null || months <= 0) return null;
  if (1 + totalROI <= 0) return -1;
  return Math.pow(1 + totalROI, 12 / months) - 1;
}

export function calculateNOI(
  annualGrossIncome: number,
  vacancyRatePercent: number,
  annualOpex: number
): number {
  const effectiveGross = annualGrossIncome * (1 - vacancyRatePercent / 100);
  return effectiveGross - annualOpex;
}

export function calculateCapRate(
  noiAnnual: number,
  totalPropertyValue: number
): number | null {
  if (totalPropertyValue <= EPSILON) return null;
  return noiAnnual / totalPropertyValue;
}

export function calculateCashOnCash(
  annualPreTaxCashflow: number,
  equityInvested: number
): number | null {
  if (equityInvested <= EPSILON) return null;
  return annualPreTaxCashflow / equityInvested;
}

export function calculateLTV(
  debtAmount: number,
  propertyValue: number
): number | null {
  if (propertyValue <= EPSILON) return null;
  return debtAmount / propertyValue;
}

export function calculateBreakEvenRevenue(
  fixedMonthlyCosts: number,
  contributionMarginRatio: number
): number | null {
  if (fixedMonthlyCosts <= 0 || contributionMarginRatio <= EPSILON) return null;
  return fixedMonthlyCosts / contributionMarginRatio;
}

export function calculateRealAnnualReturn(
  nominalAnnualDecimal: number,
  inflationAnnualPercent: number
): number {
  const inflationDecimal = inflationAnnualPercent / 100;
  if (1 + inflationDecimal <= EPSILON) return nominalAnnualDecimal;
  return (1 + nominalAnnualDecimal) / (1 + inflationDecimal) - 1;
}

/**
 * French Amortization Schedule (Sistema Francés: cuota constante).
 * Computes exact monthly payment, interest, principal repayment, and closing balance.
 */
export function calculateDebtAmortization(
  principalAmount: number,
  annualRatePercent: number,
  termMonths: number,
  horizonMonths?: number
): DebtAmortizationSummary | null {
  if (principalAmount <= EPSILON || termMonths <= 0) return null;

  const n = Math.max(1, Math.round(termMonths));
  const monthlyRate = Math.max(0, annualRatePercent) / 100 / 12;

  const monthlyPayment =
    monthlyRate > EPSILON
      ? (principalAmount * (monthlyRate * Math.pow(1 + monthlyRate, n))) /
        (Math.pow(1 + monthlyRate, n) - 1)
      : principalAmount / n;

  const rows: DebtAmortizationRow[] = [];
  let balance = principalAmount;
  let totalInterest = 0;
  let totalPayments = 0;

  for (let m = 1; m <= n; m++) {
    const openingBalance = balance;
    const interest = openingBalance * monthlyRate;
    let principal = monthlyPayment - interest;
    let payment = monthlyPayment;

    if (m === n || principal >= openingBalance) {
      principal = openingBalance;
      payment = principal + interest;
      balance = 0;
    } else {
      balance = Math.max(0, openingBalance - principal);
    }

    totalInterest += interest;
    totalPayments += payment;

    rows.push({
      month: m,
      openingBalance,
      payment,
      interest,
      principal,
      closingBalance: balance,
    });
  }

  const checkMonth = horizonMonths
    ? Math.min(n, Math.max(1, Math.round(horizonMonths)))
    : n;
  const remainingBalanceAtHorizon =
    checkMonth >= n ? 0 : (rows[checkMonth - 1]?.closingBalance ?? 0);

  return {
    principalAmount,
    annualRatePercent,
    termMonths: n,
    monthlyPayment,
    totalPayments,
    totalInterest,
    remainingBalanceAtHorizon,
    rows,
  };
}

/**
 * Master Dynamic Evaluation Engine:
 * Evaluates a full project comparing Original Baseline vs. Live Dynamic Forecast
 * (combining closed/recorded actual periods + remaining planned periods),
 * with optional loss-carryforward income tax simulation.
 */
export function evaluateProject(project: InvestmentProject): ProjectEvaluation {
  const sortedPeriods = [...project.periods].sort(
    (a, b) => a.periodIndex - b.periodIndex
  );

  const monthlyDiscountRate = annualPercentToMonthlyRate(
    project.discountRateAnnual
  );

  const isAfterTax = Boolean(project.applyIncomeTax);
  const taxRate = isAfterTax ? project.taxRateReference : 0;

  // First pass: extract raw pre-tax planned & effective forecast cashflows
  const rawBaselineSeries: number[] = [];
  const rawForecastSeries: number[] = [];
  const periodMeta: Array<{
    period: InvestmentProject["periods"][number];
    plannedInflow: number;
    plannedOutflow: number;
    plannedNetPreTax: number;
    isExecuted: boolean;
    actualInflow: number | null;
    actualOutflow: number | null;
    actualNetPreTax: number | null;
    effectiveInflow: number;
    effectiveOutflow: number;
    effectiveForecastNetPreTax: number;
  }> = [];

  let lastExecutedIndex = -1;
  for (let i = 0; i < sortedPeriods.length; i++) {
    const p = sortedPeriods[i];
    if (
      p.status === "closed" ||
      p.actualInflow !== null ||
      p.actualOutflow !== null
    ) {
      lastExecutedIndex = i;
    }
  }

  for (let i = 0; i < sortedPeriods.length; i++) {
    const p = sortedPeriods[i];
    const plannedInflow = Number.isFinite(p.plannedInflow) ? p.plannedInflow : 0;
    const plannedOutflow = Number.isFinite(p.plannedOutflow)
      ? p.plannedOutflow
      : 0;
    const plannedNetPreTax = plannedInflow - plannedOutflow;

    const hasExplicitActuals =
      p.actualInflow !== null || p.actualOutflow !== null;
    const isExecuted = p.status === "closed" || hasExplicitActuals;

    const actualInflow = isExecuted
      ? (p.actualInflow ?? plannedInflow)
      : null;
    const actualOutflow = isExecuted
      ? (p.actualOutflow ?? plannedOutflow)
      : null;
    const actualNetPreTax =
      actualInflow !== null && actualOutflow !== null
        ? actualInflow - actualOutflow
        : null;

    const effectiveInflow = isExecuted
      ? (actualInflow ?? plannedInflow)
      : plannedInflow;
    const effectiveOutflow = isExecuted
      ? (actualOutflow ?? plannedOutflow)
      : plannedOutflow;
    const effectiveForecastNetPreTax = effectiveInflow - effectiveOutflow;

    rawBaselineSeries.push(plannedNetPreTax);
    rawForecastSeries.push(effectiveForecastNetPreTax);

    periodMeta.push({
      period: p,
      plannedInflow,
      plannedOutflow,
      plannedNetPreTax,
      isExecuted,
      actualInflow,
      actualOutflow,
      actualNetPreTax,
      effectiveInflow,
      effectiveOutflow,
      effectiveForecastNetPreTax,
    });
  }

  // Apply loss-carryforward tax if enabled
  const baselineTaxRes = applyLossCarryforwardTax(rawBaselineSeries, taxRate);
  const forecastTaxRes = applyLossCarryforwardTax(rawForecastSeries, taxRate);

  const baselineSeries = isAfterTax
    ? baselineTaxRes.afterTaxFlows
    : rawBaselineSeries;
  const forecastSeries = isAfterTax
    ? forecastTaxRes.afterTaxFlows
    : rawForecastSeries;

  const evaluatedPeriods: PeriodEvaluation[] = [];
  let plannedCumulative = 0;
  let forecastCumulative = 0;
  let actualCumulativeRunning = 0;

  let capexPlanned = 0;
  let capexActual = 0;
  let executedPeriodsCount = 0;
  let closedPeriodsCount = 0;
  let toDatePlannedNet = 0;
  let toDateActualNet = 0;

  let baselineTotalInflow = 0;
  let baselineTotalOutflow = 0;
  let forecastTotalInflow = 0;
  let forecastTotalOutflow = 0;

  for (let i = 0; i < periodMeta.length; i++) {
    const m = periodMeta[i];
    const p = m.period;
    const plannedNet = baselineSeries[i];
    const effectiveForecastNet = forecastSeries[i];
    const periodTax = isAfterTax ? forecastTaxRes.periodTaxes[i] : 0;
    const actualNet = m.isExecuted ? effectiveForecastNet : null;

    plannedCumulative += plannedNet;
    forecastCumulative += effectiveForecastNet;

    let actualCumulative: number | null = null;
    if (i <= lastExecutedIndex) {
      actualCumulativeRunning += actualNet ?? plannedNet;
      actualCumulative = actualCumulativeRunning;
    }

    if (p.isCapex || p.periodIndex === 0) {
      capexPlanned += m.plannedOutflow;
      if (m.isExecuted) {
        capexActual += m.actualOutflow ?? m.plannedOutflow;
      }
    }

    if (p.status === "closed") {
      closedPeriodsCount += 1;
    }

    if (m.isExecuted && actualNet !== null) {
      executedPeriodsCount += 1;
      toDatePlannedNet += plannedNet;
      toDateActualNet += actualNet;
    }

    baselineTotalInflow += m.plannedInflow;
    baselineTotalOutflow +=
      m.plannedOutflow + (isAfterTax ? baselineTaxRes.periodTaxes[i] : 0);
    forecastTotalInflow += m.effectiveInflow;
    forecastTotalOutflow += m.effectiveOutflow + periodTax;

    const varianceAmount = actualNet !== null ? actualNet - plannedNet : null;
    let variancePct: number | null = null;
    if (varianceAmount !== null) {
      const denom = Math.abs(plannedNet);
      if (denom > EPSILON) {
        variancePct = (varianceAmount / denom) * 100;
      } else if (Math.abs(varianceAmount) > EPSILON) {
        variancePct = varianceAmount > 0 ? 100 : -100;
      } else {
        variancePct = 0;
      }
    }

    evaluatedPeriods.push({
      periodId: p.id,
      periodIndex: p.periodIndex,
      label: p.label,
      status: p.status,
      isCapex: p.isCapex || p.periodIndex === 0,
      hasActuals: m.isExecuted,
      plannedInflow: m.plannedInflow,
      plannedOutflow: m.plannedOutflow,
      plannedNet,
      actualInflow: m.actualInflow,
      actualOutflow: m.actualOutflow,
      actualNet,
      effectiveForecastNet,
      estimatedTax: periodTax,
      plannedCumulative,
      actualCumulative,
      forecastCumulative,
      varianceAmount,
      variancePct,
      notes: p.notes,
    });
  }

  if (capexPlanned <= EPSILON) {
    capexPlanned = sortedPeriods.reduce(
      (sum, p) => sum + Math.max(0, p.plannedOutflow - p.plannedInflow),
      0
    );
  }

  const capexExecutionPct =
    capexPlanned > EPSILON ? (capexActual / capexPlanned) * 100 : 0;
  const capexVariance = capexPlanned - capexActual;
  const capexVariancePct =
    capexPlanned > EPSILON ? (capexVariance / capexPlanned) * 100 : 0;

  const toDateVariance = toDateActualNet - toDatePlannedNet;
  const toDateVariancePct =
    executedPeriodsCount > 0 && Math.abs(toDatePlannedNet) > EPSILON
      ? (toDateVariance / Math.abs(toDatePlannedNet)) * 100
      : executedPeriodsCount > 0 && Math.abs(toDateVariance) <= EPSILON
        ? 0
        : null;

  const baselineNPV = calculateNPV(baselineSeries, monthlyDiscountRate);
  const forecastNPV = calculateNPV(forecastSeries, monthlyDiscountRate);
  const npvVariance = forecastNPV - baselineNPV;

  const baselineIRRMonthly = calculateIRR(baselineSeries);
  const baselineIRRAnnual =
    baselineIRRMonthly !== null ? monthlyToAnnualRate(baselineIRRMonthly) : null;

  const forecastIRRMonthly = calculateIRR(forecastSeries);
  const forecastIRRAnnual =
    forecastIRRMonthly !== null ? monthlyToAnnualRate(forecastIRRMonthly) : null;

  const irrVariancePts =
    baselineIRRAnnual !== null && forecastIRRAnnual !== null
      ? forecastIRRAnnual - baselineIRRAnnual
      : null;

  const baselineSimplePayback = calculateSimplePayback(baselineSeries);
  const forecastSimplePayback = calculateSimplePayback(forecastSeries);
  const baselineDiscountedPayback = calculateDiscountedPayback(
    baselineSeries,
    monthlyDiscountRate
  );
  const forecastDiscountedPayback = calculateDiscountedPayback(
    forecastSeries,
    monthlyDiscountRate
  );

  const operatingMonths = Math.max(1, sortedPeriods.length - 1);
  const baselineTotalROI = calculateTotalROI(baselineSeries);
  const forecastTotalROI = calculateTotalROI(forecastSeries);
  const baselineAnnualizedROI = calculateAnnualizedROI(
    baselineTotalROI,
    operatingMonths
  );
  const forecastAnnualizedROI = calculateAnnualizedROI(
    forecastTotalROI,
    operatingMonths
  );

  // Real estate & operating metrics
  let noiAnnual: number | null = null;
  let capRate: number | null = null;
  let cashOnCash: number | null = null;
  let ltv: number | null = null;
  let breakEvenMonthlyRevenue: number | null = null;

  if (project.templateType === "rental_property") {
    const operatingPeriods = evaluatedPeriods.filter((p) => p.periodIndex > 0);
    // Exclude terminal exit month if horizon > 12 when computing steady-state year-1 NOI
    const sampleCount = Math.min(12, Math.max(1, operatingPeriods.length - (operatingPeriods.length > 12 ? 1 : 0)));
    const sampleMonths = operatingPeriods.slice(0, sampleCount);
    if (sampleMonths.length > 0) {
      const avgMonthlyNet =
        sampleMonths.reduce((s, p) => s + p.effectiveForecastNet + p.estimatedTax, 0) /
        sampleMonths.length;
      const monthlyDebtService = Number(
        project.templateParams.monthlyDebtService ?? 0
      );
      noiAnnual = (avgMonthlyNet + monthlyDebtService) * 12;
      const annualPreTaxCashflow = avgMonthlyNet * 12;

      const propertyVal =
        project.propertyValue && project.propertyValue > 0
          ? project.propertyValue
          : capexPlanned;
      const equityVal =
        project.equityInvested && project.equityInvested > 0
          ? project.equityInvested
          : propertyVal;

      capRate = calculateCapRate(noiAnnual, propertyVal);
      cashOnCash = calculateCashOnCash(annualPreTaxCashflow, equityVal);
      if (project.debtAmount && project.debtAmount > 0 && propertyVal > 0) {
        ltv = calculateLTV(project.debtAmount, propertyVal);
      }
    }
  } else if (project.templateType === "real_estate_dev") {
    const propertyVal = project.propertyValue ?? capexPlanned;
    const equityVal = project.equityInvested ?? capexPlanned;
    if (project.debtAmount && project.debtAmount > 0 && propertyVal > 0) {
      ltv = calculateLTV(project.debtAmount, propertyVal);
    }
    const forecastTotalNet = forecastTotalInflow - forecastTotalOutflow;
    const annualizedNet = (forecastTotalNet / operatingMonths) * 12;
    cashOnCash = calculateCashOnCash(annualizedNet, equityVal);
  }

  // Derive live margin ratio from productMix if present
  const effectiveMarginRatio =
    project.productMix && project.productMix.length > 0
      ? calculateProductMixSummary(project.productMix).weightedMarginRatio
      : project.variableMarginRatio;

  if (
    project.fixedMonthlyCosts &&
    project.fixedMonthlyCosts > 0 &&
    effectiveMarginRatio &&
    effectiveMarginRatio > 0
  ) {
    breakEvenMonthlyRevenue = calculateBreakEvenRevenue(
      project.fixedMonthlyCosts,
      effectiveMarginRatio
    );
  }

  const nominalAnnualReturn = forecastIRRAnnual ?? forecastAnnualizedROI;
  const realAnnualReturn =
    nominalAnnualReturn !== null &&
    project.inflationRateAnnual !== undefined &&
    Number.isFinite(project.inflationRateAnnual)
      ? calculateRealAnnualReturn(
          nominalAnnualReturn,
          project.inflationRateAnnual
        )
      : null;

  return {
    isAfterTax,
    baselineTotalTax: isAfterTax ? baselineTaxRes.totalTax : 0,
    forecastTotalTax: isAfterTax ? forecastTaxRes.totalTax : 0,

    capexPlanned,
    capexActual,
    capexExecutionPct,
    capexVariance,
    capexVariancePct,

    executedPeriodsCount,
    closedPeriodsCount,
    totalPeriodsCount: sortedPeriods.length,
    toDatePlannedNet,
    toDateActualNet,
    toDateVariance,
    toDateVariancePct,

    baselineTotalInflow,
    baselineTotalOutflow,
    baselineTotalNet: baselineTotalInflow - baselineTotalOutflow,
    forecastTotalInflow,
    forecastTotalOutflow,
    forecastTotalNet: forecastTotalInflow - forecastTotalOutflow,

    monthlyDiscountRate,
    baselineNPV,
    forecastNPV,
    npvVariance,

    baselineIRRMonthly,
    baselineIRRAnnual,
    forecastIRRMonthly,
    forecastIRRAnnual,
    irrVariancePts,

    baselineSimplePayback,
    forecastSimplePayback,
    baselineDiscountedPayback,
    forecastDiscountedPayback,

    baselineTotalROI,
    forecastTotalROI,
    baselineAnnualizedROI,
    forecastAnnualizedROI,

    noiAnnual,
    capRate,
    cashOnCash,
    ltv,
    breakEvenMonthlyRevenue,

    nominalAnnualReturn,
    realAnnualReturn,

    periods: evaluatedPeriods,
  };
}

/**
 * Helper to stress-test remaining open periods while keeping closed historical actuals locked.
 */
function buildStressedSeries(
  project: InvestmentProject,
  inflowDeltaPct: number,
  outflowDeltaPct: number
): number[] {
  const sorted = [...project.periods].sort(
    (a, b) => a.periodIndex - b.periodIndex
  );
  const inMult = 1 + inflowDeltaPct / 100;
  const outMult = 1 + outflowDeltaPct / 100;

  const raw = sorted.map((p) => {
    const isClosed = p.status === "closed";
    const hasActuals = p.actualInflow !== null || p.actualOutflow !== null;
    if (isClosed) {
      return (p.actualInflow ?? p.plannedInflow) - (p.actualOutflow ?? p.plannedOutflow);
    }
    const baseIn = hasActuals ? (p.actualInflow ?? p.plannedInflow) : p.plannedInflow;
    const baseOut = hasActuals ? (p.actualOutflow ?? p.plannedOutflow) : p.plannedOutflow;
    return baseIn * inMult - baseOut * outMult;
  });

  if (project.applyIncomeTax) {
    return applyLossCarryforwardTax(raw, project.taxRateReference).afterTaxFlows;
  }
  return raw;
}

/**
 * Evaluates 3 institutional scenarios (Pessimistic / Base / Optimistic) on remaining open periods.
 */
export function evaluateScenarios(
  project: InvestmentProject
): ScenarioEvaluation[] {
  const rMonthly = annualPercentToMonthlyRate(project.discountRateAnnual);
  const configs: Array<{
    key: ScenarioEvaluation["key"];
    label: string;
    description: string;
    inflowDeltaPct: number;
    outflowDeltaPct: number;
  }> = [
    {
      key: "pessimistic",
      label: "Escenario Pesimista",
      description: "Ingresos futuros -15% y egresos abiertos +10%",
      inflowDeltaPct: -15,
      outflowDeltaPct: 10,
    },
    {
      key: "base",
      label: "Escenario Base (Actualizado)",
      description: "Reales cerrados + plan vigente sin desvíos adicionales",
      inflowDeltaPct: 0,
      outflowDeltaPct: 0,
    },
    {
      key: "optimistic",
      label: "Escenario Optimista",
      description: "Ingresos futuros +15% y eficiencia en egresos -8%",
      inflowDeltaPct: 15,
      outflowDeltaPct: -8,
    },
  ];

  return configs.map((cfg) => {
    const series = buildStressedSeries(
      project,
      cfg.inflowDeltaPct,
      cfg.outflowDeltaPct
    );
    const npv = calculateNPV(series, rMonthly);
    const irrM = calculateIRR(series);
    const irrAnnual = irrM !== null ? monthlyToAnnualRate(irrM) : null;
    const simplePayback = calculateSimplePayback(series);
    const discountedPayback = calculateDiscountedPayback(series, rMonthly);
    const totalROI = calculateTotalROI(series);
    const totalNet = series.reduce((a, b) => a + b, 0);

    return {
      ...cfg,
      npv,
      irrAnnual,
      simplePayback,
      discountedPayback,
      totalROI,
      totalNet,
    };
  });
}

/**
 * Generates a 5x5 Sensitivity Matrix varying future inflows (-20%..+20%) vs outflows (-10%..+20%).
 */
export function calculateSensitivityMatrix(
  project: InvestmentProject,
  inflowSteps: readonly number[] = [-20, -10, 0, 10, 20],
  outflowSteps: readonly number[] = [-10, -5, 0, 10, 20]
): SensitivityCell[][] {
  const rMonthly = annualPercentToMonthlyRate(project.discountRateAnnual);

  return outflowSteps.map((outDelta) =>
    inflowSteps.map((inDelta) => {
      const series = buildStressedSeries(project, inDelta, outDelta);
      const npv = calculateNPV(series, rMonthly);
      const irrM = calculateIRR(series);
      return {
        inflowDeltaPct: inDelta,
        outflowDeltaPct: outDelta,
        npv,
        irrAnnual: irrM !== null ? monthlyToAnnualRate(irrM) : null,
      };
    })
  );
}

/**
 * Deterministic Mulberry32 PRNG for reproducible Monte Carlo simulations
 * (zero SSR hydration drift, 100% deterministic for fixed seed).
 */
function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Box-Muller standard normal sample N(0, 1) from a uniform PRNG.
 */
function sampleStandardNormal(rng: () => number): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function percentile(sortedValues: readonly number[], p: number): number {
  if (sortedValues.length === 0) return 0;
  const idx = (p / 100) * (sortedValues.length - 1);
  const low = Math.floor(idx);
  const high = Math.ceil(idx);
  if (low === high) return sortedValues[low];
  const weight = idx - low;
  return sortedValues[low] * (1 - weight) + sortedValues[high] * weight;
}

/**
 * Deterministic Seeded Monte Carlo Engine (default 1,000 iterations):
 * Perturbs open periods' inflows & outflows with Gaussian shocks and models
 * probabilistic collection/construction delays (0..maxDelayMonths) on future inflows.
 */
export function runMonteCarloSimulation(
  project: InvestmentProject,
  config: MonteCarloConfig
): MonteCarloResult {
  const iterations = Math.max(100, Math.min(5000, Math.round(config.iterations)));
  const inflowSigma = Math.max(0, config.inflowVolatilityPct) / 100;
  const outflowSigma = Math.max(0, config.outflowVolatilityPct) / 100;
  const maxDelay = Math.max(0, Math.min(6, Math.round(config.maxDelayMonths)));
  const rng = createSeededRng(config.seed ?? 20260701);

  const sorted = [...project.periods].sort(
    (a, b) => a.periodIndex - b.periodIndex
  );
  const rMonthly = annualPercentToMonthlyRate(project.discountRateAnnual);
  const waccDecimal = project.discountRateAnnual / 100;
  const baseLen = sorted.length;

  const npvs: number[] = [];
  const irrs: number[] = [];
  let positiveNpvCount = 0;
  let beatsWaccCount = 0;

  for (let iter = 0; iter < iterations; iter++) {
    // Systematic macro shock + mild period noise
    const macroInflowShock = sampleStandardNormal(rng) * inflowSigma;
    const macroOutflowShock = sampleStandardNormal(rng) * outflowSigma;
    // Probabilistic delay (integer months between 0 and maxDelay, skewed toward smaller delays)
    const delayMonths =
      maxDelay > 0 ? Math.floor(Math.pow(rng(), 1.4) * (maxDelay + 1)) : 0;

    const totalLen = baseLen + delayMonths;
    const inflows = new Array<number>(totalLen).fill(0);
    const outflows = new Array<number>(totalLen).fill(0);

    for (let i = 0; i < baseLen; i++) {
      const p = sorted[i];
      if (p.status === "closed") {
        inflows[i] += p.actualInflow ?? p.plannedInflow;
        outflows[i] += p.actualOutflow ?? p.plannedOutflow;
      } else {
        const hasActuals = p.actualInflow !== null || p.actualOutflow !== null;
        const baseIn = hasActuals
          ? (p.actualInflow ?? p.plannedInflow)
          : p.plannedInflow;
        const baseOut = hasActuals
          ? (p.actualOutflow ?? p.plannedOutflow)
          : p.plannedOutflow;

        // Combine systematic shock (80%) + idiosyncratic monthly noise (20%)
        const inFactor = Math.max(
          0.15,
          1 + macroInflowShock + sampleStandardNormal(rng) * inflowSigma * 0.25
        );
        const outFactor = Math.max(
          0.5,
          1 + macroOutflowShock + sampleStandardNormal(rng) * outflowSigma * 0.25
        );

        const targetInIdx = i > 0 ? i + delayMonths : i;
        inflows[targetInIdx] += baseIn * inFactor;
        outflows[i] += baseOut * outFactor;
      }
    }

    const rawNet = new Array<number>(totalLen);
    for (let t = 0; t < totalLen; t++) {
      rawNet[t] = inflows[t] - outflows[t];
    }

    const finalNet = project.applyIncomeTax
      ? applyLossCarryforwardTax(rawNet, project.taxRateReference).afterTaxFlows
      : rawNet;

    const npv = calculateNPV(finalNet, rMonthly);
    npvs.push(npv);
    if (npv >= 0) positiveNpvCount += 1;

    // Sample IRR on every iteration (fast Newton-Raphson convergence)
    const irrM = calculateIRR(finalNet);
    if (irrM !== null) {
      const irrA = monthlyToAnnualRate(irrM);
      if (Number.isFinite(irrA) && irrA > -0.99 && irrA < 25) {
        irrs.push(irrA);
        if (irrA >= waccDecimal) beatsWaccCount += 1;
      }
    }
  }

  npvs.sort((a, b) => a - b);
  irrs.sort((a, b) => a - b);

  const meanNPV = npvs.reduce((s, v) => s + v, 0) / npvs.length;
  const npvP10 = percentile(npvs, 10);
  const npvP50 = percentile(npvs, 50);
  const npvP90 = percentile(npvs, 90);

  // Build 18-bin histogram spanning P1..P99 to keep tails clean
  const minBinVal = percentile(npvs, 1);
  const maxBinVal = percentile(npvs, 99);
  const binCount = 18;
  const span = Math.max(1, maxBinVal - minBinVal);
  const step = span / binCount;

  const histogram: MonteCarloHistogramBin[] = Array.from(
    { length: binCount },
    (_, idx) => {
      const binStart = minBinVal + idx * step;
      const binEnd = binStart + step;
      const midpoint = (binStart + binEnd) / 2;
      return {
        binStart,
        binEnd,
        midpoint,
        count: 0,
        isPositive: midpoint >= 0,
      };
    }
  );

  for (const val of npvs) {
    const rawIdx = Math.floor((val - minBinVal) / step);
    const clampedIdx = Math.max(0, Math.min(binCount - 1, rawIdx));
    histogram[clampedIdx].count += 1;
  }

  return {
    iterations,
    probPositiveNPV: (positiveNpvCount / iterations) * 100,
    probBeatsWacc:
      irrs.length > 0 ? (beatsWaccCount / irrs.length) * 100 : (positiveNpvCount / iterations) * 100,
    meanNPV,
    npvP10,
    npvP50,
    npvP90,
    irrP10: irrs.length > 0 ? percentile(irrs, 10) : null,
    irrP50: irrs.length > 0 ? percentile(irrs, 50) : null,
    irrP90: irrs.length > 0 ? percentile(irrs, 90) : null,
    histogram,
  };
}

/**
 * Default 2-partner Cap Table configuration when none is defined yet.
 */
export function getDefaultCapTable(): CapTableConfig {
  return {
    mode: "waterfall",
    preferredReturnAnnual: 8.0,
    gpPromotePercent: 20,
    partners: [
      {
        id: "partner-gp-1",
        name: "Socio Operador / Desarrollador",
        role: "GP",
        capitalSharePercent: 30,
      },
      {
        id: "partner-lp-1",
        name: "Inversor Capitalista",
        role: "LP",
        capitalSharePercent: 70,
      },
    ],
  };
}

/**
 * Evaluates partner-level Cash Calls, Distributions, MOIC, and individual IRR
 * under either Pro-Rata (pari passu) or 3-Tier Private Equity Waterfall:
 *   Tier 1: Accrued Preferred Return (Hurdle) pro-rata
 *   Tier 2: Return of Unreturned Capital pro-rata
 *   Tier 3: Residual Profit -> GP Promote (Carry) + Pro-rata LP/GP remainder
 */
export function evaluateCapTable(
  project: InvestmentProject,
  evaluation?: ProjectEvaluation
): CapTableEvaluation {
  const ev = evaluation ?? evaluateProject(project);
  const config = project.capTable ?? getDefaultCapTable();
  const partners = config.partners;

  const totalCapitalSharePercent = partners.reduce(
    (sum, pt) => sum + Math.max(0, pt.capitalSharePercent),
    0
  );
  const isValidSum = Math.abs(totalCapitalSharePercent - 100) < 0.05;
  const weights = partners.map((pt) =>
    totalCapitalSharePercent > EPSILON
      ? Math.max(0, pt.capitalSharePercent) / totalCapitalSharePercent
      : 1 / Math.max(1, partners.length)
  );

  // Determine GP promote split weights among GP partners
  const gpIndices = partners
    .map((pt, idx) => (pt.role === "GP" ? idx : -1))
    .filter((idx) => idx >= 0);
  const gpWeightSum = gpIndices.reduce((s, idx) => s + weights[idx], 0);
  const gpShareOfPromote = (idx: number): number => {
    if (gpIndices.length === 0) return weights[idx];
    if (!gpIndices.includes(idx)) return 0;
    return gpWeightSum > EPSILON
      ? weights[idx] / gpWeightSum
      : 1 / gpIndices.length;
  };

  const monthlyPrefRate = annualPercentToMonthlyRate(
    Math.max(0, config.preferredReturnAnnual)
  );
  const promoteRatio =
    config.mode === "waterfall" && gpIndices.length > 0
      ? Math.max(0, Math.min(80, config.gpPromotePercent)) / 100
      : 0;

  const numPartners = partners.length;
  const partnerFlows: number[][] = Array.from({ length: numPartners }, () => []);
  const unreturnedCapital = new Array<number>(numPartners).fill(0);
  const accruedPref = new Array<number>(numPartners).fill(0);

  for (const period of ev.periods) {
    const cf = period.effectiveForecastNet;

    // Accrue preferred return monthly on unreturned capital (from period 1 onward)
    if (period.periodIndex > 0 && config.mode === "waterfall") {
      for (let i = 0; i < numPartners; i++) {
        if (unreturnedCapital[i] > EPSILON) {
          accruedPref[i] += unreturnedCapital[i] * monthlyPrefRate;
        }
      }
    }

    if (cf < -EPSILON) {
      // Cash Call allocated strictly pro-rata by capital share
      const callAmt = Math.abs(cf);
      for (let i = 0; i < numPartners; i++) {
        const contribution = callAmt * weights[i];
        unreturnedCapital[i] += contribution;
        partnerFlows[i].push(-contribution);
      }
    } else if (cf > EPSILON) {
      const dist = new Array<number>(numPartners).fill(0);
      let remaining = cf;

      if (config.mode === "pro_rata") {
        for (let i = 0; i < numPartners; i++) {
          dist[i] = remaining * weights[i];
        }
        remaining = 0;
      } else {
        // Tier 1: Preferred Return Hurdle
        const totalPrefOwed = accruedPref.reduce((a, b) => a + b, 0);
        if (totalPrefOwed > EPSILON && remaining > EPSILON) {
          const prefPaid = Math.min(remaining, totalPrefOwed);
          for (let i = 0; i < numPartners; i++) {
            const share = accruedPref[i] / totalPrefOwed;
            const amt = prefPaid * share;
            dist[i] += amt;
            accruedPref[i] = Math.max(0, accruedPref[i] - amt);
          }
          remaining -= prefPaid;
        }

        // Tier 2: Return of Invested Capital
        const totalCapOwed = unreturnedCapital.reduce((a, b) => a + b, 0);
        if (totalCapOwed > EPSILON && remaining > EPSILON) {
          const capPaid = Math.min(remaining, totalCapOwed);
          for (let i = 0; i < numPartners; i++) {
            const share = unreturnedCapital[i] / totalCapOwed;
            const amt = capPaid * share;
            dist[i] += amt;
            unreturnedCapital[i] = Math.max(0, unreturnedCapital[i] - amt);
          }
          remaining -= capPaid;
        }

        // Tier 3: Excess Profit -> GP Promote + Pro-rata split of remainder
        if (remaining > EPSILON) {
          const promotePool = remaining * promoteRatio;
          const commonPool = remaining - promotePool;
          for (let i = 0; i < numPartners; i++) {
            dist[i] += commonPool * weights[i] + promotePool * gpShareOfPromote(i);
          }
          remaining = 0;
        }
      }

      for (let i = 0; i < numPartners; i++) {
        partnerFlows[i].push(dist[i]);
      }
    } else {
      for (let i = 0; i < numPartners; i++) {
        partnerFlows[i].push(0);
      }
    }
  }

  let totalContributed = 0;
  let totalDistributed = 0;

  const rawPartnerEvals = partners.map((pt, i) => {
    const flows = partnerFlows[i];
    const contributed = flows
      .filter((f) => f < 0)
      .reduce((s, f) => s + Math.abs(f), 0);
    const distributed = flows
      .filter((f) => f > 0)
      .reduce((s, f) => s + f, 0);
    const netProfit = distributed - contributed;
    const moic = contributed > EPSILON ? distributed / contributed : null;
    const irrM = calculateIRR(flows);
    const irrAnnual = irrM !== null ? monthlyToAnnualRate(irrM) : null;

    totalContributed += contributed;
    totalDistributed += distributed;

    return {
      partnerId: pt.id,
      name: pt.name,
      role: pt.role,
      capitalSharePercent: pt.capitalSharePercent,
      capitalContributed: contributed,
      totalDistributed: distributed,
      netProfit,
      moic,
      irrAnnual,
      profitSharePercent: 0,
    };
  });

  const totalNetProfit = totalDistributed - totalContributed;
  const partnerEvals: PartnerEvaluation[] = rawPartnerEvals.map((pe) => ({
    ...pe,
    profitSharePercent:
      Math.abs(totalNetProfit) > EPSILON
        ? (pe.netProfit / totalNetProfit) * 100
        : pe.capitalSharePercent,
  }));

  return {
    mode: config.mode,
    totalCapitalSharePercent: Math.round(totalCapitalSharePercent * 100) / 100,
    isValidSum,
    totalContributed,
    totalDistributed,
    totalNetProfit,
    partners: partnerEvals,
  };
}

const SHORT_MONTHS = [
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

function addMonthsToStartDate(startDate: string, offset: number): {
  monthKey: string;
  label: string;
} {
  const [yStr, mStr] = startDate.split("-");
  const baseY = Number(yStr) || 2026;
  const baseM = (Number(mStr) || 1) - 1;
  const total = baseM + offset;
  const year = baseY + Math.floor(total / 12);
  const monthIdx = ((total % 12) + 12) % 12;
  const monthKey = `${year}-${String(monthIdx + 1).padStart(2, "0")}`;
  const label = `${SHORT_MONTHS[monthIdx]} ${year}`;
  return { monthKey, label };
}

/**
 * Aligns multiple projects onto a unified real calendar timeline (YYYY-MM),
 * converts every project's live forecast net cashflow into targetCurrency,
 * and computes Peak Funding Required, Cash Calls, and Treasury Balance with Initial Cash.
 */
export function evaluateConsolidatedTreasury(
  projects: readonly InvestmentProject[],
  targetCurrency: CurrencyCode,
  exchangeRates: ExchangeRates,
  initialCash: number
): TreasurySummary {
  const monthMap = new Map<
    string,
    { label: string; byProject: Record<string, number> }
  >();

  for (const project of projects) {
    const ev = evaluateProject(project);
    for (const p of ev.periods) {
      const { monthKey, label } = addMonthsToStartDate(
        project.startDate,
        p.periodIndex
      );
      const convertedNet = convertAmount(
        p.effectiveForecastNet,
        project.currency,
        targetCurrency,
        exchangeRates
      );

      let entry = monthMap.get(monthKey);
      if (!entry) {
        entry = { label, byProject: {} };
        monthMap.set(monthKey, entry);
      }
      entry.byProject[project.id] =
        (entry.byProject[project.id] ?? 0) + convertedNet;
    }
  }

  const sortedKeys = Array.from(monthMap.keys()).sort();
  let cumulativeWithoutCash = 0;
  let treasuryBalance = initialCash;

  let peakFundingRequired = 0;
  let peakFundingMonth: string | null = null;
  let lowestTreasuryBalance = initialCash;
  let lowestBalanceMonth: string | null = null;
  let totalCashCalls = 0;
  let totalSurplusDistributions = 0;

  const months: TreasuryMonthRow[] = sortedKeys.map((monthKey) => {
    const entry = monthMap.get(monthKey)!;
    const totalNet = Object.values(entry.byProject).reduce((a, b) => a + b, 0);

    cumulativeWithoutCash += totalNet;
    treasuryBalance += totalNet;

    if (totalNet < 0) {
      totalCashCalls += Math.abs(totalNet);
    } else {
      totalSurplusDistributions += totalNet;
    }

    if (cumulativeWithoutCash < -peakFundingRequired) {
      peakFundingRequired = Math.abs(cumulativeWithoutCash);
      peakFundingMonth = entry.label;
    }

    if (treasuryBalance < lowestTreasuryBalance) {
      lowestTreasuryBalance = treasuryBalance;
      lowestBalanceMonth = entry.label;
    }

    return {
      monthKey,
      label: entry.label,
      byProject: entry.byProject,
      totalNet,
      cumulativeWithoutCash,
      treasuryBalance,
      isCashCall: totalNet < -EPSILON,
      isShortfall: treasuryBalance < -EPSILON,
    };
  });

  return {
    initialCash,
    peakFundingRequired,
    peakFundingMonth,
    lowestTreasuryBalance,
    lowestBalanceMonth,
    maxCashShortfall: lowestTreasuryBalance < 0 ? Math.abs(lowestTreasuryBalance) : 0,
    totalCashCalls,
    totalSurplusDistributions,
    endingTreasuryBalance: treasuryBalance,
    months,
  };
}
