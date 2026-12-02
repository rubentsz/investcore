"use client";

import React, { useState } from "react";
import type { CurrencyCode } from "@/types/investcore";
import { CURRENCIES } from "@/lib/currency";

interface NumericInputProps {
  value: number | null;
  onChange: (value: number) => void;
  onChangeNullable?: (value: number | null) => void;
  allowNull?: boolean;
  currency?: CurrencyCode;
  decimals?: number;
  min?: number;
  max?: number;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  autoFocus?: boolean;
  onBlurComplete?: () => void;
  onCancel?: () => void;
}

/**
 * Parses user-entered financial numbers cleanly across Spanish/LatAm and US locales:
 * - "510.200.000" (0-decimal currency or multiple dots) -> 510200000
 * - "1,450,000.50" -> 1450000.5
 * - "1.450.000,50" -> 1450000.5
 * - "12,5" -> 12.5
 * - "12.5" -> 12.5
 */
export function parseFinancialInput(
  raw: string,
  decimals: number
): number | null {
  const cleaned = raw.trim().replace(/\s+/g, "");
  if (cleaned === "" || cleaned === "-" || cleaned === "." || cleaned === ",") {
    return null;
  }

  // Strip currency symbols or stray letters except digits, dot, comma, minus
  const stripped = cleaned.replace(/[^\d.,-]/g, "");
  if (stripped === "" || stripped === "-") return null;

  const dotCount = (stripped.match(/\./g) ?? []).length;
  const commaCount = (stripped.match(/,/g) ?? []).length;

  let normalized = stripped;

  if (dotCount > 0 && commaCount > 0) {
    // Both separators present: whichever appears last is the decimal separator
    const lastDot = stripped.lastIndexOf(".");
    const lastComma = stripped.lastIndexOf(",");
    if (lastComma > lastDot) {
      normalized = stripped.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = stripped.replace(/,/g, "");
    }
  } else if (commaCount > 1) {
    // Multiple commas -> thousands separators
    normalized = stripped.replace(/,/g, "");
  } else if (dotCount > 1) {
    // Multiple dots -> thousands separators
    normalized = stripped.replace(/\./g, "");
  } else if (commaCount === 1) {
    const parts = stripped.split(",");
    // If zero-decimal currency and exactly 3 digits after comma, treat as thousands separator
    if (decimals === 0 && parts[1].length === 3) {
      normalized = stripped.replace(",", "");
    } else {
      normalized = stripped.replace(",", ".");
    }
  } else if (dotCount === 1) {
    const parts = stripped.split(".");
    if (decimals === 0 && parts[1].length === 3) {
      normalized = stripped.replace(".", "");
    }
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatDisplayValue(
  value: number | null,
  decimals: number,
  locale: string
): string {
  if (value === null || !Number.isFinite(value)) return "";
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(value);
}

function formatEditableValue(value: number | null, decimals: number): string {
  if (value === null || !Number.isFinite(value)) return "";
  if (decimals === 0) return String(Math.round(value));
  const factor = Math.pow(10, decimals);
  return String(Math.round(value * factor) / factor);
}

export function NumericInput({
  value,
  onChange,
  onChangeNullable,
  allowNull = false,
  currency,
  decimals: explicitDecimals,
  min = 0,
  max,
  placeholder,
  ariaLabel,
  className = "",
  autoFocus = false,
  onBlurComplete,
  onCancel,
}: NumericInputProps) {
  const decimals =
    explicitDecimals !== undefined
      ? explicitDecimals
      : currency
        ? CURRENCIES[currency].decimals
        : 2;
  const locale = currency ? CURRENCIES[currency].locale : "es-ES";

  const [focused, setFocused] = useState(autoFocus);
  const [draft, setDraft] = useState<string>(() =>
    autoFocus ? formatEditableValue(value, decimals) : ""
  );

  const clampValue = (n: number): number => {
    let result = n;
    if (min !== undefined && result < min) result = min;
    if (max !== undefined && result > max) result = max;
    if (decimals === 0) {
      result = Math.round(result);
    } else {
      const factor = Math.pow(10, decimals);
      result = Math.round(result * factor) / factor;
    }
    return result;
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocused(true);
    const editable = formatEditableValue(value, decimals);
    setDraft(editable);
    // Select content on next tick so user can immediately overwrite without fighting leading zero
    requestAnimationFrame(() => {
      e.target.select();
    });
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDraft(raw);

    if (raw.trim() === "") {
      if (allowNull && onChangeNullable) {
        onChangeNullable(null);
      }
      return;
    }

    const parsed = parseFinancialInput(raw, decimals);
    if (parsed !== null) {
      const clamped = clampValue(parsed);
      onChange(clamped);
      if (onChangeNullable) {
        onChangeNullable(clamped);
      }
    }
  };

  const commitAndBlur = () => {
    setFocused(false);
    const trimmed = draft.trim();
    if (trimmed === "") {
      if (allowNull && onChangeNullable) {
        onChangeNullable(null);
      } else {
        const fallback = clampValue(min ?? 0);
        onChange(fallback);
        if (onChangeNullable) onChangeNullable(fallback);
      }
    } else {
      const parsed = parseFinancialInput(trimmed, decimals);
      if (parsed !== null) {
        const clamped = clampValue(parsed);
        onChange(clamped);
        if (onChangeNullable) onChangeNullable(clamped);
      }
    }
    if (onBlurComplete) onBlurComplete();
  };

  const displayText = focused
    ? draft
    : formatDisplayValue(value, decimals, locale);

  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      spellCheck={false}
      autoFocus={autoFocus}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={displayText}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={commitAndBlur}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          e.currentTarget.blur();
        } else if (e.key === "Escape") {
          setFocused(false);
          if (onCancel) onCancel();
          e.currentTarget.blur();
        }
      }}
      className={`tabular-nums ${className}`}
    />
  );
}
