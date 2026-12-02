import type {
  CashflowPeriod,
  CurrencyCode,
  DisplayCurrencyMode,
  ExchangeRates,
  InvestmentProject,
  ProjectEvaluation,
} from "@/types/investcore";
import { DEFAULT_EXCHANGE_RATES, convertAmount } from "./currency";
import { buildSeedProjects } from "./seed-data";
import { getSupabaseClient, isSupabaseConfigured } from "./supabase";

const PROJECTS_STORAGE_KEY = "investcore:v1:projects";
const FX_RATES_STORAGE_KEY = "investcore:v1:exchange_rates";
const DISPLAY_CURRENCY_STORAGE_KEY = "investcore:v1:display_currency";

interface DbProjectRow {
  id: string;
  name: string;
  description: string;
  template_type: InvestmentProject["templateType"];
  country: InvestmentProject["country"];
  currency: InvestmentProject["currency"];
  start_date: string;
  discount_rate_annual: number;
  inflation_rate_annual: number | null;
  tax_rate_reference: number;
  vat_rate_reference: number;
  apply_income_tax?: boolean | null;
  equity_invested: number | null;
  property_value: number | null;
  debt_amount: number | null;
  loan_rate_annual?: number | null;
  loan_term_months?: number | null;
  fixed_monthly_costs: number | null;
  variable_margin_ratio: number | null;
  product_mix?: InvestmentProject["productMix"] | null;
  cap_table?: InvestmentProject["capTable"] | null;
  template_params: Record<string, number | string> | null;
  created_at: string;
  updated_at: string;
  cashflow_periods?: DbPeriodRow[];
}

interface DbPeriodRow {
  id: string;
  project_id: string;
  period_index: number;
  label: string;
  planned_inflow: number;
  planned_outflow: number;
  actual_inflow: number | null;
  actual_outflow: number | null;
  is_capex: boolean;
  status: CashflowPeriod["status"];
  notes: string;
}

function mapDbToProject(row: DbProjectRow): InvestmentProject {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? "",
    templateType: row.template_type,
    country: row.country,
    currency: row.currency,
    startDate: row.start_date,
    discountRateAnnual: Number(row.discount_rate_annual),
    inflationRateAnnual:
      row.inflation_rate_annual !== null
        ? Number(row.inflation_rate_annual)
        : undefined,
    taxRateReference: Number(row.tax_rate_reference),
    vatRateReference: Number(row.vat_rate_reference),
    applyIncomeTax: Boolean(row.apply_income_tax),
    equityInvested:
      row.equity_invested !== null ? Number(row.equity_invested) : undefined,
    propertyValue:
      row.property_value !== null ? Number(row.property_value) : undefined,
    debtAmount: row.debt_amount !== null ? Number(row.debt_amount) : undefined,
    loanRateAnnual:
      row.loan_rate_annual !== null && row.loan_rate_annual !== undefined
        ? Number(row.loan_rate_annual)
        : undefined,
    loanTermMonths:
      row.loan_term_months !== null && row.loan_term_months !== undefined
        ? Number(row.loan_term_months)
        : undefined,
    fixedMonthlyCosts:
      row.fixed_monthly_costs !== null
        ? Number(row.fixed_monthly_costs)
        : undefined,
    variableMarginRatio:
      row.variable_margin_ratio !== null
        ? Number(row.variable_margin_ratio)
        : undefined,
    productMix: row.product_mix ?? undefined,
    capTable: row.cap_table ?? undefined,
    templateParams: row.template_params ?? {},
    periods: (row.cashflow_periods ?? [])
      .map((p) => ({
        id: p.id,
        periodIndex: p.period_index,
        label: p.label,
        plannedInflow: Number(p.planned_inflow),
        plannedOutflow: Number(p.planned_outflow),
        actualInflow: p.actual_inflow !== null ? Number(p.actual_inflow) : null,
        actualOutflow:
          p.actual_outflow !== null ? Number(p.actual_outflow) : null,
        isCapex: Boolean(p.is_capex),
        status: p.status,
        notes: p.notes ?? "",
      }))
      .sort((a, b) => a.periodIndex - b.periodIndex),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function loadLocalProjects(): InvestmentProject[] {
  if (typeof window === "undefined") {
    return buildSeedProjects();
  }
  try {
    const raw = window.localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (!raw) {
      const seeds = buildSeedProjects();
      window.localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(seeds));
      return seeds;
    }
    const parsed = JSON.parse(raw) as InvestmentProject[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const seeds = buildSeedProjects();
      window.localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(seeds));
      return seeds;
    }
    return parsed;
  } catch {
    return buildSeedProjects();
  }
}

export function saveLocalProjects(projects: InvestmentProject[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export async function loadProjectsRepository(): Promise<{
  projects: InvestmentProject[];
  mode: "supabase" | "local";
}> {
  const client = getSupabaseClient();
  if (isSupabaseConfigured && client) {
    try {
      const { data, error } = await client
        .from("projects")
        .select("*, cashflow_periods(*)")
        .order("updated_at", { ascending: false });

      if (!error && data && data.length > 0) {
        const mapped = (data as DbProjectRow[]).map(mapDbToProject);
        saveLocalProjects(mapped);
        return { projects: mapped, mode: "supabase" };
      }
    } catch {
      // Fallback transparently to localStorage mode
    }
  }
  return { projects: loadLocalProjects(), mode: "local" };
}

export async function persistProjectUpsert(
  project: InvestmentProject
): Promise<void> {
  const client = getSupabaseClient();
  if (!isSupabaseConfigured || !client) return;

  try {
    await client.from("projects").upsert({
      id: project.id,
      name: project.name,
      description: project.description,
      template_type: project.templateType,
      country: project.country,
      currency: project.currency,
      start_date: project.startDate,
      discount_rate_annual: project.discountRateAnnual,
      inflation_rate_annual: project.inflationRateAnnual ?? null,
      tax_rate_reference: project.taxRateReference,
      vat_rate_reference: project.vatRateReference,
      apply_income_tax: Boolean(project.applyIncomeTax),
      equity_invested: project.equityInvested ?? null,
      property_value: project.propertyValue ?? null,
      debt_amount: project.debtAmount ?? null,
      loan_rate_annual: project.loanRateAnnual ?? null,
      loan_term_months: project.loanTermMonths ?? null,
      fixed_monthly_costs: project.fixedMonthlyCosts ?? null,
      variable_margin_ratio: project.variableMarginRatio ?? null,
      product_mix: project.productMix ?? null,
      cap_table: project.capTable ?? null,
      template_params: project.templateParams,
      updated_at: project.updatedAt,
    });

    if (project.periods.length > 0) {
      await client.from("cashflow_periods").upsert(
        project.periods.map((p) => ({
          id: p.id,
          project_id: project.id,
          period_index: p.periodIndex,
          label: p.label,
          planned_inflow: p.plannedInflow,
          planned_outflow: p.plannedOutflow,
          actual_inflow: p.actualInflow,
          actual_outflow: p.actualOutflow,
          is_capex: p.isCapex,
          status: p.status,
          notes: p.notes,
        }))
      );
    }
  } catch {
    // Local cache already saved; ignore transient network/RLS errors
  }
}

export async function persistProjectDelete(projectId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!isSupabaseConfigured || !client) return;
  try {
    await client.from("projects").delete().eq("id", projectId);
  } catch {
    // Ignore errors when falling back to local mode
  }
}

export function loadExchangeRates(): ExchangeRates {
  if (typeof window === "undefined") return { ...DEFAULT_EXCHANGE_RATES };
  try {
    const raw = window.localStorage.getItem(FX_RATES_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_EXCHANGE_RATES };
    const parsed = JSON.parse(raw) as Partial<ExchangeRates>;
    return {
      USD: 1,
      PYG:
        parsed.PYG && parsed.PYG > 0
          ? parsed.PYG
          : DEFAULT_EXCHANGE_RATES.PYG,
      EUR:
        parsed.EUR && parsed.EUR > 0
          ? parsed.EUR
          : DEFAULT_EXCHANGE_RATES.EUR,
      BRL:
        parsed.BRL && parsed.BRL > 0
          ? parsed.BRL
          : DEFAULT_EXCHANGE_RATES.BRL,
      ARS:
        parsed.ARS && parsed.ARS > 0
          ? parsed.ARS
          : DEFAULT_EXCHANGE_RATES.ARS,
    };
  } catch {
    return { ...DEFAULT_EXCHANGE_RATES };
  }
}

export function saveExchangeRates(rates: ExchangeRates): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FX_RATES_STORAGE_KEY, JSON.stringify(rates));
  } catch {
    // ignore
  }
}

export function loadDisplayCurrencyMode(): DisplayCurrencyMode {
  if (typeof window === "undefined") return "ORIGINAL";
  try {
    const raw = window.localStorage.getItem(DISPLAY_CURRENCY_STORAGE_KEY);
    if (raw === "ORIGINAL" || raw === "USD" || raw === "EUR" || raw === "PYG") {
      return raw;
    }
    return "ORIGINAL";
  } catch {
    return "ORIGINAL";
  }
}

export function saveDisplayCurrencyMode(mode: DisplayCurrencyMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DISPLAY_CURRENCY_STORAGE_KEY, mode);
  } catch {
    // ignore
  }
}

/**
 * Generates and downloads a UTF-8 BOM CSV comparing Planned vs. Actual per period.
 */
export function exportProjectComparisonCsv(
  project: InvestmentProject,
  evaluation: ProjectEvaluation,
  targetCurrency: CurrencyCode,
  rates: ExchangeRates
): void {
  const conv = (val: number | null): string => {
    if (val === null) return "";
    const converted = convertAmount(val, project.currency, targetCurrency, rates);
    return targetCurrency === "PYG"
      ? String(Math.round(converted))
      : converted.toFixed(2);
  };

  const escapeCsv = (text: string): string => {
    const clean = text.replace(/"/g, '""');
    return `"${clean}"`;
  };

  const headers = [
    "Periodo",
    `Ingresos Plan (${targetCurrency})`,
    `Ingresos Reales (${targetCurrency})`,
    `Egresos Plan (${targetCurrency})`,
    `Egresos Reales (${targetCurrency})`,
    `Flujo Neto Plan (${targetCurrency})`,
    `Flujo Neto Real (${targetCurrency})`,
    `Desviacion (${targetCurrency})`,
    "Desviacion (%)",
    `Acumulado Plan (${targetCurrency})`,
    `Acumulado Proyectado Actualizado (${targetCurrency})`,
    "Estado",
    "Notas / Justificacion",
  ];

  const rows = evaluation.periods.map((p) => [
    escapeCsv(p.label),
    conv(p.plannedInflow),
    conv(p.actualInflow),
    conv(p.plannedOutflow),
    conv(p.actualOutflow),
    conv(p.plannedNet),
    conv(p.actualNet),
    conv(p.varianceAmount),
    p.variancePct !== null ? `${p.variancePct.toFixed(2)}%` : "",
    conv(p.plannedCumulative),
    conv(p.forecastCumulative),
    p.status === "closed" ? "Cerrado" : "Abierto",
    escapeCsv(p.notes),
  ]);

  const csvContent =
    "\uFEFF" +
    [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const slug = project.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  link.href = url;
  link.setAttribute("download", `investcore-${slug}-${targetCurrency}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
