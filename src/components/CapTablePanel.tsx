"use client";

import React, { useMemo } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  Scale,
  Trash2,
  Users,
} from "lucide-react";
import type {
  CapTableConfig,
  CurrencyCode,
  DistributionMode,
  ExchangeRates,
  InvestmentProject,
  PartnerRole,
  PartnerShare,
  ProjectEvaluation,
} from "@/types/investcore";
import { evaluateCapTable, getDefaultCapTable } from "@/lib/finance-engine";
import {
  convertAmount,
  formatCurrency,
  formatPercent,
} from "@/lib/currency";
import { FinanceTerm } from "./FinanceTerm";

interface CapTablePanelProps {
  project: InvestmentProject;
  evaluation: ProjectEvaluation;
  displayCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
  onChangeCapTable: (nextConfig: CapTableConfig) => void;
}

export function CapTablePanel({
  project,
  evaluation,
  displayCurrency,
  exchangeRates,
  onChangeCapTable,
}: CapTablePanelProps) {
  const config: CapTableConfig = project.capTable ?? getDefaultCapTable();

  const capEval = useMemo(
    () =>
      evaluateCapTable(
        { ...project, capTable: config },
        evaluation
      ),
    [project, config, evaluation]
  );

  const conv = (amount: number) =>
    convertAmount(amount, project.currency, displayCurrency, exchangeRates);

  const updatePartner = (
    id: string,
    patch: Partial<Omit<PartnerShare, "id">>
  ) => {
    onChangeCapTable({
      ...config,
      partners: config.partners.map((pt) =>
        pt.id === id ? { ...pt, ...patch } : pt
      ),
    });
  };

  const addPartner = () => {
    const remaining = Math.max(
      0,
      Math.round((100 - capEval.totalCapitalSharePercent) * 10) / 10
    );
    const next: PartnerShare = {
      id: `partner-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 5)}`,
      name: `Socio Inversor ${config.partners.length + 1}`,
      role: "LP",
      capitalSharePercent: remaining > 0 ? remaining : 10,
    };
    onChangeCapTable({
      ...config,
      partners: [...config.partners, next],
    });
  };

  const removePartner = (id: string) => {
    if (config.partners.length <= 1) return;
    onChangeCapTable({
      ...config,
      partners: config.partners.filter((pt) => pt.id !== id),
    });
  };

  const normalizeShares = () => {
    const total = config.partners.reduce(
      (s, pt) => s + Math.max(0, pt.capitalSharePercent),
      0
    );
    if (total <= 0) {
      const equal = Math.round((100 / config.partners.length) * 10) / 10;
      onChangeCapTable({
        ...config,
        partners: config.partners.map((pt, idx) => ({
          ...pt,
          capitalSharePercent:
            idx === config.partners.length - 1
              ? Math.round((100 - equal * (config.partners.length - 1)) * 10) / 10
              : equal,
        })),
      });
      return;
    }

    let running = 0;
    const normalized = config.partners.map((pt, idx) => {
      if (idx === config.partners.length - 1) {
        return {
          ...pt,
          capitalSharePercent: Math.max(
            0,
            Math.round((100 - running) * 10) / 10
          ),
        };
      }
      const scaled =
        Math.round(((Math.max(0, pt.capitalSharePercent) / total) * 100) * 10) /
        10;
      running += scaled;
      return { ...pt, capitalSharePercent: scaled };
    });

    onChangeCapTable({ ...config, partners: normalized });
  };

  return (
    <section className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-5 py-3.5">
        <div>
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#2563EB]" />
            <h3 className="text-sm font-semibold text-zinc-950">
              Estructura de Socios (Cap Table) y{" "}
              <FinanceTerm
                termKey="waterfall"
                label="Cascada de Distribución"
              />
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-zinc-500">
            Calcula aportes de capital (Cash Calls), distribuciones,{" "}
            <FinanceTerm termKey="moic" label="MOIC" showIcon={false} /> y{" "}
            <FinanceTerm termKey="tir" label="TIR individual" showIcon={false} />{" "}
            por socio en tiempo real.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
              capEval.isValidSum
                ? "border-emerald-200 bg-emerald-50 text-[#10B981]"
                : "border-red-200 bg-red-50 text-[#EF4444]"
            }`}
          >
            {capEval.isValidSum ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : (
              <AlertTriangle className="h-3 w-3" />
            )}
            Capital: {capEval.totalCapitalSharePercent.toFixed(1)}%
          </span>

          {!capEval.isValidSum && (
            <button
              type="button"
              onClick={normalizeShares}
              className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:border-[#2563EB] hover:text-[#2563EB]"
            >
              <Scale className="h-3 w-3" />
              Normalizar 100%
            </button>
          )}

          <button
            type="button"
            onClick={addPartner}
            className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-[#FAFAFA]"
          >
            <Plus className="h-3 w-3" />
            Agregar Socio
          </button>
        </div>
      </div>

      {/* Distribution Scheme Config Strip */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E7EB] bg-[#FAFAFA] px-5 py-3.5">
        <div className="space-y-1">
          <span className="block text-[11px] font-medium text-zinc-500">
            Esquema de Distribución de Utilidades
          </span>
          <div className="inline-flex items-center rounded-md border border-[#E5E7EB] bg-white p-0.5 text-xs">
            {(
              [
                { id: "pro_rata", label: "Pro-rata Simple (Pari Passu)" },
                { id: "waterfall", label: "Waterfall (Preferente + Promote GP)" },
              ] as Array<{ id: DistributionMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeCapTable({ ...config, mode: opt.id })}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-all ${
                  config.mode === opt.id
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {config.mode === "waterfall" && (
          <div className="flex flex-wrap items-center gap-4">
            <label className="block space-y-1">
              <span className="block text-[11px] font-medium text-zinc-600">
                Retorno Preferente (Hurdle Anual %)
              </span>
              <input
                type="number"
                step="0.5"
                min="0"
                max="50"
                value={config.preferredReturnAnnual}
                onChange={(e) =>
                  onChangeCapTable({
                    ...config,
                    preferredReturnAnnual: Math.max(
                      0,
                      parseFloat(e.target.value) || 0
                    ),
                  })
                }
                className="w-28 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-right text-xs tabular-nums text-zinc-900 focus:border-[#2563EB] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="block text-[11px] font-medium text-zinc-600">
                Promote / Carry al GP (%)
              </span>
              <input
                type="number"
                step="1"
                min="0"
                max="60"
                value={config.gpPromotePercent}
                onChange={(e) =>
                  onChangeCapTable({
                    ...config,
                    gpPromotePercent: Math.min(
                      60,
                      Math.max(0, parseFloat(e.target.value) || 0)
                    ),
                  })
                }
                className="w-28 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-right text-xs tabular-nums text-zinc-900 focus:border-[#2563EB] focus:outline-none"
              />
            </label>
          </div>
        )}
      </div>

      {/* Partners Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#E5E7EB] bg-[#FAFAFA] text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              <th className="px-4 py-2.5 min-w-[190px]">Socio / Entidad</th>
              <th className="px-3 py-2.5 whitespace-nowrap">Rol</th>
              <th className="px-3 py-2.5 text-right whitespace-nowrap">
                % Capital
              </th>
              <th className="px-3 py-2.5 text-right whitespace-nowrap">
                Capital Aportado
              </th>
              <th className="px-3 py-2.5 text-right whitespace-nowrap">
                Distribuciones
              </th>
              <th className="px-3 py-2.5 text-right whitespace-nowrap">
                Ganancia Neta
              </th>
              <th className="px-3 py-2.5 text-right whitespace-nowrap">
                <FinanceTerm termKey="moic" label="MOIC" />
              </th>
              <th className="px-3 py-2.5 text-right whitespace-nowrap">
                <FinanceTerm termKey="tir" label="TIR Socio" />
              </th>
              <th className="px-3 py-2.5 text-right whitespace-nowrap">
                % Utilidad
              </th>
              <th className="px-2 py-2.5 w-10" />
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E5E7EB]">
            {config.partners.map((pt) => {
              const res = capEval.partners.find((p) => p.partnerId === pt.id);
              const netPos = (res?.netProfit ?? 0) >= 0;

              return (
                <tr key={pt.id} className="bg-white hover:bg-[#FAFAFA]/70">
                  <td className="px-4 py-2">
                    <input
                      type="text"
                      value={pt.name}
                      onChange={(e) =>
                        updatePartner(pt.id, { name: e.target.value })
                      }
                      className="w-full rounded border border-transparent bg-transparent px-2 py-1 text-xs font-medium text-zinc-900 hover:border-[#E5E7EB] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    />
                  </td>

                  <td className="px-3 py-2 whitespace-nowrap">
                    <select
                      value={pt.role}
                      onChange={(e) =>
                        updatePartner(pt.id, {
                          role: e.target.value as PartnerRole,
                        })
                      }
                      className={`rounded border px-2 py-1 text-[11px] font-semibold focus:border-[#2563EB] focus:outline-none ${
                        pt.role === "GP"
                          ? "border-blue-200 bg-blue-50 text-[#2563EB]"
                          : "border-[#E5E7EB] bg-[#FAFAFA] text-zinc-700"
                      }`}
                    >
                      <option value="GP">GP (Operador)</option>
                      <option value="LP">LP (Inversor)</option>
                    </select>
                  </td>

                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <input
                        type="number"
                        step="1"
                        min="0"
                        max="100"
                        value={pt.capitalSharePercent}
                        onChange={(e) =>
                          updatePartner(pt.id, {
                            capitalSharePercent: Math.max(
                              0,
                              parseFloat(e.target.value) || 0
                            ),
                          })
                        }
                        className="w-16 rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-1 text-right text-xs tabular-nums text-zinc-900 focus:border-[#2563EB] focus:bg-white focus:outline-none"
                      />
                      <span className="text-[11px] text-zinc-400">%</span>
                    </div>
                  </td>

                  <td className="px-3 py-2 text-right tabular-nums text-zinc-700 whitespace-nowrap">
                    {formatCurrency(
                      conv(res?.capitalContributed ?? 0),
                      displayCurrency
                    )}
                  </td>

                  <td className="px-3 py-2 text-right tabular-nums font-medium text-zinc-900 whitespace-nowrap">
                    {formatCurrency(
                      conv(res?.totalDistributed ?? 0),
                      displayCurrency
                    )}
                  </td>

                  <td
                    className={`px-3 py-2 text-right tabular-nums font-semibold whitespace-nowrap ${
                      netPos ? "text-[#10B981]" : "text-[#EF4444]"
                    }`}
                  >
                    {formatCurrency(conv(res?.netProfit ?? 0), displayCurrency, {
                      signed: true,
                    })}
                  </td>

                  <td className="px-3 py-2 text-right tabular-nums font-semibold text-zinc-950 whitespace-nowrap">
                    {res?.moic !== null && res?.moic !== undefined
                      ? `${res.moic.toFixed(2)}x`
                      : "—"}
                  </td>

                  <td className="px-3 py-2 text-right tabular-nums font-semibold text-zinc-950 whitespace-nowrap">
                    {formatPercent(res?.irrAnnual ?? null)}
                  </td>

                  <td className="px-3 py-2 text-right tabular-nums text-zinc-500 whitespace-nowrap">
                    {(res?.profitSharePercent ?? 0).toFixed(1)}%
                  </td>

                  <td className="px-2 py-2 text-center">
                    <button
                      type="button"
                      disabled={config.partners.length <= 1}
                      onClick={() => removePartner(pt.id)}
                      title="Eliminar socio"
                      className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-red-50 hover:text-[#EF4444] disabled:opacity-30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>

          <tfoot>
            <tr className="border-t-2 border-[#E5E7EB] bg-[#FAFAFA] font-semibold text-zinc-950">
              <td className="px-4 py-2.5" colSpan={2}>
                Total Proyecto ({config.partners.length} socios)
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">
                {capEval.totalCapitalSharePercent.toFixed(1)}%
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">
                {formatCurrency(conv(capEval.totalContributed), displayCurrency)}
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">
                {formatCurrency(conv(capEval.totalDistributed), displayCurrency)}
              </td>
              <td
                className={`px-3 py-2.5 text-right tabular-nums ${
                  capEval.totalNetProfit >= 0
                    ? "text-[#10B981]"
                    : "text-[#EF4444]"
                }`}
              >
                {formatCurrency(conv(capEval.totalNetProfit), displayCurrency, {
                  signed: true,
                })}
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">
                {capEval.totalContributed > 0
                  ? `${(capEval.totalDistributed / capEval.totalContributed).toFixed(2)}x`
                  : "—"}
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">
                {formatPercent(evaluation.forecastIRRAnnual)}
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">100.0%</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
