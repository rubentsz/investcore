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
  benchmark_rate_annual?: number | null;
  tax_rate_reference: number;
  vat_rate_reference: number;
  apply_income_tax?: boolean | null;
  equity_invested: number | null;
  property_value: number | null;
  debt_amount: number | null;
  loan_rate_annual?: number | null;
  loan_term_months?: number | null;
  loan_grace_months?: number | null;
  fixed_monthly_costs: number | null;
  adjust_fixed_costs_for_inflation?: boolean | null;
  variable_margin_ratio: number | null;
  commercial_variable_cost_percent?: number | null;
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
  loan_disbursement?: number | null;
  escrow_capex_used?: number | null;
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
    benchmarkRateAnnual:
      row.benchmark_rate_annual !== null &&
      row.benchmark_rate_annual !== undefined
        ? Number(row.benchmark_rate_annual)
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
    loanGraceMonths:
      row.loan_grace_months !== null && row.loan_grace_months !== undefined
        ? Number(row.loan_grace_months)
        : undefined,
    fixedMonthlyCosts:
      row.fixed_monthly_costs !== null
        ? Number(row.fixed_monthly_costs)
        : undefined,
    adjustFixedCostsForInflation:
      row.adjust_fixed_costs_for_inflation !== null &&
      row.adjust_fixed_costs_for_inflation !== undefined
        ? Boolean(row.adjust_fixed_costs_for_inflation)
        : undefined,
    variableMarginRatio:
      row.variable_margin_ratio !== null
        ? Number(row.variable_margin_ratio)
        : undefined,
    commercialVariableCostPercent:
      row.commercial_variable_cost_percent !== null &&
      row.commercial_variable_cost_percent !== undefined
        ? Number(row.commercial_variable_cost_percent)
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
        loanDisbursement:
          p.loan_disbursement && Number(p.loan_disbursement) > 0
            ? Number(p.loan_disbursement)
            : undefined,
        escrowCapexUsed:
          p.escrow_capex_used && Number(p.escrow_capex_used) > 0
            ? Number(p.escrow_capex_used)
            : undefined,
      }))
      .toSorted((a, b) => a.periodIndex - b.periodIndex),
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
      benchmark_rate_annual: project.benchmarkRateAnnual ?? null,
      tax_rate_reference: project.taxRateReference,
      vat_rate_reference: project.vatRateReference,
      apply_income_tax: Boolean(project.applyIncomeTax),
      equity_invested: project.equityInvested ?? null,
      property_value: project.propertyValue ?? null,
      debt_amount: project.debtAmount ?? null,
      loan_rate_annual: project.loanRateAnnual ?? null,
      loan_term_months: project.loanTermMonths ?? null,
      loan_grace_months: project.loanGraceMonths ?? null,
      fixed_monthly_costs: project.fixedMonthlyCosts ?? null,
      adjust_fixed_costs_for_inflation: Boolean(
        project.adjustFixedCostsForInflation ?? true
      ),
      variable_margin_ratio: project.variableMarginRatio ?? null,
      commercial_variable_cost_percent:
        project.commercialVariableCostPercent ?? 0,
      product_mix: project.productMix ?? null,
      cap_table: project.capTable ?? null,
      template_params: project.templateParams,
      updated_at: project.updatedAt,
    });

    if (project.periods.length > 0) {
      const { error: periodErr } = await client.from("cashflow_periods").upsert(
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
          loan_disbursement: p.loanDisbursement ?? 0,
          escrow_capex_used: p.escrowCapexUsed ?? 0,
        }))
      );
      if (periodErr) {
        // Fallback if Supabase schema hasn't added loan_disbursement/escrow_capex_used yet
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
    const pick = (key: CurrencyCode) =>
      parsed[key] && parsed[key]! > 0
        ? parsed[key]!
        : DEFAULT_EXCHANGE_RATES[key];
    return {
      USD: 1,
      PYG: pick("PYG"),
      EUR: pick("EUR"),
      BRL: pick("BRL"),
      ARS: pick("ARS"),
      MXN: pick("MXN"),
      COP: pick("COP"),
      CLP: pick("CLP"),
      UYU: pick("UYU"),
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
    return targetCurrency === "PYG" ||
      targetCurrency === "COP" ||
      targetCurrency === "CLP"
      ? String(Math.round(converted))
      : converted.toFixed(2);
  };

  const escapeCsv = (text: string): string => {
    const clean = text.replace(/"/g, '""');
    return `"${clean}"`;
  };

  const hasDebt = Boolean(project.debtAmount && project.debtAmount > 0);

  const headers = [
    "Periodo",
    `${hasDebt ? "Ingresos Op. Plan" : "Ingresos Plan"} (${targetCurrency})`,
    `${hasDebt ? "Ingresos Op. Reales" : "Ingresos Reales"} (${targetCurrency})`,
    ...(hasDebt ? [`Ingreso Prestamo (${targetCurrency})`] : []),
    `Egresos Plan (${targetCurrency})`,
    `Egresos Reales (${targetCurrency})`,
    ...(hasDebt ? [`Cubierto Prestamo / Escrow (${targetCurrency})`] : []),
    `Flujo Neto Plan (${targetCurrency})`,
    `Flujo Neto Real (${targetCurrency})`,
    ...(hasDebt ? [`Caja Disponible (${targetCurrency})`] : []),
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
    ...(hasDebt ? [conv(p.loanDisbursement)] : []),
    conv(p.totalPlannedOutflow),
    conv(p.totalActualOutflow),
    ...(hasDebt ? [conv(p.loanFundedOutflow)] : []),
    conv(p.plannedNet),
    conv(p.actualNet),
    ...(hasDebt ? [conv(p.availableCashBalance)] : []),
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

/**
 * Exports one or multiple projects as a portable JSON backup file.
 */
export function exportProjectsJson(
  projects: InvestmentProject[],
  filename = "investcore-backup.json"
): void {
  const payload = {
    app: "InvestCore",
    version: 4,
    exportedAt: new Date().toISOString(),
    projects,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function isValidProjectCandidate(item: unknown): item is InvestmentProject {
  if (!item || typeof item !== "object") return false;
  const candidate = item as Partial<InvestmentProject>;
  return (
    typeof candidate.name === "string" &&
    candidate.name.trim().length > 0 &&
    typeof candidate.templateType === "string" &&
    typeof candidate.country === "string" &&
    typeof candidate.currency === "string" &&
    typeof candidate.discountRateAnnual === "number" &&
    Array.isArray(candidate.periods) &&
    candidate.periods.length >= 2
  );
}

/**
 * Parses a JSON backup string (single project or { projects: [...] } bundle).
 */
export function parseImportedProjectsJson(rawText: string): {
  projects: InvestmentProject[];
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawText) as unknown;
    let candidates: unknown[] = [];

    if (Array.isArray(parsed)) {
      candidates = parsed;
    } else if (
      parsed &&
      typeof parsed === "object" &&
      "projects" in parsed &&
      Array.isArray((parsed as { projects: unknown[] }).projects)
    ) {
      candidates = (parsed as { projects: unknown[] }).projects;
    } else if (isValidProjectCandidate(parsed)) {
      candidates = [parsed];
    } else {
      return {
        projects: [],
        error: "El archivo JSON no tiene el formato de respaldo de InvestCore.",
      };
    }

    const valid = candidates.filter(isValidProjectCandidate);
    if (valid.length === 0) {
      return {
        projects: [],
        error: "No se encontraron proyectos válidos dentro del archivo JSON.",
      };
    }

    const now = new Date().toISOString();
    const normalized: InvestmentProject[] = valid.map((proj, idx) => ({
      ...proj,
      id: `proj-imp-${Date.now().toString(36)}-${idx}`,
      createdAt: proj.createdAt || now,
      updatedAt: now,
      periods: proj.periods.map((p, pIdx) => ({
        ...p,
        id: p.id || `per-${pIdx}`,
        periodIndex: typeof p.periodIndex === "number" ? p.periodIndex : pIdx,
        label: p.label || (pIdx === 0 ? "Mes 0 (Inicial)" : `Mes ${pIdx}`),
        plannedInflow: Number(p.plannedInflow) || 0,
        plannedOutflow: Number(p.plannedOutflow) || 0,
        actualInflow:
          p.actualInflow !== null && p.actualInflow !== undefined
            ? Number(p.actualInflow)
            : null,
        actualOutflow:
          p.actualOutflow !== null && p.actualOutflow !== undefined
            ? Number(p.actualOutflow)
            : null,
        isCapex: Boolean(p.isCapex),
        status: p.status === "closed" ? "closed" : "open",
        notes: typeof p.notes === "string" ? p.notes : "",
      })),
    }));

    return { projects: normalized };
  } catch {
    return {
      projects: [],
      error: "El archivo no contiene JSON válido.",
    };
  }
}

/**
 * Encodes an InvestmentProject into a compact UTF-8 safe base64url query parameter.
 * Strips period verbose IDs/empty notes to keep URLs compact for sharing.
 */
export function encodeProjectToShareParam(project: InvestmentProject): string {
  const compact = {
    v: 4,
    n: project.name,
    d: project.description,
    t: project.templateType,
    co: project.country,
    cu: project.currency,
    sd: project.startDate,
    dr: project.discountRateAnnual,
    inf: project.inflationRateAnnual,
    bm: project.benchmarkRateAnnual,
    tx: project.taxRateReference,
    vat: project.vatRateReference,
    atx: project.applyIncomeTax ? 1 : 0,
    eq: project.equityInvested,
    pv: project.propertyValue,
    da: project.debtAmount,
    lr: project.loanRateAnnual,
    lt: project.loanTermMonths,
    lg: project.loanGraceMonths,
    fc: project.fixedMonthlyCosts,
    afi: project.adjustFixedCostsForInflation === false ? 0 : 1,
    vm: project.variableMarginRatio,
    cv: project.commercialVariableCostPercent,
    pm: project.productMix,
    ct: project.capTable,
    tp: project.templateParams,
    ps: project.periods.map((p) => {
      const base: Array<number | string | null> = [
        p.periodIndex,
        p.label,
        Math.round(p.plannedInflow * 100) / 100,
        Math.round(p.plannedOutflow * 100) / 100,
        p.actualInflow !== null ? Math.round(p.actualInflow * 100) / 100 : null,
        p.actualOutflow !== null ? Math.round(p.actualOutflow * 100) / 100 : null,
        p.isCapex ? 1 : 0,
        p.status === "closed" ? 1 : 0,
        p.notes || "",
      ];
      if ((p.loanDisbursement ?? 0) > 0 || (p.escrowCapexUsed ?? 0) > 0) {
        base.push(
          Math.round((p.loanDisbursement ?? 0) * 100) / 100,
          Math.round((p.escrowCapexUsed ?? 0) * 100) / 100
        );
      }
      return base;
    }),
  };

  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === "function"
      ? btoa(binary)
      : Buffer.from(bytes).toString("base64");
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

/**
 * Decodes a base64url query parameter generated by encodeProjectToShareParam.
 */
export function decodeProjectFromShareParam(
  param: string
): InvestmentProject | null {
  try {
    if (!param || param.length < 10) return null;
    const padded = param
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(param.length / 4) * 4, "=");
    let bytes: Uint8Array;
    if (typeof atob === "function") {
      const binary = atob(padded);
      bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
    } else {
      bytes = new Uint8Array(Buffer.from(padded, "base64"));
    }
    const json = new TextDecoder().decode(bytes);
    const data = JSON.parse(json) as {
      n?: string;
      d?: string;
      t?: InvestmentProject["templateType"];
      co?: InvestmentProject["country"];
      cu?: InvestmentProject["currency"];
      sd?: string;
      dr?: number;
      inf?: number;
      bm?: number;
      tx?: number;
      vat?: number;
      atx?: number;
      eq?: number;
      pv?: number;
      da?: number;
      lr?: number;
      lt?: number;
      lg?: number;
      fc?: number;
      afi?: number;
      vm?: number;
      cv?: number;
      pm?: InvestmentProject["productMix"];
      ct?: InvestmentProject["capTable"];
      tp?: Record<string, number | string>;
      ps?: Array<
        [
          number,
          string,
          number,
          number,
          number | null,
          number | null,
          number,
          number,
          string,
          number?,
          number?,
        ]
      >;
    };

    if (!data.n || !data.t || !data.co || !data.cu || !Array.isArray(data.ps)) {
      return null;
    }

    const id = "shared-preview";
    return {
      id,
      name: data.n,
      description: data.d ?? "",
      templateType: data.t,
      country: data.co,
      currency: data.cu,
      startDate: data.sd ?? "2026-01",
      discountRateAnnual: Number(data.dr ?? 12),
      inflationRateAnnual: data.inf,
      benchmarkRateAnnual: data.bm,
      taxRateReference: Number(data.tx ?? 10),
      vatRateReference: Number(data.vat ?? 10),
      applyIncomeTax: Boolean(data.atx),
      equityInvested: data.eq,
      propertyValue: data.pv,
      debtAmount: data.da,
      loanRateAnnual: data.lr,
      loanTermMonths: data.lt,
      loanGraceMonths: data.lg,
      fixedMonthlyCosts: data.fc,
      adjustFixedCostsForInflation:
        data.afi !== undefined ? Boolean(data.afi) : undefined,
      variableMarginRatio: data.vm,
      commercialVariableCostPercent: data.cv,
      productMix: data.pm,
      capTable: data.ct,
      templateParams: data.tp ?? {},
      periods: data.ps.map((row) => ({
        id: `${id}-p-${row[0]}`,
        periodIndex: row[0],
        label: row[1],
        plannedInflow: Number(row[2]) || 0,
        plannedOutflow: Number(row[3]) || 0,
        actualInflow: row[4] !== null ? Number(row[4]) : null,
        actualOutflow: row[5] !== null ? Number(row[5]) : null,
        isCapex: Boolean(row[6]),
        status: row[7] ? "closed" : "open",
        notes: row[8] ?? "",
        loanDisbursement:
          row[9] !== undefined && Number(row[9]) > 0 ? Number(row[9]) : undefined,
        escrowCapexUsed:
          row[10] !== undefined && Number(row[10]) > 0
            ? Number(row[10])
            : undefined,
      })),
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
  } catch {
    return null;
  }
}
