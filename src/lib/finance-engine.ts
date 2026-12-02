import type {
  InvestmentProject,
  PeriodEvaluation,
  ProjectEvaluation,
} from "@/types/investcore";

/**
 * Pure, deterministic quantitative finance engine for InvestCore.
 * All financial metrics across dashboards, charts, tables, and comparators
 * MUST originate from these pure functions.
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

/**
 * Derivative of NPV with respect to the periodic rate r:
 * d(NPV)/dr = sum_{t=1..N} [ -t * CF_t / (1 + r)^(t + 1) ]
 */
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

/**
 * Verifies whether a cashflow stream has at least one sign change
 * (required for an internal rate of return to exist).
 */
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
 * 2. Automatic Bisection fallback scanning bracketed intervals in [-0.95, 5.0]
 *    to guarantee convergence even on non-conventional cashflows.
 *
 * Returns the periodic decimal rate, or null if no real economic root exists.
 */
export function calculateIRR(cashflows: readonly number[]): number | null {
  if (cashflows.length < 2 || !hasSignChange(cashflows)) {
    return null;
  }

  // Scale cashflows by max absolute value for numerical stability (e.g. PYG billions)
  let maxAbs = 0;
  for (const cf of cashflows) {
    const abs = Math.abs(cf);
    if (abs > maxAbs) maxAbs = abs;
  }
  if (maxAbs < EPSILON) return null;
  const scaled = cashflows.map((cf) => cf / maxAbs);

  // Stage 1: Newton-Raphson across curated initial seeds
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

  // Stage 2: Deterministic Bisection fallback across progressive grid intervals
  const grid: number[] = [];
  for (let r = -0.9; r <= 0.5; r += 0.02) {
    grid.push(Math.round(r * 1000) / 1000);
  }
  for (let r = 0.55; r <= 5.0; r += 0.1) {
    grid.push(Math.round(r * 1000) / 1000);
  }

  // Prioritize economically meaningful brackets closest to 0%–20% monthly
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

  // Pick bracket closest to realistic positive periodic return (0.01)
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
 * Returns null if cumulative cashflow never recovers the initial negative balance.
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

  // Edge case: project starts non-negative and stays positive
  if (!wentNegative && cumulative > EPSILON) {
    return 0;
  }

  return null;
}

/**
 * Discounted Payback Period in periods (months) with exact linear interpolation,
 * discounting each cashflow at the periodic discount rate.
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
 * Capital Invested is defined as total negative net cashflows (or explicit capital base if supplied).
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
 * Annualized ROI from total ROI and number of operating months:
 * (1 + ROI_total)^(12 / months) - 1
 */
export function calculateAnnualizedROI(
  totalROI: number | null,
  months: number
): number | null {
  if (totalROI === null || months <= 0) return null;
  if (1 + totalROI <= 0) return -1;
  return Math.pow(1 + totalROI, 12 / months) - 1;
}

/**
 * Net Operating Income (Annual): Effective Gross Rental Income - Annual Operating Expenses (OPEX)
 */
export function calculateNOI(
  annualGrossIncome: number,
  vacancyRatePercent: number,
  annualOpex: number
): number {
  const effectiveGross = annualGrossIncome * (1 - vacancyRatePercent / 100);
  return effectiveGross - annualOpex;
}

/**
 * Cap Rate = Annual NOI / Total Investment Property Value
 */
export function calculateCapRate(
  noiAnnual: number,
  totalPropertyValue: number
): number | null {
  if (totalPropertyValue <= EPSILON) return null;
  return noiAnnual / totalPropertyValue;
}

/**
 * Cash-on-Cash Return = Annual Pre-Tax Cash Flow / Total Equity Invested
 */
export function calculateCashOnCash(
  annualPreTaxCashflow: number,
  equityInvested: number
): number | null {
  if (equityInvested <= EPSILON) return null;
  return annualPreTaxCashflow / equityInvested;
}

/**
 * Loan-to-Value (LTV) = Debt / Property Value
 */
export function calculateLTV(
  debtAmount: number,
  propertyValue: number
): number | null {
  if (propertyValue <= EPSILON) return null;
  return debtAmount / propertyValue;
}

/**
 * Monthly Break-Even Revenue = Fixed Monthly Costs / Contribution Margin Ratio
 */
export function calculateBreakEvenRevenue(
  fixedMonthlyCosts: number,
  contributionMarginRatio: number
): number | null {
  if (fixedMonthlyCosts <= 0 || contributionMarginRatio <= EPSILON) return null;
  return fixedMonthlyCosts / contributionMarginRatio;
}

/**
 * Fisher Equation: Real Annual Return = (1 + r_nominal) / (1 + inflation) - 1
 */
export function calculateRealAnnualReturn(
  nominalAnnualDecimal: number,
  inflationAnnualPercent: number
): number {
  const inflationDecimal = inflationAnnualPercent / 100;
  if (1 + inflationDecimal <= EPSILON) return nominalAnnualDecimal;
  return (1 + nominalAnnualDecimal) / (1 + inflationDecimal) - 1;
}

/**
 * Master Dynamic Evaluation Engine:
 * Evaluates a full project comparing Original Baseline vs. Live Dynamic Forecast
 * (combining closed/recorded actual periods + remaining planned periods).
 */
export function evaluateProject(project: InvestmentProject): ProjectEvaluation {
  const sortedPeriods = [...project.periods].sort(
    (a, b) => a.periodIndex - b.periodIndex
  );

  const monthlyDiscountRate = annualPercentToMonthlyRate(
    project.discountRateAnnual
  );

  const baselineSeries: number[] = [];
  const forecastSeries: number[] = [];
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

  // Determine the latest period index that has recorded actuals or is closed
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
    const plannedNet = plannedInflow - plannedOutflow;

    const hasExplicitActuals =
      p.actualInflow !== null || p.actualOutflow !== null;
    const isExecuted = p.status === "closed" || hasExplicitActuals;

    const actualInflow = isExecuted
      ? (p.actualInflow ?? plannedInflow)
      : null;
    const actualOutflow = isExecuted
      ? (p.actualOutflow ?? plannedOutflow)
      : null;
    const actualNet =
      actualInflow !== null && actualOutflow !== null
        ? actualInflow - actualOutflow
        : null;

    const effectiveInflow = isExecuted ? (actualInflow ?? plannedInflow) : plannedInflow;
    const effectiveOutflow = isExecuted ? (actualOutflow ?? plannedOutflow) : plannedOutflow;
    const effectiveForecastNet = effectiveInflow - effectiveOutflow;

    baselineSeries.push(plannedNet);
    forecastSeries.push(effectiveForecastNet);

    plannedCumulative += plannedNet;
    forecastCumulative += effectiveForecastNet;

    let actualCumulative: number | null = null;
    if (i <= lastExecutedIndex) {
      actualCumulativeRunning += actualNet ?? plannedNet;
      actualCumulative = actualCumulativeRunning;
    }

    // CAPEX tracking: period 0 always counts as CAPEX, plus any period flagged isCapex
    if (p.isCapex || p.periodIndex === 0) {
      capexPlanned += plannedOutflow;
      if (isExecuted) {
        capexActual += actualOutflow ?? plannedOutflow;
      }
    }

    if (p.status === "closed") {
      closedPeriodsCount += 1;
    }

    if (isExecuted && actualNet !== null) {
      executedPeriodsCount += 1;
      toDatePlannedNet += plannedNet;
      toDateActualNet += actualNet;
    }

    baselineTotalInflow += plannedInflow;
    baselineTotalOutflow += plannedOutflow;
    forecastTotalInflow += effectiveInflow;
    forecastTotalOutflow += effectiveOutflow;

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
      hasActuals: isExecuted,
      plannedInflow,
      plannedOutflow,
      plannedNet,
      actualInflow,
      actualOutflow,
      actualNet,
      effectiveForecastNet,
      plannedCumulative,
      actualCumulative,
      forecastCumulative,
      varianceAmount,
      variancePct,
      notes: p.notes,
    });
  }

  // If no explicit CAPEX period existed (fallback), use sum of negative planned outflows
  if (capexPlanned <= EPSILON) {
    capexPlanned = sortedPeriods.reduce(
      (sum, p) => sum + Math.max(0, p.plannedOutflow - p.plannedInflow),
      0
    );
  }

  const capexExecutionPct =
    capexPlanned > EPSILON ? (capexActual / capexPlanned) * 100 : 0;
  // Positive capexVariance means under-budget (favorable); negative means overrun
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
    // Compute annualized NOI from live forecast operating periods (excluding month 0 & terminal sale if any)
    const operatingPeriods = evaluatedPeriods.filter((p) => p.periodIndex > 0);
    // Use first 12 operating months (or average of operating months excluding exit balloon)
    const sampleMonths = operatingPeriods.slice(
      0,
      Math.min(12, Math.max(1, operatingPeriods.length))
    );
    if (sampleMonths.length > 0) {
      const avgMonthlyNet =
        sampleMonths.reduce((s, p) => s + p.effectiveForecastNet, 0) /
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

  if (
    project.fixedMonthlyCosts &&
    project.fixedMonthlyCosts > 0 &&
    project.variableMarginRatio &&
    project.variableMarginRatio > 0
  ) {
    breakEvenMonthlyRevenue = calculateBreakEvenRevenue(
      project.fixedMonthlyCosts,
      project.variableMarginRatio
    );
  }

  // Nominal vs Real annual return (especially for Financial Investment or when inflation is defined)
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
