import type {
  CountryCode,
  CurrencyCode,
  DisplayCurrencyMode,
  ExchangeRates,
  ProjectTemplateType,
} from "@/types/investcore";

export interface CountryConfig {
  code: CountryCode;
  name: string;
  flag: string;
  defaultCurrency: CurrencyCode;
  allowedCurrencies: CurrencyCode[];
  vatRate: number;
  vatNote: string;
  incomeTaxRate: number;
  incomeTaxNote: string;
  defaultDiscountRate: number;
  defaultInflationRate: number;
}

export interface CurrencyConfig {
  code: CurrencyCode;
  name: string;
  symbol: string;
  locale: string;
  decimals: number;
}

export const DEFAULT_EXCHANGE_RATES: ExchangeRates = {
  USD: 1,
  PYG: 7850,
  EUR: 0.92,
  BRL: 5.85,
  ARS: 1050,
  MXN: 19.5,
  COP: 4250,
  CLP: 960,
  UYU: 42.5,
};

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  PYG: {
    code: "PYG",
    name: "Guaraní Paraguayo",
    symbol: "Gs.",
    locale: "es-PY",
    decimals: 0,
  },
  USD: {
    code: "USD",
    name: "Dólar Estadounidense",
    symbol: "US$",
    locale: "en-US",
    decimals: 2,
  },
  EUR: {
    code: "EUR",
    name: "Euro",
    symbol: "€",
    locale: "es-ES",
    decimals: 2,
  },
  BRL: {
    code: "BRL",
    name: "Real Brasileño",
    symbol: "R$",
    locale: "pt-BR",
    decimals: 2,
  },
  ARS: {
    code: "ARS",
    name: "Peso Argentino",
    symbol: "AR$",
    locale: "es-AR",
    decimals: 2,
  },
  MXN: {
    code: "MXN",
    name: "Peso Mexicano",
    symbol: "MX$",
    locale: "es-MX",
    decimals: 2,
  },
  COP: {
    code: "COP",
    name: "Peso Colombiano",
    symbol: "COP$",
    locale: "es-CO",
    decimals: 0,
  },
  CLP: {
    code: "CLP",
    name: "Peso Chileno",
    symbol: "CLP$",
    locale: "es-CL",
    decimals: 0,
  },
  UYU: {
    code: "UYU",
    name: "Peso Uruguayo",
    symbol: "$U",
    locale: "es-UY",
    decimals: 2,
  },
};

export const COUNTRIES: Record<CountryCode, CountryConfig> = {
  PY: {
    code: "PY",
    name: "Paraguay",
    flag: "PY",
    defaultCurrency: "PYG",
    allowedCurrencies: ["PYG", "USD"],
    vatRate: 10,
    vatNote: "IVA general 10% (5% venta/alquiler inmobiliario)",
    incomeTaxRate: 10,
    incomeTaxNote: "IRE 10% referencial sobre renta neta empresarial",
    defaultDiscountRate: 14,
    defaultInflationRate: 4.2,
  },
  US: {
    code: "US",
    name: "Estados Unidos",
    flag: "US",
    defaultCurrency: "USD",
    allowedCurrencies: ["USD"],
    vatRate: 7,
    vatNote: "Sales Tax estatal promedio referencial (0%–10%)",
    incomeTaxRate: 21,
    incomeTaxNote: "Impuesto Corporativo Federal 21% referencial",
    defaultDiscountRate: 9.5,
    defaultInflationRate: 2.8,
  },
  ES: {
    code: "ES",
    name: "España",
    flag: "ES",
    defaultCurrency: "EUR",
    allowedCurrencies: ["EUR"],
    vatRate: 21,
    vatNote: "IVA general 21% (10% vivienda nueva)",
    incomeTaxRate: 25,
    incomeTaxNote: "Impuesto sobre Sociedades 25% referencial",
    defaultDiscountRate: 9,
    defaultInflationRate: 2.6,
  },
  BR: {
    code: "BR",
    name: "Brasil",
    flag: "BR",
    defaultCurrency: "BRL",
    allowedCurrencies: ["BRL", "USD"],
    vatRate: 17,
    vatNote: "Carga indirecta referencial (ICMS/PIS/COFINS)",
    incomeTaxRate: 34,
    incomeTaxNote: "IRPJ + CSLL 34% referencial (Lucro Real)",
    defaultDiscountRate: 15,
    defaultInflationRate: 4.5,
  },
  AR: {
    code: "AR",
    name: "Argentina",
    flag: "AR",
    defaultCurrency: "USD",
    allowedCurrencies: ["ARS", "USD"],
    vatRate: 21,
    vatNote: "IVA general 21% (10,5% construcción vivienda)",
    incomeTaxRate: 30,
    incomeTaxNote: "Impuesto a las Ganancias 25%–35% referencial",
    defaultDiscountRate: 14,
    defaultInflationRate: 25,
  },
  MX: {
    code: "MX",
    name: "México",
    flag: "MX",
    defaultCurrency: "MXN",
    allowedCurrencies: ["MXN", "USD"],
    vatRate: 16,
    vatNote: "IVA general 16%",
    incomeTaxRate: 30,
    incomeTaxNote: "ISR corporativo 30% referencial",
    defaultDiscountRate: 12,
    defaultInflationRate: 4.4,
  },
  CO: {
    code: "CO",
    name: "Colombia",
    flag: "CO",
    defaultCurrency: "COP",
    allowedCurrencies: ["COP", "USD"],
    vatRate: 19,
    vatNote: "IVA general 19%",
    incomeTaxRate: 35,
    incomeTaxNote: "Impuesto sobre la Renta 35% referencial",
    defaultDiscountRate: 13,
    defaultInflationRate: 5.5,
  },
  CL: {
    code: "CL",
    name: "Chile",
    flag: "CL",
    defaultCurrency: "CLP",
    allowedCurrencies: ["CLP", "USD"],
    vatRate: 19,
    vatNote: "IVA general 19%",
    incomeTaxRate: 27,
    incomeTaxNote: "Impuesto de Primera Categoría 27% referencial",
    defaultDiscountRate: 10.5,
    defaultInflationRate: 3.8,
  },
  UY: {
    code: "UY",
    name: "Uruguay",
    flag: "UY",
    defaultCurrency: "USD",
    allowedCurrencies: ["USD", "UYU"],
    vatRate: 22,
    vatNote: "IVA general 22% (10% tasa mínima)",
    incomeTaxRate: 25,
    incomeTaxNote: "IRAE 25% referencial (IRPF 10,5%–12% alquileres)",
    defaultDiscountRate: 10,
    defaultInflationRate: 5.0,
  },
};

export const CURRENCY_DEFAULT_INFLATION: Record<CurrencyCode, number> = {
  USD: 2.8,
  EUR: 2.6,
  PYG: 4.2,
  BRL: 4.5,
  ARS: 25.0,
  MXN: 4.2,
  COP: 5.2,
  CLP: 3.8,
  UYU: 5.0,
};

export function getDefaultInflationRate(currency: CurrencyCode): number {
  return CURRENCY_DEFAULT_INFLATION[currency] ?? 3.5;
}

export function getRecommendedDiscountRate(
  country: CountryCode,
  templateType: ProjectTemplateType
): number {
  const matrix: Record<CountryCode, Record<ProjectTemplateType, number>> = {
    PY: {
      real_estate_dev: 14.0,
      rental_property: 7.5,
      short_term_rental: 9.0,
      fix_and_flip: 14.0,
      operating_business: 15.0,
      financial_investment: 8.5,
    },
    US: {
      real_estate_dev: 11.0,
      rental_property: 7.0,
      short_term_rental: 8.5,
      fix_and_flip: 12.0,
      operating_business: 12.0,
      financial_investment: 6.0,
    },
    ES: {
      real_estate_dev: 10.0,
      rental_property: 6.5,
      short_term_rental: 8.0,
      fix_and_flip: 11.0,
      operating_business: 11.5,
      financial_investment: 5.5,
    },
    BR: {
      real_estate_dev: 15.0,
      rental_property: 8.5,
      short_term_rental: 10.0,
      fix_and_flip: 15.0,
      operating_business: 16.0,
      financial_investment: 9.5,
    },
    AR: {
      real_estate_dev: 14.0,
      rental_property: 7.5,
      short_term_rental: 9.5,
      fix_and_flip: 14.0,
      operating_business: 15.0,
      financial_investment: 7.0,
    },
    MX: {
      real_estate_dev: 13.0,
      rental_property: 7.5,
      short_term_rental: 9.0,
      fix_and_flip: 13.0,
      operating_business: 14.0,
      financial_investment: 8.0,
    },
    CO: {
      real_estate_dev: 14.0,
      rental_property: 8.0,
      short_term_rental: 9.5,
      fix_and_flip: 14.0,
      operating_business: 14.5,
      financial_investment: 8.5,
    },
    CL: {
      real_estate_dev: 11.0,
      rental_property: 7.0,
      short_term_rental: 8.5,
      fix_and_flip: 12.0,
      operating_business: 12.5,
      financial_investment: 6.5,
    },
    UY: {
      real_estate_dev: 11.0,
      rental_property: 7.0,
      short_term_rental: 8.5,
      fix_and_flip: 12.0,
      operating_business: 12.0,
      financial_investment: 6.5,
    },
  };
  return matrix[country][templateType];
}

export function resolveDisplayCurrency(
  projectCurrency: CurrencyCode,
  mode: DisplayCurrencyMode
): CurrencyCode {
  return mode === "ORIGINAL" ? projectCurrency : mode;
}

export function convertAmount(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  rates: ExchangeRates
): number {
  if (!Number.isFinite(amount)) return 0;
  if (from === to) return amount;
  const fromRate = rates[from] > 0 ? rates[from] : DEFAULT_EXCHANGE_RATES[from];
  const toRate = rates[to] > 0 ? rates[to] : DEFAULT_EXCHANGE_RATES[to];
  const inUsd = amount / fromRate;
  return inUsd * toRate;
}

export function formatCurrency(
  amount: number,
  currency: CurrencyCode,
  options?: {
    compact?: boolean;
    signed?: boolean;
    maximumFractionDigits?: number;
  }
): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const cfg = CURRENCIES[currency];
  const decimals =
    options?.maximumFractionDigits !== undefined
      ? options.maximumFractionDigits
      : cfg.decimals;

  const formatter = new Intl.NumberFormat(cfg.locale, {
    style: "currency",
    currency: cfg.code,
    minimumFractionDigits: options?.compact ? 0 : decimals,
    maximumFractionDigits: options?.compact ? 1 : decimals,
    notation: options?.compact ? "compact" : "standard",
    signDisplay: options?.signed ? "exceptZero" : "auto",
  });

  return formatter.format(safeAmount);
}

export function formatNumber(
  value: number,
  decimals = 2,
  locale = "es-ES"
): string {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatPercent(
  value: number | null,
  options?: {
    isAlreadyPercent?: boolean;
    decimals?: number;
    signed?: boolean;
  }
): string {
  if (value === null || !Number.isFinite(value)) return "N/D";
  const pct = options?.isAlreadyPercent ? value : value * 100;
  const decimals = options?.decimals ?? 1;
  const sign = options?.signed && pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(decimals)}%`;
}

export function formatMonths(months: number | null): string {
  if (months === null || !Number.isFinite(months)) return "Sin retorno";
  if (months < 1) return `${(months * 30).toFixed(0)} días`;
  const rounded = Math.round(months * 10) / 10;
  return `${rounded.toFixed(1)} meses`;
}

export function formatAxisCurrency(
  amount: number,
  currency: CurrencyCode
): string {
  if (!Number.isFinite(amount)) return "0";
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  const prefix =
    currency === "PYG"
      ? "₲"
      : currency === "EUR"
        ? "€"
        : currency === "BRL"
          ? "R$"
          : "$";

  if (abs >= 1_000_000_000) {
    return `${sign}${prefix}${(abs / 1_000_000_000).toFixed(1)}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${prefix}${(abs / 1_000_000).toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}${prefix}${(abs / 1_000).toFixed(0)}k`;
  }
  return `${sign}${prefix}${abs.toFixed(0)}`;
}
