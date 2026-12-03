import type {
  BenchmarkComparison,
  BenchmarkSeriesPoint,
  CapTableConfig,
  CapTableEvaluation,
  CurrencyCode,
  DebtAmortizationRow,
  DebtAmortizationSummary,
  DetailedFinancialProjection,
  ExchangeRates,
  FinancialStatementPeriodRow,
  FourLevelBreakEven,
  FourLevelBreakEvenPoint,
  ImpactLever,
  InvestmentProject,
  MonteCarloConfig,
  MonteCarloHistogramBin,
  MonteCarloResult,
  PartnerEvaluation,
  PeriodEvaluation,
  ProductMixItem,
  ProductMixSummary,
  ProjectEvaluation,
  SankeyCutKey,
  SankeyFlowData,
  SankeyItem,
  ScenarioEvaluation,
  SensitivityCell,
  TreasuryMonthRow,
  TreasurySummary,
} from "@/types/investcore";
import { convertAmount } from "./currency";

/**
 * Pure, deterministic quantitative finance engine for InvestCore.
 * All financial metrics across dashboards, charts, tables, scenarios,
 * break-even, Sankey flows, debt schedules, and comparators originate here.
 */

const EPSILON = 1e-9;
const MAX_NEWTON_ITERATIONS = 100;
const MAX_BISECTION_ITERATIONS = 200;

export function annualPercentToMonthlyRate(annualRatePercent: number): number {
  const annualDecimal = annualRatePercent / 100;
  if (annualDecimal <= -1) return -0.9999;
  return Math.pow(1 + annualDecimal, 1 / 12) - 1;
}

export function monthlyToAnnualRate(monthlyRate: number): number {
  if (monthlyRate <= -1) return -1;
  return Math.pow(1 + monthlyRate, 12) - 1;
}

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
      sum +
      (Number.isFinite(item.salesSharePercent)
        ? Math.max(0, item.salesSharePercent)
        : 0),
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

export function countSignChanges(cashflows: readonly number[]): number {
  let changes = 0;
  let prevSign = 0;
  for (const cf of cashflows) {
    const sign = cf > EPSILON ? 1 : cf < -EPSILON ? -1 : 0;
    if (sign !== 0) {
      if (prevSign !== 0 && sign !== prevSign) changes++;
      prevSign = sign;
    }
  }
  return changes;
}

/**
 * Periodic IRR via multi-seed Newton-Raphson with guaranteed Bisection fallback.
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
 * Modified Internal Rate of Return (TIRM / MIRR) — periodic decimal rate:
 * MIRR = (FV(positive flows @ reinvestRate) / PV(|negative flows| @ financeRate))^(1/n) - 1
 */
export function calculateMIRR(
  cashflows: readonly number[],
  financePeriodRate: number,
  reinvestPeriodRate: number
): number | null {
  const n = cashflows.length - 1;
  if (n <= 0) return null;

  let pvNeg = 0;
  let fvPos = 0;

  for (let t = 0; t <= n; t++) {
    const cf = cashflows[t];
    if (cf < -EPSILON) {
      pvNeg += -cf / Math.pow(1 + financePeriodRate, t);
    } else if (cf > EPSILON) {
      fvPos += cf * Math.pow(1 + reinvestPeriodRate, n - t);
    }
  }

  if (pvNeg <= EPSILON || fvPos <= EPSILON) return null;
  return Math.pow(fvPos / pvNeg, 1 / n) - 1;
}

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
 * French Amortization Schedule (Sistema Francés) with optional Capital Grace Period.
 * During grace months (1..graceMonths), only interest is paid and principal stays constant;
 * remaining months (graceMonths+1..termMonths) amortize principal with constant payments.
 */
export function calculateDebtAmortization(
  principalAmount: number,
  annualRatePercent: number,
  termMonths: number,
  horizonMonths?: number,
  graceMonths = 0
): DebtAmortizationSummary | null {
  if (principalAmount <= EPSILON || termMonths <= 0) return null;

  const n = Math.max(1, Math.round(termMonths));
  const grace = Math.max(0, Math.min(n - 1, Math.round(graceMonths)));
  const amortMonths = Math.max(1, n - grace);
  const monthlyRate = Math.max(0, annualRatePercent) / 100 / 12;

  const monthlyGraceInterest = principalAmount * monthlyRate;
  const monthlyPayment =
    monthlyRate > EPSILON
      ? (principalAmount *
          (monthlyRate * Math.pow(1 + monthlyRate, amortMonths))) /
        (Math.pow(1 + monthlyRate, amortMonths) - 1)
      : principalAmount / amortMonths;

  const rows: DebtAmortizationRow[] = [];
  let balance = principalAmount;
  let totalInterest = 0;
  let totalPayments = 0;

  for (let m = 1; m <= n; m++) {
    const openingBalance = balance;
    const isGrace = m <= grace;
    const interest = openingBalance * monthlyRate;
    let principal = 0;
    let payment = interest;

    if (!isGrace) {
      principal = monthlyPayment - interest;
      payment = monthlyPayment;
      if (m === n || principal >= openingBalance) {
        principal = openingBalance;
        payment = principal + interest;
        balance = 0;
      } else {
        balance = Math.max(0, openingBalance - principal);
      }
    }

    totalInterest += interest;
    totalPayments += payment;

    rows.push({
      month: m,
      isGrace,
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
    graceMonths: grace,
    monthlyPayment,
    monthlyGraceInterest,
    totalPayments,
    totalInterest,
    remainingBalanceAtHorizon,
    rows,
  };
}

/**
 * Master Dynamic Evaluation Engine with MIRR, Unlevered Economic Return, DSCR,
 * and Loss-Carryforward Tax Simulation.
 */
export function evaluateProject(project: InvestmentProject): ProjectEvaluation {
  const sortedPeriods = project.periods.toSorted(
    (a, b) => a.periodIndex - b.periodIndex
  );

  const monthlyDiscountRate = annualPercentToMonthlyRate(
    project.discountRateAnnual
  );

  const isAfterTax = Boolean(project.applyIncomeTax);
  const taxRate = isAfterTax ? project.taxRateReference : 0;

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
  let baselineTotalProjectOutflow = 0;
  let forecastTotalInflow = 0;
  let forecastTotalOutflow = 0;
  let forecastTotalProjectOutflow = 0;

  const operatingMonths = Math.max(1, sortedPeriods.length - 1);
  const activeDebtSched =
    project.debtAmount && project.debtAmount > EPSILON
      ? calculateDebtAmortization(
          project.debtAmount,
          project.loanRateAnnual ??
            Number(project.templateParams.annualLoanRate ?? 7.5),
          project.loanTermMonths ??
            Number(project.templateParams.loanTermMonths ?? 180),
          operatingMonths,
          project.loanGraceMonths ??
            Number(project.templateParams.loanGraceMonths ?? 0)
        )
      : null;

  const m0LoanDisbursement =
    sortedPeriods[0]?.loanDisbursement ??
    (project.debtAmount && project.debtAmount > EPSILON ? project.debtAmount : 0);
  const hasProjectDebt = m0LoanDisbursement > EPSILON;

  // Compute per-period escrowCapexUsed, with deterministic reconstruction from templateParams
  // when periods were loaded from DB/share links without explicit escrowCapexUsed fields.
  const rawEscrowTotal = sortedPeriods.reduce(
    (sum, per) => sum + Math.max(0, per.escrowCapexUsed ?? 0),
    0
  );
  const resolvedEscrowByIndex = new Array<number>(sortedPeriods.length).fill(0);

  if (rawEscrowTotal > EPSILON) {
    for (let i = 1; i < sortedPeriods.length; i++) {
      resolvedEscrowByIndex[i] = Math.max(0, sortedPeriods[i].escrowCapexUsed ?? 0);
    }
  } else if (hasProjectDebt && sortedPeriods.length > 1) {
    const opMonths = sortedPeriods.length - 1;
    if (project.templateType === "real_estate_dev") {
      const upfrontLand =
        project.templateParams.landPaymentMode === "barter_m2"
          ? Number(project.templateParams.landBarterUpfrontCost ?? 0)
          : Number(project.templateParams.landCost ?? 0);
      const totalConstruction =
        Number(project.templateParams.constructionCostPerM2 ?? 0) *
        Number(project.templateParams.sellableAreaM2 ?? 0);
      let escrowRem = Math.max(
        0,
        Math.min(totalConstruction, m0LoanDisbursement - upfrontLand)
      );
      if (escrowRem > EPSILON && totalConstruction > EPSILON) {
        const curve = String(project.templateParams.disbursementCurve ?? "curva_s");
        const weights: number[] = [];
        let wSum = 0;
        for (let m = 1; m <= opMonths; m++) {
          const x = m / opMonths;
          let w = 1;
          if (curve === "acelerada") {
            w = 1.6 - 0.9 * x;
          } else if (curve !== "uniforme") {
            const bell = Math.sin(Math.PI * ((m - 0.5) / opMonths));
            w = 0.25 + bell * bell;
          }
          weights.push(w);
          wSum += w;
        }
        for (let m = 1; m <= opMonths; m++) {
          const draw = totalConstruction * (weights[m - 1] / Math.max(EPSILON, wSum));
          const used = Math.min(escrowRem, draw);
          resolvedEscrowByIndex[m] = used;
          escrowRem = Math.max(0, escrowRem - used);
        }
      }
    } else if (project.templateType === "fix_and_flip") {
      const purchase = Number(project.templateParams.purchasePrice ?? 0);
      const closingPct = Number(project.templateParams.closingCostsPercent ?? 0);
      const upfrontPurchase = purchase * (1 + closingPct / 100);
      const renoBudget = Number(project.templateParams.renovationBudget ?? 0);
      const contingencyPct = Number(project.templateParams.contingencyPercent ?? 0);
      const totalReno = renoBudget * (1 + contingencyPct / 100);
      let escrowRem = Math.max(
        0,
        Math.min(totalReno, m0LoanDisbursement - upfrontPurchase)
      );
      const renoMonths = Math.max(1, opMonths - 2);
      const monthlyReno = totalReno / renoMonths;
      for (let m = 1; m <= Math.min(renoMonths, opMonths); m++) {
        const used = Math.min(escrowRem, monthlyReno);
        resolvedEscrowByIndex[m] = used;
        escrowRem = Math.max(0, escrowRem - used);
      }
    }
  }

  const totalEscrowCapex = resolvedEscrowByIndex.reduce((s, v) => s + v, 0);
  const initialCashReserve = hasProjectDebt
    ? project.templateType === "operating_business"
      ? Math.max(
          0,
          m0LoanDisbursement -
            Number(project.templateParams.initialCapex ?? m0LoanDisbursement)
        )
      : totalEscrowCapex
    : 0;

  let runningAvailableCash = 0;
  let runningLoanEscrow = 0;

  for (let i = 0; i < periodMeta.length; i++) {
    const m = periodMeta[i];
    const p = m.period;
    const plannedNet = baselineSeries[i];
    const effectiveForecastNet = forecastSeries[i];
    const baselineTax = isAfterTax ? baselineTaxRes.periodTaxes[i] : 0;
    const periodTax = isAfterTax ? forecastTaxRes.periodTaxes[i] : 0;
    const actualNet = m.isExecuted ? effectiveForecastNet : null;
    const loanDisb =
      i === 0
        ? m0LoanDisbursement
        : Math.max(0, p.loanDisbursement ?? 0);
    const escrowUsed = i === 0 ? 0 : resolvedEscrowByIndex[i];
    const loanFundedOutflow =
      i === 0
        ? Math.max(0, m0LoanDisbursement - initialCashReserve)
        : escrowUsed;
    const totalPlannedOutflow = m.plannedOutflow + loanFundedOutflow;
    const totalActualOutflow =
      m.actualOutflow !== null ? m.actualOutflow + loanFundedOutflow : null;

    plannedCumulative += plannedNet;
    forecastCumulative += effectiveForecastNet;

    if (i === 0) {
      runningLoanEscrow = initialCashReserve;
      runningAvailableCash = hasProjectDebt
        ? initialCashReserve + (effectiveForecastNet - plannedNet)
        : forecastCumulative;
    } else {
      runningLoanEscrow = Math.max(0, runningLoanEscrow - escrowUsed);
      runningAvailableCash += effectiveForecastNet - escrowUsed;
    }

    let actualCumulative: number | null = null;
    if (i <= lastExecutedIndex) {
      actualCumulativeRunning += actualNet ?? plannedNet;
      actualCumulative = actualCumulativeRunning;
    }

    if (p.isCapex || p.periodIndex === 0) {
      if (i === 0) {
        capexPlanned += Math.max(0, totalPlannedOutflow);
        if (m.isExecuted) {
          capexActual += Math.max(
            0,
            totalActualOutflow ?? totalPlannedOutflow
          );
        }
      } else {
        const debtRow = activeDebtSched?.rows[i - 1];
        const devDeliveryPayoff =
          project.templateType === "real_estate_dev" &&
          i === periodMeta.length - 1 &&
          activeDebtSched
            ? activeDebtSched.remainingBalanceAtHorizon
            : 0;
        const periodDebtService = (debtRow?.payment ?? 0) + devDeliveryPayoff;

        let periodCapexPlanned = Math.max(
          0,
          totalPlannedOutflow - periodDebtService
        );
        let periodCapexActual = Math.max(
          0,
          (totalActualOutflow ?? totalPlannedOutflow) - periodDebtService
        );

        if (project.templateType === "real_estate_dev") {
          const commRate =
            Math.max(
              0,
              Math.min(
                50,
                Number(project.templateParams.commercialExpensePercent ?? 4)
              )
            ) / 100;
          periodCapexPlanned = Math.max(
            0,
            periodCapexPlanned - Math.max(0, m.plannedInflow * commRate)
          );
          periodCapexActual = Math.max(
            0,
            periodCapexActual -
              Math.max(0, (m.actualInflow ?? m.plannedInflow) * commRate)
          );
        } else if (project.templateType === "fix_and_flip") {
          const holdingCost = Math.max(
            0,
            Number(project.templateParams.monthlyHoldingCosts ?? 0)
          );
          periodCapexPlanned = Math.max(0, periodCapexPlanned - holdingCost);
          periodCapexActual = Math.max(0, periodCapexActual - holdingCost);
        }

        capexPlanned += periodCapexPlanned;
        if (m.isExecuted) {
          capexActual += periodCapexActual;
        }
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
    baselineTotalOutflow += m.plannedOutflow + baselineTax;
    baselineTotalProjectOutflow += totalPlannedOutflow + baselineTax;
    forecastTotalInflow += m.effectiveInflow;
    forecastTotalOutflow += m.effectiveOutflow + periodTax;
    forecastTotalProjectOutflow +=
      (totalActualOutflow ?? totalPlannedOutflow) + periodTax;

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
      loanFundedOutflow,
      totalPlannedOutflow,
      totalActualOutflow,
      effectiveForecastNet,
      estimatedTax: periodTax,
      plannedCumulative,
      actualCumulative,
      forecastCumulative,
      loanDisbursement: loanDisb,
      escrowCapexUsed: escrowUsed,
      remainingLoanEscrow: runningLoanEscrow,
      availableCashBalance: runningAvailableCash,
      varianceAmount,
      variancePct,
      notes: p.notes,
    });
  }

  if (capexPlanned <= EPSILON) {
    capexPlanned = evaluatedPeriods.reduce(
      (sum, ep) => sum + Math.max(0, ep.totalPlannedOutflow - ep.plannedInflow),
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

  // MIRR (TIRM) using loan rate (when financed) or WACC as finance rate, and WACC as reinvest rate
  const financeAnnualPct =
    project.debtAmount && project.debtAmount > 0 && project.loanRateAnnual
      ? project.loanRateAnnual
      : project.discountRateAnnual;
  const monthlyFinanceRate = annualPercentToMonthlyRate(financeAnnualPct);

  const baselineMIRRMonthly = calculateMIRR(
    baselineSeries,
    monthlyFinanceRate,
    monthlyDiscountRate
  );
  const baselineMIRRAnnual =
    baselineMIRRMonthly !== null
      ? monthlyToAnnualRate(baselineMIRRMonthly)
      : null;

  const forecastMIRRMonthly = calculateMIRR(
    forecastSeries,
    monthlyFinanceRate,
    monthlyDiscountRate
  );
  const forecastMIRRAnnual =
    forecastMIRRMonthly !== null
      ? monthlyToAnnualRate(forecastMIRRMonthly)
      : null;

  const hasMultipleSignChanges = countSignChanges(forecastSeries) > 1;

  // Unlevered Economic Return & Banking DSCR when debt is present
  let unleveredIRRAnnual: number | null = null;
  let unleveredNPV: number | null = null;
  let dscrMin: number | null = null;
  let dscrAvg: number | null = null;

  if (project.debtAmount && project.debtAmount > EPSILON && activeDebtSched) {
    const hasResidualExitDeductingDebt =
      (project.templateType === "rental_property" ||
        project.templateType === "short_term_rental") &&
      Number(project.templateParams.includeExitSale ?? 1) === 1;
    const isRealEstateDev = project.templateType === "real_estate_dev";
    const m0DebtUsed = Math.max(0, project.debtAmount - totalEscrowCapex);

    const unleveredRaw = rawForecastSeries.map((cf, idx) => {
      if (idx === 0) {
        return cf - m0DebtUsed;
      }
      const debtRow = activeDebtSched.rows[idx - 1];
      const payment = debtRow ? debtRow.payment : 0;
      const escrowUsed = evaluatedPeriods[idx]?.escrowCapexUsed ?? 0;
      let adjusted = cf + payment - escrowUsed;
      if (
        idx === rawForecastSeries.length - 1 &&
        (isRealEstateDev || hasResidualExitDeductingDebt)
      ) {
        // Exit sale or delivery payoff deducted remaining debt; add it back for unlevered comparison
        adjusted += activeDebtSched.remainingBalanceAtHorizon;
      }
      return adjusted;
    });

    const unlevFinal = isAfterTax
      ? applyLossCarryforwardTax(unleveredRaw, taxRate).afterTaxFlows
      : unleveredRaw;
    unleveredNPV = calculateNPV(unlevFinal, monthlyDiscountRate);
    const uIrrM = calculateIRR(unlevFinal);
    unleveredIRRAnnual = uIrrM !== null ? monthlyToAnnualRate(uIrrM) : null;

    // DSCR = Operating EBITDA / Debt Service across operating (non-capex, non-exit) months
    // Fix & Flip uses a bullet bridge loan repaid at property sale rather than monthly operating cash flow
    if (project.templateType !== "fix_and_flip") {
      const dscrValues: number[] = [];
      const lastOpIdx = hasResidualExitDeductingDebt
        ? rawForecastSeries.length - 2
        : rawForecastSeries.length - 1;
      for (let idx = 1; idx <= Math.max(1, lastOpIdx); idx++) {
        const periodInfo = evaluatedPeriods[idx];
        if (periodInfo?.isCapex) continue;
        const debtRow = activeDebtSched.rows[idx - 1];
        if (!debtRow || debtRow.payment <= EPSILON) continue;
        const ebitdaPeriod = rawForecastSeries[idx] + debtRow.payment;
        dscrValues.push(ebitdaPeriod / debtRow.payment);
      }
      if (dscrValues.length > 0) {
        dscrMin = Math.min(...dscrValues);
        dscrAvg =
          dscrValues.reduce((sum, v) => sum + v, 0) / dscrValues.length;
      }
    }
  }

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

  if (
    project.templateType === "rental_property" ||
    project.templateType === "short_term_rental"
  ) {
    const operatingPeriods = evaluatedPeriods.filter((p) => p.periodIndex > 0);
    const hasExitBalloon =
      Number(project.templateParams.includeExitSale ?? 1) === 1;
    const sampleCount = Math.min(
      12,
      Math.max(
        1,
        operatingPeriods.length -
          (hasExitBalloon && operatingPeriods.length <= 12 && operatingPeriods.length > 1
            ? 1
            : 0)
      )
    );
    const sampleMonths = operatingPeriods.slice(0, sampleCount);
    if (sampleMonths.length > 0) {
      const avgMonthlyPreTaxCashflow =
        sampleMonths.reduce(
          (s, p) => s + p.effectiveForecastNet + p.estimatedTax,
          0
        ) / sampleMonths.length;
      const avgSampleDebtPayment = activeDebtSched
        ? sampleMonths.reduce(
            (s, p) => s + (activeDebtSched.rows[p.periodIndex - 1]?.payment ?? 0),
            0
          ) / sampleMonths.length
        : Number(project.templateParams.monthlyDebtService ?? 0);

      noiAnnual = (avgMonthlyPreTaxCashflow + avgSampleDebtPayment) * 12;
      const annualPreTaxCashflow = avgMonthlyPreTaxCashflow * 12;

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
  } else if (
    project.templateType === "real_estate_dev" ||
    project.templateType === "fix_and_flip"
  ) {
    const propertyVal = project.propertyValue ?? capexPlanned;
    const equityVal = project.equityInvested ?? capexPlanned;
    if (project.debtAmount && project.debtAmount > 0 && propertyVal > 0) {
      ltv = calculateLTV(project.debtAmount, propertyVal);
    }
    const forecastTotalNet = forecastTotalInflow - forecastTotalOutflow;
    const annualizedNet = (forecastTotalNet / operatingMonths) * 12;
    cashOnCash = calculateCashOnCash(annualizedNet, equityVal);
  } else if (project.debtAmount && project.debtAmount > 0 && project.propertyValue) {
    ltv = calculateLTV(project.debtAmount, project.propertyValue);
  }

  const commercialVarPct = Math.max(
    0,
    Math.min(80, project.commercialVariableCostPercent ?? 0)
  );
  const effectiveMarginRatio =
    project.productMix && project.productMix.length > 0
      ? Math.max(
          0.01,
          calculateProductMixSummary(project.productMix).weightedMarginRatio -
            commercialVarPct / 100
        )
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
    baselineTotalProjectOutflow,
    baselineTotalNet: baselineTotalInflow - baselineTotalOutflow,
    forecastTotalInflow,
    forecastTotalOutflow,
    forecastTotalProjectOutflow,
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
    baselineMIRRAnnual,
    forecastMIRRAnnual,
    hasMultipleSignChanges,

    unleveredIRRAnnual,
    unleveredNPV,
    dscrMin,
    dscrAvg,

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
 * 4-Level Monthly Break-Even Engine + Safety Margins + Crossover Curve:
 * 1. PE Operativo (EBITDA = 0)
 * 2. PE Contable (EBIT / Utilidad = 0, incl. depreciación e intereses)
 * 3. PE Caja y Deuda (FCFE = 0, incl. cuota bancaria + impuestos)
 * 4. PE Inversión (VAN = 0 via 44-iteration bisection)
 */
export function calculateFourLevelBreakEven(
  project: InvestmentProject,
  evaluation?: ProjectEvaluation
): FourLevelBreakEven {
  const ev = evaluation ?? evaluateProject(project);
  const operatingPeriods = ev.periods.filter((p) => p.periodIndex > 0);
  // Exclude terminal exit balloon when estimating steady-state monthly sales
  const steadyPeriods =
    operatingPeriods.length > 2
      ? operatingPeriods.slice(0, operatingPeriods.length - 1)
      : operatingPeriods;

  const currentMonthlySales =
    steadyPeriods.length > 0
      ? steadyPeriods.reduce(
          (s, p) => s + (p.actualInflow ?? p.plannedInflow),
          0
        ) / steadyPeriods.length
      : 0;

  const commercialVarPct = Math.max(
    0,
    Math.min(80, project.commercialVariableCostPercent ?? 0)
  );
  const cmRatio =
    project.productMix && project.productMix.length > 0
      ? Math.max(
          0.01,
          calculateProductMixSummary(project.productMix).weightedMarginRatio -
            commercialVarPct / 100
        )
      : project.variableMarginRatio && project.variableMarginRatio > 0
        ? project.variableMarginRatio
        : 0.65;

  // Debt service breakdown
  const operatingMonths = Math.max(1, ev.periods.length - 1);
  const debtSched =
    project.debtAmount && project.debtAmount > 0
      ? calculateDebtAmortization(
          project.debtAmount,
          project.loanRateAnnual ?? Number(project.templateParams.annualLoanRate ?? 7.5),
          project.loanTermMonths ?? Number(project.templateParams.loanTermMonths ?? 180),
          operatingMonths,
          project.loanGraceMonths ?? Number(project.templateParams.loanGraceMonths ?? 0)
        )
      : null;

  const refDebtRow =
    debtSched && debtSched.rows.length > 0
      ? debtSched.rows[Math.min(debtSched.graceMonths, debtSched.rows.length - 1)]
      : null;
  const monthlyInterest = refDebtRow?.interest ?? 0;
  const monthlyPrincipal = refDebtRow?.principal ?? 0;
  const monthlyDebtService = refDebtRow?.payment ?? 0;

  // Fixed monthly OPEX excluding debt service
  const rawFixed = project.fixedMonthlyCosts ?? 0;
  const explicitTemplateOpex =
    typeof project.templateParams.fixedMonthlyOpex === "number"
      ? project.templateParams.fixedMonthlyOpex
      : typeof project.templateParams.monthlyOpex === "number"
        ? project.templateParams.monthlyOpex
        : typeof project.templateParams.monthlyFixedOpex === "number"
          ? project.templateParams.monthlyFixedOpex
          : null;

  const fixedMonthlyOpex = Math.max(
    0,
    rawFixed > 0
      ? explicitTemplateOpex !== null &&
        Math.abs(rawFixed - (explicitTemplateOpex + monthlyDebtService)) < 2
        ? explicitTemplateOpex
        : rawFixed
      : steadyPeriods.length > 0
        ? Math.max(
            0,
            steadyPeriods.reduce(
              (s, p) => s + (p.actualOutflow ?? p.plannedOutflow),
              0
            ) /
              steadyPeriods.length -
              currentMonthlySales * (1 - cmRatio) -
              monthlyDebtService
          )
        : 0
  );

  // Straight-line depreciation estimate (10y / 120m on CAPEX when applicable)
  const monthlyDepreciation =
    project.templateType === "operating_business" ||
    project.templateType === "rental_property" ||
    project.templateType === "short_term_rental"
      ? ev.capexPlanned / 120
      : 0;

  const taxRate = project.applyIncomeTax ? project.taxRateReference / 100 : 0;

  const peOperativo = cmRatio > EPSILON ? fixedMonthlyOpex / cmRatio : null;
  const peContable =
    cmRatio > EPSILON
      ? (fixedMonthlyOpex + monthlyDepreciation + monthlyInterest) / cmRatio
      : null;

  // PE Caja y Deuda: monthly sales v where FCFE(v) = 0
  let peCajaDeuda: number | null = null;
  if (cmRatio > EPSILON) {
    const fcfeAt = (v: number): number => {
      const ebitda = v * cmRatio - fixedMonthlyOpex;
      const ebt = ebitda - monthlyDepreciation - monthlyInterest;
      const tax = Math.max(0, ebt * taxRate);
      return ebt - tax + monthlyDepreciation - monthlyPrincipal;
    };
    let lo = 0;
    let hi = Math.max(
      currentMonthlySales * 10,
      ((fixedMonthlyOpex + monthlyDebtService + 1000) / cmRatio) * 3,
      10000
    );
    if (fcfeAt(lo) >= 0) {
      peCajaDeuda = 0;
    } else if (fcfeAt(hi) >= 0) {
      for (let i = 0; i < 44; i++) {
        const mid = (lo + hi) / 2;
        if (fcfeAt(mid) >= 0) hi = mid;
        else lo = mid;
      }
      peCajaDeuda = (lo + hi) / 2;
    }
  }

  // PE Inversión (VAN = 0): scale all open operating inflows via bisection until NPV === 0
  let peInversion: number | null = null;
  if (currentMonthlySales > EPSILON && cmRatio > EPSILON) {
    const rMonthly = annualPercentToMonthlyRate(project.discountRateAnnual);
    const varCostRatio = 1 - cmRatio;
    const isFixedRevenue =
      project.templateType === "financial_investment" ||
      project.templateType === "real_estate_dev" ||
      project.templateType === "fix_and_flip";

    const npvAtMonthlySales = (targetSales: number): number => {
      const scale = targetSales / currentMonthlySales;
      const raw = ev.periods.map((p) => {
        if (p.periodIndex === 0) return p.plannedInflow - p.plannedOutflow;
        const baseIn = p.actualInflow ?? p.plannedInflow;
        const baseOut = p.actualOutflow ?? p.plannedOutflow;
        const scaledIn = baseIn * scale;
        const scaledOut = isFixedRevenue
          ? baseOut
          : Math.max(
              0,
              baseOut + (scaledIn - baseIn) * varCostRatio
            );
        return scaledIn - scaledOut;
      });
      const finalSeries = project.applyIncomeTax
        ? applyLossCarryforwardTax(raw, project.taxRateReference).afterTaxFlows
        : raw;
      return calculateNPV(finalSeries, rMonthly);
    };

    let lo = 0;
    let hi = Math.max(currentMonthlySales * 8, 10000);
    if (npvAtMonthlySales(lo) >= 0) {
      peInversion = 0;
    } else {
      if (npvAtMonthlySales(hi) < 0) hi *= 5;
      if (npvAtMonthlySales(hi) >= 0) {
        for (let i = 0; i < 44; i++) {
          const mid = (lo + hi) / 2;
          if (npvAtMonthlySales(mid) >= 0) hi = mid;
          else lo = mid;
        }
        peInversion = (lo + hi) / 2;
      }
    }
  }

  const safetyPct = (pe: number | null): number | null => {
    if (pe === null || currentMonthlySales <= EPSILON) return null;
    return ((currentMonthlySales - pe) / currentMonthlySales) * 100;
  };

  const scaleMax = Math.max(
    currentMonthlySales * 1.45,
    (peOperativo ?? 0) * 1.3,
    (peCajaDeuda ?? 0) * 1.25,
    (peInversion ?? 0) * 1.2,
    1000
  );

  const steps = 12;
  const curve: FourLevelBreakEvenPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const v = (scaleMax / steps) * i;
    const varCost = v * (1 - cmRatio);
    const costosOperativos = varCost + fixedMonthlyOpex;
    const ebitda = v * cmRatio - fixedMonthlyOpex;
    const ebt = ebitda - monthlyDepreciation - monthlyInterest;
    const tax = Math.max(0, ebt * taxRate);
    const salidasTotales =
      varCost + fixedMonthlyOpex + monthlyInterest + monthlyPrincipal + tax;

    curve.push({
      sales: Math.round(v * 100) / 100,
      ingresos: Math.round(v * 100) / 100,
      costosOperativos: Math.round(costosOperativos * 100) / 100,
      salidasTotales: Math.round(salidasTotales * 100) / 100,
    });
  }

  return {
    currentMonthlySales,
    contributionMarginRatio: cmRatio,
    fixedMonthlyOpex,
    monthlyDepreciation,
    monthlyInterest,
    monthlyPrincipal,
    monthlyDebtService,
    peOperativo,
    peContable,
    peCajaDeuda,
    peInversion,
    safetyOperativoPct: safetyPct(peOperativo),
    safetyContablePct: safetyPct(peContable),
    safetyCajaPct: safetyPct(peCajaDeuda),
    safetyInversionPct: safetyPct(peInversion),
    scaleMax,
    curve,
  };
}

/**
 * Compares cumulative wealth of investing equity in this project vs. putting
 * every negative cash call into a passive benchmark (e.g. S&P 500 / Treasuries at 6.5%/yr).
 */
export function calculateAlternativeBenchmark(
  project: InvestmentProject,
  evaluation?: ProjectEvaluation
): BenchmarkComparison {
  const ev = evaluation ?? evaluateProject(project);
  const benchmarkRateAnnual = project.benchmarkRateAnnual ?? 6.5;
  const rBenchMonthly = annualPercentToMonthlyRate(benchmarkRateAnnual);

  let benchmarkBalance = 0;
  let totalEquityPutIn = 0;
  let projectWealthCompounded = 0;
  const series: BenchmarkSeriesPoint[] = [];

  for (const p of ev.periods) {
    const cf = p.effectiveForecastNet;
    if (p.periodIndex > 0) {
      benchmarkBalance *= 1 + rBenchMonthly;
      projectWealthCompounded *= 1 + rBenchMonthly;
    }
    if (cf < 0) {
      const contribution = Math.abs(cf);
      benchmarkBalance += contribution;
      totalEquityPutIn += contribution;
    } else {
      projectWealthCompounded += cf;
    }

    // Fair apples-to-apples terminal wealth comparison:
    // Both equity calls (benchmark) and received project distributions compound at the passive rate.
    const projectWealth = projectWealthCompounded;
    const benchmarkWealth = benchmarkBalance;

    series.push({
      periodIndex: p.periodIndex,
      label: `M${p.periodIndex}`,
      projectCumulativeWealth: projectWealth,
      benchmarkCumulativeWealth: benchmarkWealth,
      advantage: projectWealth - benchmarkWealth,
    });
  }

  const last = series[series.length - 1];
  const projectFinalWealth = last ? last.projectCumulativeWealth : 0;
  const benchmarkFinalWealth = last
    ? last.benchmarkCumulativeWealth
    : totalEquityPutIn;
  const netAdvantage = projectFinalWealth - benchmarkFinalWealth;

  return {
    benchmarkRateAnnual,
    projectFinalWealth,
    benchmarkFinalWealth,
    netAdvantage,
    outperformsBenchmark: netAdvantage >= 0,
    series,
  };
}

/**
 * Ranks the marginal levers that move project NPV the most (+10% inflows,
 * -10% outflows, -1pp WACC, +1 month faster collection / efficiency).
 */
export function calculateImpactLevers(
  project: InvestmentProject,
  evaluation?: ProjectEvaluation
): ImpactLever[] {
  const baseEv = evaluation ?? evaluateProject(project);
  const rMonthly = annualPercentToMonthlyRate(project.discountRateAnnual);

  const evalCustom = (
    inDelta: number,
    outDelta: number,
    waccDeltaPct = 0
  ): { npv: number; irrAnnual: number | null } => {
    const series = buildStressedSeries(project, inDelta, outDelta);
    const rate = annualPercentToMonthlyRate(
      Math.max(0.5, project.discountRateAnnual + waccDeltaPct)
    );
    const npv = calculateNPV(series, rate);
    const irrM = calculateIRR(series);
    return {
      npv,
      irrAnnual: irrM !== null ? monthlyToAnnualRate(irrM) : null,
    };
  };

  const candidates = [
    {
      id: "inflows-up-10",
      label: "Aumentar Ingresos / Ventas +10%",
      changeDescription: "+10% en ingresos de períodos abiertos",
      ...evalCustom(10, 0, 0),
    },
    {
      id: "outflows-down-10",
      label: "Reducir Costos y Egresos -10%",
      changeDescription: "-10% en costos/egresos de períodos abiertos",
      ...evalCustom(0, -10, 0),
    },
    {
      id: "wacc-down-1",
      label: "Bajar Tasa de Descuento -1,0 pp",
      changeDescription: `WACC de ${project.discountRateAnnual}% a ${Math.max(0.5, project.discountRateAnnual - 1).toFixed(1)}%`,
      ...evalCustom(0, 0, -1),
    },
    {
      id: "inflows-down-10",
      label: "Riesgo: Caída de Ingresos -10%",
      changeDescription: "Estrés comercial en períodos abiertos",
      ...evalCustom(-10, 0, 0),
    },
  ];

  // Use baseEv.forecastNPV (at exact base rMonthly) for clean delta
  const baseNpv = calculateNPV(
    evSeriesFromEvaluation(baseEv),
    rMonthly
  );

  return candidates
    .map((c) => ({
      id: c.id,
      label: c.label,
      changeDescription: c.changeDescription,
      npvDelta: c.npv - baseNpv,
      newNPV: c.npv,
      newIRRAnnual: c.irrAnnual,
      irrDeltaPts:
        c.irrAnnual !== null && baseEv.forecastIRRAnnual !== null
          ? c.irrAnnual - baseEv.forecastIRRAnnual
          : null,
    }))
    .toSorted((a, b) => Math.abs(b.npvDelta) - Math.abs(a.npvDelta));
}

function evSeriesFromEvaluation(ev: ProjectEvaluation): number[] {
  return ev.periods.map((p) => p.effectiveForecastNet);
}

/**
 * Computes conserved Sankey money flows for a chosen temporal slice
 * (Month 0 Startup, Year 1, Regime Year 2, or Total Horizon).
 * Sources its cost breakdown directly from calculateDetailedFinancialProjection
 * so Sankey and the Detailed Financial Projection reconcile 100% to the cent.
 */
export function calculateSankeyFlows(
  project: InvestmentProject,
  evaluation: ProjectEvaluation,
  cut: SankeyCutKey
): SankeyFlowData {
  const projection = calculateDetailedFinancialProjection(project, evaluation);
  const rows = projection.monthlyRows;

  let slice: FinancialStatementPeriodRow[];
  let cutLabel: string;

  if (cut === "m0") {
    slice = rows.filter((r) => r.periodStart === 0);
    cutLabel = "Arranque — Inversión Inicial (Mes 0)";
  } else if (cut === "y1") {
    slice = rows.filter((r) => r.periodStart >= 1 && r.periodStart <= 12);
    cutLabel = "Año 1 (Meses 1–12)";
  } else if (cut === "regime") {
    const y2 = rows.filter((r) => r.periodStart >= 13 && r.periodStart <= 24);
    slice =
      y2.length > 0
        ? y2
        : rows.filter((r) => r.periodStart >= 1 && r.periodStart <= 12);
    cutLabel =
      y2.length > 0
        ? "Año 2 — Operación en Régimen (Meses 13–24)"
        : "Período Operativo (Meses 1–12)";
  } else {
    slice = rows;
    cutLabel = `Horizonte Completo (${rows.length} períodos)`;
  }

  let totalInflow = 0;
  let totalLoanDisb = 0;
  let totalEscrowUsed = 0;
  let totalCapexOut = 0;
  let varCostShare = 0;
  let fixedShare = 0;
  let debtServiceSlice = 0;
  let totalTax = 0;

  for (const r of slice) {
    totalInflow += r.revenue;
    totalLoanDisb += r.loanDisbursement;
    totalCapexOut += r.capex;
    varCostShare += r.variableCosts + r.commercialVariableCosts;
    fixedShare += r.fixedOpex;
    debtServiceSlice += r.debtInterest + r.debtPrincipal;
    totalTax += r.incomeTax;
    const evalPeriod = evaluation.periods.find(
      (ep) => ep.periodIndex === r.periodStart
    );
    if (evalPeriod && r.periodStart > 0) {
      totalEscrowUsed += evalPeriod.escrowCapexUsed;
    }
  }

  const totalOutflow =
    totalCapexOut + varCostShare + fixedShare + debtServiceSlice + totalTax;
  const financingInSlice = cut === "total" ? totalLoanDisb : totalEscrowUsed;
  const netFlow = totalInflow + financingInSlice - totalOutflow;

  // Build Sources (always positive amounts summing to totalPool)
  const sources: SankeyItem[] = [];
  if (cut === "m0") {
    const m0Eval = evaluation.periods[0];
    const debt = totalLoanDisb;
    const equity = Math.max(0, -(m0Eval?.effectiveForecastNet ?? 0));
    if (equity > EPSILON) {
      sources.push({
        id: "src-equity",
        label: "Capital Propio (Equity)",
        amount: equity,
        sharePct: 0,
        tone: "inflow",
        description: "Aporte directo de capital propio en el arranque",
      });
    }
    if (debt > EPSILON) {
      sources.push({
        id: "src-debt",
        label: "Financiamiento Bancario",
        amount: debt,
        sharePct: 0,
        tone: "finance",
        description: "Desembolso total de préstamo bancario en Mes 0",
      });
    }
  } else {
    if (totalInflow > EPSILON) {
      sources.push({
        id: "src-revenue",
        label: "Ingresos / Cobros del Período",
        amount: totalInflow,
        sharePct: 0,
        tone: "inflow",
        description: "Ventas, alquileres, preventas o rescates cobrados",
      });
    }
    if (cut === "total" && totalLoanDisb > EPSILON) {
      sources.push({
        id: "src-debt",
        label: "Desembolso de Préstamo",
        amount: totalLoanDisb,
        sharePct: 0,
        tone: "finance",
        description: "Financiamiento bancario ingresado a la caja del proyecto",
      });
    } else if (cut !== "total" && totalEscrowUsed > EPSILON) {
      sources.push({
        id: "src-escrow",
        label: "Caja del Préstamo (Efectivo Disp.)",
        amount: totalEscrowUsed,
        sharePct: 0,
        tone: "finance",
        description: "Efectivo disponible del préstamo aplicado a obra/CAPEX",
      });
    }
    if (netFlow < -EPSILON) {
      sources.push({
        id: "src-cashcall",
        label: "Aporte de Capital (Cash Call)",
        amount: Math.abs(netFlow),
        sharePct: 0,
        tone: "finance",
        description: "Capital requerido para cubrir el déficit del corte",
      });
    }
  }

  const totalSourcePool = sources.reduce((s, item) => s + item.amount, 0);
  for (const s of sources) {
    s.sharePct = totalSourcePool > EPSILON ? (s.amount / totalSourcePool) * 100 : 0;
  }

  // Build Uses (conserved against totalSourcePool)
  const uses: SankeyItem[] = [];
  if (cut === "m0") {
    const m0Row = slice[0];
    const m0Capex = m0Row?.capex ?? totalCapexOut;
    const m0Reserve = Math.max(0, totalSourcePool - m0Capex);
    if (m0Capex > EPSILON) {
      uses.push({
        id: "use-capex",
        label: "Inversión Inicial (CAPEX / Activos)",
        amount: m0Capex,
        sharePct: 0,
        tone: "cost",
        description: "Compra de activo, terreno o equipamiento en Mes 0",
      });
    }
    if (m0Reserve > EPSILON) {
      uses.push({
        id: "use-cash-reserve",
        label: "Efectivo Disponible en Caja",
        amount: m0Reserve,
        sharePct: 0,
        tone: "positive",
        description: "Sobrante líquido del préstamo disponible para obra / operación",
      });
    }
  } else {
    if (totalCapexOut > EPSILON) {
      uses.push({
        id: "use-capex",
        label: "Desembolsos CAPEX / Obra",
        amount: totalCapexOut,
        sharePct: 0,
        tone: "cost",
        description: "Inversiones de capital y certificados de obra",
      });
    }
    if (varCostShare > EPSILON) {
      uses.push({
        id: "use-varcost",
        label: "Costo Variable / Comercial",
        amount: varCostShare,
        sharePct: 0,
        tone: "cost",
        description: "Costo de mercadería vendida, comisiones y gastos variables",
      });
    }
    if (fixedShare > EPSILON) {
      uses.push({
        id: "use-opex",
        label: "Gastos Fijos (OPEX)",
        amount: fixedShare,
        sharePct: 0,
        tone: "cost",
        description: "Mantenimiento, nómina, administración y gastos fijos",
      });
    }
    if (debtServiceSlice > EPSILON) {
      uses.push({
        id: "use-debt",
        label: "Servicio de Deuda (Cuotas)",
        amount: debtServiceSlice,
        sharePct: 0,
        tone: "finance",
        description: "Intereses y amortización de capital bancario",
      });
    }
    if (totalTax > EPSILON) {
      uses.push({
        id: "use-tax",
        label: "Impuesto a la Renta",
        amount: totalTax,
        sharePct: 0,
        tone: "tax",
        description: "Impuesto estimado tras compensación de pérdidas",
      });
    }
    if (netFlow > EPSILON) {
      uses.push({
        id: "use-fcf",
        label: "Flujo Libre Disponible (Socios)",
        amount: netFlow,
        sharePct: 0,
        tone: "positive",
        description: "Excedente neto disponible para distribución o reinversión",
      });
    }
  }

  const totalUsePool = uses.reduce((s, item) => s + item.amount, 0);
  for (const u of uses) {
    u.sharePct = totalUsePool > EPSILON ? (u.amount / totalUsePool) * 100 : 0;
  }

  return {
    cut,
    cutLabel,
    totalInflow,
    totalOutflow,
    netFlow,
    sources,
    uses,
  };
}

function buildStressedSeries(
  project: InvestmentProject,
  inflowDeltaPct: number,
  outflowDeltaPct: number
): number[] {
  const sorted = project.periods.toSorted(
    (a, b) => a.periodIndex - b.periodIndex
  );
  const inMult = 1 + inflowDeltaPct / 100;
  const outMult = 1 + outflowDeltaPct / 100;

  const raw = sorted.map((p) => {
    const isClosed = p.status === "closed";
    const hasActuals = p.actualInflow !== null || p.actualOutflow !== null;
    if (isClosed) {
      return (
        (p.actualInflow ?? p.plannedInflow) -
        (p.actualOutflow ?? p.plannedOutflow)
      );
    }
    const baseIn = hasActuals
      ? (p.actualInflow ?? p.plannedInflow)
      : p.plannedInflow;
    const baseOut = hasActuals
      ? (p.actualOutflow ?? p.plannedOutflow)
      : p.plannedOutflow;
    return baseIn * inMult - baseOut * outMult;
  });

  if (project.applyIncomeTax) {
    return applyLossCarryforwardTax(raw, project.taxRateReference).afterTaxFlows;
  }
  return raw;
}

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

function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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

export function runMonteCarloSimulation(
  project: InvestmentProject,
  config: MonteCarloConfig
): MonteCarloResult {
  const iterations = Math.max(100, Math.min(5000, Math.round(config.iterations)));
  const inflowSigma = Math.max(0, config.inflowVolatilityPct) / 100;
  const outflowSigma = Math.max(0, config.outflowVolatilityPct) / 100;
  const maxDelay = Math.max(0, Math.min(6, Math.round(config.maxDelayMonths)));
  const rng = createSeededRng(config.seed ?? 20260701);

  const sorted = project.periods.toSorted(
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
    const macroInflowShock = sampleStandardNormal(rng) * inflowSigma;
    const macroOutflowShock = sampleStandardNormal(rng) * outflowSigma;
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

        const inFactor = Math.max(
          0.15,
          1 + macroInflowShock + sampleStandardNormal(rng) * inflowSigma * 0.25
        );
        const outFactor = Math.max(
          0.5,
          1 +
            macroOutflowShock +
            sampleStandardNormal(rng) * outflowSigma * 0.25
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
      irrs.length > 0
        ? (beatsWaccCount / irrs.length) * 100
        : (positiveNpvCount / iterations) * 100,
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

    if (period.periodIndex > 0 && config.mode === "waterfall") {
      for (let i = 0; i < numPartners; i++) {
        if (unreturnedCapital[i] > EPSILON) {
          accruedPref[i] += unreturnedCapital[i] * monthlyPrefRate;
        }
      }
    }

    if (cf < -EPSILON) {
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

        if (remaining > EPSILON) {
          const promotePool = remaining * promoteRatio;
          const commonPool = remaining - promotePool;
          for (let i = 0; i < numPartners; i++) {
            dist[i] +=
              commonPool * weights[i] + promotePool * gpShareOfPromote(i);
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

function addMonthsToStartDate(
  startDate: string,
  offset: number
): {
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
    maxCashShortfall:
      lowestTreasuryBalance < 0 ? Math.abs(lowestTreasuryBalance) : 0,
    totalCashCalls,
    totalSurplusDistributions,
    endingTreasuryBalance: treasuryBalance,
    months,
  };
}

/**
 * Generates an institutional Detailed Financial Projection (P&L + Cash Flow Statement)
 * broken down both monthly (Mes 0..N) and aggregated annually (Año 0, Año 1..N) plus Totals.
 * Reconciles 100% with evaluation.periods[].effectiveForecastNet & forecastCumulative.
 */
export function calculateDetailedFinancialProjection(
  project: InvestmentProject,
  evaluation?: ProjectEvaluation
): DetailedFinancialProjection {
  const ev = evaluation ?? evaluateProject(project);
  const horizonMonths = Math.max(1, ev.periods.length - 1);

  const debtAmount = project.debtAmount ?? 0;
  const loanRate =
    project.loanRateAnnual ?? Number(project.templateParams.annualLoanRate ?? 7.5);
  const loanTerm =
    project.loanTermMonths ?? Number(project.templateParams.loanTermMonths ?? 180);
  const loanGrace =
    project.loanGraceMonths ?? Number(project.templateParams.loanGraceMonths ?? 0);

  const debtSchedule =
    debtAmount > 0
      ? calculateDebtAmortization(
          debtAmount,
          loanRate,
          loanTerm,
          horizonMonths,
          loanGrace
        )
      : null;

  // Determine variable cost ratio (0..1)
  let variableCostRatio = 0;
  if (project.productMix && project.productMix.length > 0) {
    variableCostRatio =
      calculateProductMixSummary(project.productMix).weightedVariableCostPercent /
      100;
  } else if (project.templateType === "rental_property") {
    // Vacancy already reduces effective rent inflow; rental outflows are fixed OPEX + debt
    variableCostRatio = 0;
  } else if (project.templateType === "short_term_rental") {
    variableCostRatio =
      Math.max(0, Math.min(90, Number(project.templateParams.platformFeePercent ?? 18))) /
      100;
  } else if (project.templateType === "real_estate_dev") {
    variableCostRatio =
      Math.max(
        0,
        Math.min(50, Number(project.templateParams.commercialExpensePercent ?? 4))
      ) / 100;
  } else if (
    project.variableMarginRatio !== undefined &&
    project.variableMarginRatio > 0 &&
    project.variableMarginRatio < 1
  ) {
    variableCostRatio = 1 - project.variableMarginRatio;
  }

  const commercialVarRatio =
    Math.max(
      0,
      Math.min(
        80,
        project.commercialVariableCostPercent ??
          Number(project.templateParams.commercialVariableCostPercent ?? 0)
      )
    ) / 100;

  // Straight-line depreciation reference for operating & real estate assets (10y = 120m)
  const monthlyDepreciationRef =
    project.templateType === "operating_business" ||
    project.templateType === "rental_property" ||
    project.templateType === "short_term_rental"
      ? ev.capexPlanned / 120
      : 0;

  const strHasExitSale =
    project.templateType === "short_term_rental" &&
    Number(project.templateParams.includeExitSale ?? 1) === 1;

  let hasVariableCosts = false;
  let hasCommercialVariableCosts = false;

  const monthlyRows: FinancialStatementPeriodRow[] = ev.periods.map((p, idx) => {
    const rawIn = p.actualInflow ?? p.plannedInflow;
    const rawOut = p.actualOutflow ?? p.plannedOutflow;
    const isInitial = p.periodIndex === 0;
    const debtRow =
      !isInitial && debtSchedule ? debtSchedule.rows[p.periodIndex - 1] : undefined;

    const debtInterest = debtRow?.interest ?? 0;
    const devDeliveryPayoff =
      project.templateType === "real_estate_dev" &&
      !isInitial &&
      idx === ev.periods.length - 1 &&
      debtSchedule
        ? debtSchedule.remainingBalanceAtHorizon
        : 0;
    const debtPrincipal = (debtRow?.principal ?? 0) + devDeliveryPayoff;
    const debtService = debtInterest + debtPrincipal;
    const incomeTax = p.estimatedTax;

    if (isInitial) {
      const loanDisb = p.loanDisbursement;
      const m0DebtSpent = p.loanFundedOutflow;
      const capex = Math.max(0, rawOut + m0DebtSpent);
      const revenue = rawIn;
      const fcfe = p.effectiveForecastNet;
      // Unlevered FCF reflects total upfront asset outlay (equity + loan portion spent at Month 0)
      const fcfProject = fcfe - m0DebtSpent;
      return {
        key: `m${p.periodIndex}`,
        label: p.label,
        shortLabel: "Mes 0",
        periodStart: 0,
        periodEnd: 0,
        revenue,
        variableCosts: 0,
        grossMargin: revenue,
        grossMarginPct: revenue > EPSILON ? 100 : null,
        commercialVariableCosts: 0,
        contributionMargin: revenue,
        contributionMarginPct: revenue > EPSILON ? 100 : null,
        fixedOpex: 0,
        ebitda: revenue,
        ebitdaMarginPct: revenue > EPSILON ? 100 : null,
        depreciation: 0,
        ebit: revenue,
        debtInterest: 0,
        incomeTax,
        netIncome: revenue - incomeTax,
        capex,
        loanDisbursement: loanDisb,
        debtPrincipal: 0,
        freeCashFlowProject: fcfProject,
        freeCashFlowEquity: fcfe,
        cumulativeCashFlow: p.forecastCumulative,
        remainingLoanEscrow: p.remainingLoanEscrow,
        availableCashBalance: p.availableCashBalance,
        dscr: null,
        hasActuals: p.hasActuals,
      };
    }

    const totalRealOutflow = Math.max(0, rawOut + p.escrowCapexUsed);
    const nonDebtOutflow = Math.max(0, rawOut - debtService);
    const nonDebtTotalOutflow = Math.max(0, totalRealOutflow - debtService);
    let capex = 0;
    let estimatedVarCost = 0;
    let estimatedCommercialVar = 0;
    let fixedOpex = 0;

    if (project.templateType === "real_estate_dev") {
      // Development outflows = commercial sales commissions (% of inflow) + construction CAPEX (equity + loan escrow)
      estimatedVarCost = Math.min(
        nonDebtTotalOutflow,
        Math.max(0, rawIn * variableCostRatio)
      );
      if (estimatedVarCost > EPSILON) hasVariableCosts = true;
      capex = Math.max(0, nonDebtTotalOutflow - estimatedVarCost);
      fixedOpex = 0;
    } else if (p.isCapex) {
      if (project.templateType === "fix_and_flip") {
        const holdingCost = Math.max(
          0,
          Number(project.templateParams.monthlyHoldingCosts ?? 0)
        );
        fixedOpex = Math.min(nonDebtTotalOutflow, holdingCost);
        capex = Math.max(0, nonDebtTotalOutflow - fixedOpex);
      } else {
        capex = nonDebtTotalOutflow;
      }
    } else {
      const isStrExitMonth = strHasExitSale && idx === ev.periods.length - 1;
      const operatingRevenueForVar =
        isStrExitMonth && idx > 1
          ? (ev.periods[idx - 1].actualInflow ?? ev.periods[idx - 1].plannedInflow)
          : rawIn;

      estimatedVarCost = Math.min(
        nonDebtOutflow,
        Math.max(0, operatingRevenueForVar * variableCostRatio)
      );
      if (estimatedVarCost > EPSILON) hasVariableCosts = true;

      const remainingAfterCogs = Math.max(0, nonDebtOutflow - estimatedVarCost);
      estimatedCommercialVar = Math.min(
        remainingAfterCogs,
        Math.max(0, operatingRevenueForVar * commercialVarRatio)
      );
      if (estimatedCommercialVar > EPSILON) hasCommercialVariableCosts = true;

      fixedOpex = Math.max(0, remainingAfterCogs - estimatedCommercialVar);
      capex = p.escrowCapexUsed;
    }

    const grossMargin = rawIn - estimatedVarCost;
    const contributionMargin = grossMargin - estimatedCommercialVar;
    const ebitda = contributionMargin - fixedOpex;
    const depreciation = monthlyDepreciationRef;
    const ebit = ebitda - depreciation;
    const netIncome = ebit - debtInterest - incomeTax;
    const fcfe = p.effectiveForecastNet;
    const fcfProject = fcfe + debtService - p.escrowCapexUsed;
    const dscr = debtService > EPSILON ? ebitda / debtService : null;

    return {
      key: `m${p.periodIndex}`,
      label: p.label,
      shortLabel: `M${p.periodIndex}`,
      periodStart: p.periodIndex,
      periodEnd: p.periodIndex,
      revenue: rawIn,
      variableCosts: estimatedVarCost,
      grossMargin,
      grossMarginPct: rawIn > EPSILON ? (grossMargin / rawIn) * 100 : null,
      commercialVariableCosts: estimatedCommercialVar,
      contributionMargin,
      contributionMarginPct:
        rawIn > EPSILON ? (contributionMargin / rawIn) * 100 : null,
      fixedOpex,
      ebitda,
      ebitdaMarginPct: rawIn > EPSILON ? (ebitda / rawIn) * 100 : null,
      depreciation,
      ebit,
      debtInterest,
      incomeTax,
      netIncome,
      capex,
      loanDisbursement: p.loanDisbursement,
      debtPrincipal,
      freeCashFlowProject: fcfProject,
      freeCashFlowEquity: fcfe,
      cumulativeCashFlow: p.forecastCumulative,
      remainingLoanEscrow: p.remainingLoanEscrow,
      availableCashBalance: p.availableCashBalance,
      dscr,
      hasActuals: p.hasActuals,
    };
  });

  const aggregateRows = (
    rows: FinancialStatementPeriodRow[],
    key: string,
    label: string,
    shortLabel: string
  ): FinancialStatementPeriodRow => {
    const sum = (fn: (r: FinancialStatementPeriodRow) => number) =>
      rows.reduce((acc, r) => acc + fn(r), 0);

    const revenue = sum((r) => r.revenue);
    const variableCosts = sum((r) => r.variableCosts);
    const grossMargin = revenue - variableCosts;
    const commercialVariableCosts = sum((r) => r.commercialVariableCosts);
    const contributionMargin = grossMargin - commercialVariableCosts;
    const fixedOpex = sum((r) => r.fixedOpex);
    const ebitda = contributionMargin - fixedOpex;
    const depreciation = sum((r) => r.depreciation);
    const ebit = ebitda - depreciation;
    const debtInterest = sum((r) => r.debtInterest);
    const incomeTax = sum((r) => r.incomeTax);
    const netIncome = ebit - debtInterest - incomeTax;
    const capex = sum((r) => r.capex);
    const loanDisbursement = sum((r) => r.loanDisbursement);
    const debtPrincipal = sum((r) => r.debtPrincipal);
    const freeCashFlowProject = sum((r) => r.freeCashFlowProject);
    const freeCashFlowEquity = sum((r) => r.freeCashFlowEquity);
    const cumulativeCashFlow =
      rows.length > 0 ? rows[rows.length - 1].cumulativeCashFlow : 0;
    const remainingLoanEscrow =
      rows.length > 0 ? rows[rows.length - 1].remainingLoanEscrow : 0;
    const availableCashBalance =
      rows.length > 0 ? rows[rows.length - 1].availableCashBalance : 0;
    const totalDebtService = debtInterest + debtPrincipal;
    const dscr = totalDebtService > EPSILON ? ebitda / totalDebtService : null;

    return {
      key,
      label,
      shortLabel,
      periodStart: rows[0]?.periodStart ?? 0,
      periodEnd: rows[rows.length - 1]?.periodEnd ?? 0,
      revenue,
      variableCosts,
      grossMargin,
      grossMarginPct: revenue > EPSILON ? (grossMargin / revenue) * 100 : null,
      commercialVariableCosts,
      contributionMargin,
      contributionMarginPct:
        revenue > EPSILON ? (contributionMargin / revenue) * 100 : null,
      fixedOpex,
      ebitda,
      ebitdaMarginPct: revenue > EPSILON ? (ebitda / revenue) * 100 : null,
      depreciation,
      ebit,
      debtInterest,
      incomeTax,
      netIncome,
      capex,
      loanDisbursement,
      debtPrincipal,
      freeCashFlowProject,
      freeCashFlowEquity,
      cumulativeCashFlow,
      remainingLoanEscrow,
      availableCashBalance,
      dscr,
      hasActuals: rows.some((r) => r.hasActuals),
    };
  };

  // Build Annual rows: Año 0 (Mes 0) + Año 1 (M1..M12), Año 2 (M13..M24), ...
  const annualRows: FinancialStatementPeriodRow[] = [];
  if (monthlyRows.length > 0) {
    annualRows.push(
      aggregateRows([monthlyRows[0]], "y0", "Año 0 (Inicial)", "Año 0")
    );
  }
  const operatingMonths = monthlyRows.slice(1);
  const totalYears = Math.ceil(operatingMonths.length / 12);
  for (let y = 0; y < totalYears; y++) {
    const slice = operatingMonths.slice(y * 12, (y + 1) * 12);
    if (slice.length === 0) continue;
    const mStart = slice[0].periodStart;
    const mEnd = slice[slice.length - 1].periodEnd;
    annualRows.push(
      aggregateRows(
        slice,
        `y${y + 1}`,
        `Año ${y + 1} (M${mStart}–M${mEnd})`,
        `Año ${y + 1}`
      )
    );
  }

  const totals = aggregateRows(
    monthlyRows,
    "total",
    "Total Horizonte",
    "Total"
  );

  const hasLoanEscrow =
    debtAmount > 0 && (monthlyRows[0]?.remainingLoanEscrow ?? 0) > EPSILON;

  return {
    monthlyRows,
    annualRows,
    totals,
    hasDebt: debtAmount > 0,
    hasLoanEscrow,
    hasVariableCosts,
    hasCommercialVariableCosts,
  };
}
