"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  RefreshCw,
  Scale,
  Trash2,
} from "lucide-react";
import type { CurrencyCode, ProductMixItem } from "@/types/investcore";
import {
  calculateBreakEvenRevenue,
  calculateProductMixSummary,
} from "@/lib/finance-engine";
import { formatCurrency } from "@/lib/currency";
import { FinanceTerm } from "./FinanceTerm";

interface ProductMixEditorProps {
  items: ProductMixItem[];
  onChange: (nextItems: ProductMixItem[]) => void;
  fixedMonthlyCosts?: number;
  currency?: CurrencyCode;
  onApplyToOpenPeriods?: () => void;
  openPeriodsCount?: number;
  appliedFeedback?: boolean;
}

export function ProductMixEditor({
  items,
  onChange,
  fixedMonthlyCosts,
  currency = "USD",
  onApplyToOpenPeriods,
  openPeriodsCount,
  appliedFeedback = false,
}: ProductMixEditorProps) {
  const summary = calculateProductMixSummary(items);
  const breakEven =
    fixedMonthlyCosts && fixedMonthlyCosts > 0
      ? calculateBreakEvenRevenue(fixedMonthlyCosts, summary.weightedMarginRatio)
      : null;

  const updateItem = (
    id: string,
    patch: Partial<Omit<ProductMixItem, "id">>
  ) => {
    onChange(
      items.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const addItem = () => {
    const remaining = Math.max(0, Math.round((100 - summary.totalSharePercent) * 10) / 10);
    const nextItem: ProductMixItem = {
      id: `prod-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      name: `Línea de Producto ${items.length + 1}`,
      salesSharePercent: remaining > 0 ? remaining : 10,
      grossMarginPercent: 55,
    };
    onChange([...items, nextItem]);
  };

  const removeItem = (id: string) => {
    if (items.length <= 1) return;
    onChange(items.filter((item) => item.id !== id));
  };

  const normalizeTo100 = () => {
    const total = items.reduce(
      (sum, item) => sum + Math.max(0, item.salesSharePercent),
      0
    );
    if (total <= 0) {
      const equal = Math.round((100 / items.length) * 10) / 10;
      onChange(
        items.map((item, idx) => ({
          ...item,
          salesSharePercent:
            idx === items.length - 1
              ? Math.round((100 - equal * (items.length - 1)) * 10) / 10
              : equal,
        }))
      );
      return;
    }

    let running = 0;
    const normalized = items.map((item, idx) => {
      if (idx === items.length - 1) {
        return {
          ...item,
          salesSharePercent: Math.max(0, Math.round((100 - running) * 10) / 10),
        };
      }
      const scaled = Math.round(((Math.max(0, item.salesSharePercent) / total) * 100) * 10) / 10;
      running += scaled;
      return {
        ...item,
        salesSharePercent: scaled,
      };
    });
    onChange(normalized);
  };

  return (
    <div className="rounded-lg border border-[#E5E7EB] bg-white">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] px-4 py-3">
        <div>
          <h3 className="text-xs font-semibold text-zinc-950">
            Mix de Productos y Márgenes Ponderados
          </h3>
          <p className="text-[11px] text-zinc-500">
            Define la participación sobre ventas y el margen bruto de cada línea
            para calcular el costo variable y el{" "}
            <FinanceTerm
              termKey="punto-equilibrio"
              label="punto de equilibrio"
              showIcon={false}
            />
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
              summary.isValidSum
                ? "border-emerald-200 bg-emerald-50 text-[#10B981]"
                : "border-red-200 bg-red-50 text-[#EF4444]"
            }`}
          >
            {summary.isValidSum ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : (
              <AlertTriangle className="h-3 w-3" />
            )}
            Total Mix: {summary.totalSharePercent.toFixed(1)}%
          </span>

          {!summary.isValidSum && (
            <button
              type="button"
              onClick={normalizeTo100}
              className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
            >
              <Scale className="h-3 w-3" />
              Normalizar a 100%
            </button>
          )}

          <button
            type="button"
            onClick={addItem}
            className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-[#FAFAFA] transition-colors"
          >
            <Plus className="h-3 w-3" />
            Agregar Producto
          </button>
        </div>
      </div>

      {/* Product rows table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#E5E7EB] bg-[#FAFAFA] text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              <th className="px-4 py-2 min-w-[180px]">Producto / Categoría</th>
              <th className="px-3 py-2 text-right whitespace-nowrap">
                % sobre Ventas
              </th>
              <th className="px-3 py-2 text-right whitespace-nowrap">
                Margen Bruto %
              </th>
              <th className="px-3 py-2 text-right whitespace-nowrap">
                Costo Var. %
              </th>
              <th className="px-3 py-2 text-right whitespace-nowrap">
                Aporte al Margen
              </th>
              <th className="px-3 py-2 text-center w-10" />
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E5E7EB]">
            {items.map((item) => {
              const varCostPct = Math.max(0, 100 - item.grossMarginPercent);
              const normalizedShare =
                summary.totalSharePercent > 0
                  ? item.salesSharePercent / summary.totalSharePercent
                  : 0;
              const weightedContribution =
                normalizedShare * item.grossMarginPercent;

              return (
                <tr key={item.id} className="bg-white hover:bg-[#FAFAFA]/60">
                  <td className="px-4 py-2">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) =>
                        updateItem(item.id, { name: e.target.value })
                      }
                      placeholder="Ej. Café de Especialidad"
                      className="w-full rounded border border-transparent bg-transparent px-2 py-1 text-xs font-medium text-zinc-900 hover:border-[#E5E7EB] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    />
                  </td>

                  <td className="px-3 py-2 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      <input
                        type="number"
                        step="1"
                        min="0"
                        max="100"
                        value={item.salesSharePercent}
                        onChange={(e) =>
                          updateItem(item.id, {
                            salesSharePercent: Math.max(
                              0,
                              parseFloat(e.target.value) || 0
                            ),
                          })
                        }
                        className="w-20 rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-1 text-right text-xs tabular-nums text-zinc-900 focus:border-[#2563EB] focus:bg-white focus:outline-none"
                      />
                      <span className="text-[11px] text-zinc-400">%</span>
                    </div>
                  </td>

                  <td className="px-3 py-2 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      <input
                        type="number"
                        step="0.5"
                        min="1"
                        max="99"
                        value={item.grossMarginPercent}
                        onChange={(e) =>
                          updateItem(item.id, {
                            grossMarginPercent: Math.min(
                              99,
                              Math.max(0, parseFloat(e.target.value) || 0)
                            ),
                          })
                        }
                        className="w-20 rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-1 text-right text-xs tabular-nums text-zinc-900 focus:border-[#2563EB] focus:bg-white focus:outline-none"
                      />
                      <span className="text-[11px] text-zinc-400">%</span>
                    </div>
                  </td>

                  <td className="px-3 py-2 text-right tabular-nums text-zinc-500">
                    {varCostPct.toFixed(1)}%
                  </td>

                  <td className="px-3 py-2 text-right tabular-nums font-medium text-zinc-800">
                    +{weightedContribution.toFixed(2)} pp
                  </td>

                  <td className="px-3 py-2 text-center">
                    <button
                      type="button"
                      disabled={items.length <= 1}
                      onClick={() => removeItem(item.id)}
                      title="Eliminar línea"
                      className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-red-50 hover:text-[#EF4444] disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-zinc-400 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Weighted Summary Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] bg-[#FAFAFA] px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <span className="text-zinc-500">Margen Bruto Ponderado: </span>
            <strong className="tabular-nums font-semibold text-[#10B981]">
              {summary.weightedGrossMarginPercent.toFixed(2)}%
            </strong>
          </div>
          <div>
            <span className="text-zinc-500">Costo Variable Ponderado: </span>
            <strong className="tabular-nums font-semibold text-zinc-900">
              {summary.weightedVariableCostPercent.toFixed(2)}%
            </strong>
          </div>
          {breakEven !== null && (
            <div>
              <span className="text-zinc-500">Punto de Equilibrio: </span>
              <strong className="tabular-nums font-semibold text-zinc-900">
                {formatCurrency(breakEven, currency)} / mes
              </strong>
            </div>
          )}
        </div>

        {onApplyToOpenPeriods && (
          <button
            type="button"
            onClick={onApplyToOpenPeriods}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {appliedFeedback
              ? "Aplicado a meses abiertos"
              : `Recalcular ${openPeriodsCount ?? 0} meses abiertos`}
          </button>
        )}
      </div>
    </div>
  );
}
