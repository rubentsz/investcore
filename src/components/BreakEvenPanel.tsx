"use client";

import React, { useMemo, useSyncExternalStore } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  CurrencyCode,
  ExchangeRates,
  InvestmentProject,
  ProjectEvaluation,
} from "@/types/investcore";
import { calculateFourLevelBreakEven } from "@/lib/finance-engine";
import {
  convertAmount,
  formatAxisCurrency,
  formatCurrency,
} from "@/lib/currency";
import { FinanceTerm } from "./FinanceTerm";

interface BreakEvenPanelProps {
  project: InvestmentProject;
  evaluation: ProjectEvaluation;
  displayCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
}

const emptySubscribe = () => () => {};

interface ResolvedMarker {
  id: string;
  code: string;
  shortName: string;
  label: string;
  description: string;
  value: number;
  safety: number | null;
  color: string;
  rawPct: number;
  displayPct: number;
}

/**
 * Resolves horizontal collisions between N1..N4 marker labels on the thermometer
 * so closely spaced thresholds never overlap visually.
 */
function resolveHorizontalMarkers(
  items: Omit<ResolvedMarker, "displayPct">[]
): ResolvedMarker[] {
  const MIN_SEP = 9.5;
  const sorted = items
    .map((it) => ({ ...it, displayPct: Math.max(4, Math.min(96, it.rawPct)) }))
    .toSorted((a, b) => a.rawPct - b.rawPct);

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].displayPct < sorted[i - 1].displayPct + MIN_SEP) {
      sorted[i].displayPct = sorted[i - 1].displayPct + MIN_SEP;
    }
  }
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (i === sorted.length - 1) {
      if (sorted[i].displayPct > 96) sorted[i].displayPct = 96;
    } else if (sorted[i].displayPct > sorted[i + 1].displayPct - MIN_SEP) {
      sorted[i].displayPct = Math.max(4, sorted[i + 1].displayPct - MIN_SEP);
    }
  }
  return sorted;
}

export function BreakEvenPanel({
  project,
  evaluation,
  displayCurrency,
  exchangeRates,
}: BreakEvenPanelProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const be = useMemo(
    () => calculateFourLevelBreakEven(project, evaluation),
    [project, evaluation]
  );

  const conv = (amount: number) =>
    convertAmount(amount, project.currency, displayCurrency, exchangeRates);

  const rows = [
    {
      id: "operativo",
      code: "N1",
      shortName: "Operativo",
      label: "1. Equilibrio Operativo (EBITDA = 0)",
      description: "Cubre costos variables y gastos fijos operativos mensuales.",
      value: be.peOperativo,
      safety: be.safetyOperativoPct,
      color: "#10B981",
    },
    {
      id: "contable",
      code: "N2",
      shortName: "Contable",
      label: "2. Equilibrio Contable (EBIT = 0)",
      description: "Cubre operación, depreciación implícita e intereses.",
      value: be.peContable,
      safety: be.safetyContablePct,
      color: "#0EA5E9",
    },
    {
      id: "caja",
      code: "N3",
      shortName: "Caja / Deuda",
      label: "3. Equilibrio de Caja / Deuda (FCFE = 0)",
      description:
        "Cubre operación, servicio total de deuda e impuestos sin déficit.",
      value: be.peCajaDeuda,
      safety: be.safetyCajaPct,
      color: "#F59E0B",
    },
    {
      id: "inversion",
      code: "N4",
      shortName: "Inversión (VAN=0)",
      label: "4. Equilibrio de Inversión (VAN = 0)",
      description:
        "Nivel mínimo mensual para recuperar el capital y rendir el WACC.",
      value: be.peInversion,
      safety: be.safetyInversionPct,
      color: "#2563EB",
    },
  ];

  const scaleMax = Math.max(be.scaleMax, be.currentMonthlySales * 1.15, 1);
  const toPct = (v: number | null) =>
    v === null || !Number.isFinite(v)
      ? null
      : Math.max(0, Math.min(100, (v / scaleMax) * 100));

  const currentPinPct = toPct(be.currentMonthlySales) ?? 0;
  const clampedCurrentBadgePct = Math.max(12, Math.min(88, currentPinPct));

  const resolvedMarkers = resolveHorizontalMarkers(
    rows
      .filter((r): r is typeof r & { value: number } => r.value !== null)
      .map((r) => ({
        ...r,
        rawPct: toPct(r.value) ?? 0,
      }))
  );

  const chartData = be.curve.map((pt) => ({
    ventas: conv(pt.sales),
    ingresos: conv(pt.ingresos),
    costosOperativos: conv(pt.costosOperativos),
    salidasTotales: conv(pt.salidasTotales),
  }));

  if (be.currentMonthlySales <= 0) {
    return (
      <div className="rounded-lg border border-dashed border-[#E5E7EB] bg-[#FAFAFA] p-6 text-center text-xs text-zinc-500">
        El análisis de 4 niveles de equilibrio requiere flujos de ingresos
        operativos recurrentes.
      </div>
    );
  }

  return (
    <section className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] pb-3.5">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-zinc-950">
            <FinanceTerm
              termKey="punto-equilibrio"
              label="Punto de Equilibrio en 4 Niveles"
            />
          </h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            Compara tus ingresos mensuales en régimen contra los 4 umbrales de
            supervivencia y creación de valor ({displayCurrency}).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1 text-zinc-600 tabular-nums">
            Margen Contribución:{" "}
            <strong className="text-zinc-950">
              {(be.contributionMarginRatio * 100).toFixed(1)}%
            </strong>
          </span>
          <span className="rounded-md border border-blue-200 bg-blue-50/50 px-2.5 py-1 text-[#2563EB] tabular-nums">
            Ingreso Régimen:{" "}
            <strong className="font-semibold">
              {formatCurrency(conv(be.currentMonthlySales), displayCurrency, {
                compact: true,
              })}
              /mes
            </strong>
          </span>
        </div>
      </div>

      {/* 4-Level Proportional Thermometer with Collision-Free Markers */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
          <span>Termómetro de Umbrales Mensuales</span>
          <span className="tabular-nums">
            Escala: 0 →{" "}
            {formatCurrency(conv(scaleMax), displayCurrency, { compact: true })}
            /mes
          </span>
        </div>

        <div className="relative pt-8 pb-9">
          {/* Base Track */}
          <div className="h-3.5 w-full rounded-full bg-zinc-100 border border-[#E5E7EB] overflow-hidden relative">
            <div
              className="h-full bg-emerald-500/20 border-r-2 border-[#10B981]"
              style={{ width: `${currentPinPct}%` }}
            />
            {/* Exact ticks on track */}
            {resolvedMarkers.map((m) => (
              <span
                key={`tick-${m.id}`}
                className="absolute top-0 bottom-0 w-0.5"
                style={{ left: `${m.rawPct}%`, backgroundColor: m.color }}
              />
            ))}
          </div>

          {/* Current Sales Pin (clamped horizontally) */}
          <div
            className="absolute top-0 -translate-x-1/2 flex flex-col items-center"
            style={{ left: `${clampedCurrentBadgePct}%` }}
          >
            <span className="whitespace-nowrap rounded bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-white tabular-nums shadow-sm">
              Actual:{" "}
              {formatCurrency(conv(be.currentMonthlySales), displayCurrency, {
                compact: true,
              })}
            </span>
          </div>
          <div
            className="absolute top-5 h-3 w-0.5 -translate-x-1/2 bg-zinc-900"
            style={{ left: `${currentPinPct}%` }}
          />

          {/* Collision-Resolved Bottom Badges (N1..N4) */}
          {resolvedMarkers.map((m) => (
            <div
              key={m.id}
              className="absolute bottom-0 -translate-x-1/2 flex flex-col items-center"
              style={{ left: `${m.displayPct}%` }}
              title={`${m.label}: ${formatCurrency(conv(m.value), displayCurrency)}/mes`}
            >
              <span
                className="h-2 w-0.5"
                style={{ backgroundColor: m.color }}
              />
              <span
                className="rounded border bg-white px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
                style={{ color: m.color, borderColor: `${m.color}40` }}
              >
                {m.code}
              </span>
            </div>
          ))}
        </div>

        {/* Clean Non-Overlapping Legend Strip */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-[11px]">
          {rows.map((r) => (
            <span key={`leg-${r.id}`} className="inline-flex items-center gap-1.5 text-zinc-600">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: r.color }}
              />
              <strong className="font-semibold text-zinc-800">{r.code}:</strong>
              <span>{r.shortName}</span>
              <span className="tabular-nums text-zinc-500">
                (
                {r.value !== null
                  ? formatCurrency(conv(r.value), displayCurrency, { compact: true })
                  : "N/D"}
                )
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* Main Grid: Table + Crossover Chart */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Table */}
        <div className="lg:col-span-7">
          <div
            tabIndex={0}
            role="region"
            aria-label="Tabla de punto de equilibrio de 4 niveles y márgenes de seguridad"
            className="investcore-scroll overflow-x-auto rounded-md border border-[#E5E7EB] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30"
          >
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-[#FAFAFA] border-b border-[#E5E7EB] text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-3.5 py-2.5">Nivel</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">
                    Venta Req. / Mes
                  </th>
                  <th className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    <FinanceTerm
                      termKey="margen-seguridad"
                      label="Margen Seg."
                      showIcon={false}
                      align="right"
                    />
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {rows.map((row) => {
                  const positive = row.safety !== null && row.safety >= 0;
                  return (
                    <tr key={row.id} className="bg-white hover:bg-[#FAFAFA]">
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: row.color }}
                          />
                          <span className="font-medium text-zinc-900">
                            {row.label}
                          </span>
                        </div>
                        <p className="mt-0.5 pl-4 text-[11px] text-zinc-500">
                          {row.description}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-zinc-900 whitespace-nowrap">
                        {row.value !== null
                          ? formatCurrency(conv(row.value), displayCurrency)
                          : "—"}
                      </td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                        {row.safety !== null ? (
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              positive
                                ? "bg-emerald-50 text-[#10B981]"
                                : "bg-red-50 text-[#EF4444]"
                            }`}
                          >
                            {row.safety >= 0 ? "+" : ""}
                            {row.safety.toFixed(1)}%
                          </span>
                        ) : (
                          <span className="text-zinc-400">N/A</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Crossover Curve */}
        <div className="lg:col-span-5 flex flex-col rounded-md border border-[#E5E7EB] bg-[#FAFAFA]/40 p-3.5">
          <div className="mb-2 text-xs font-semibold text-zinc-900">
            Curva de Cruce: Ingresos vs. Costos Totales
          </div>
          <div className="h-[235px] w-full min-w-0">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={chartData}
                  margin={{ top: 8, right: 14, left: 4, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#E5E7EB"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="ventas"
                    minTickGap={28}
                    tickFormatter={(v: number) =>
                      formatAxisCurrency(v, displayCurrency)
                    }
                    tick={{ fontSize: 10, fill: "#71717A" }}
                    axisLine={{ stroke: "#E5E7EB" }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v: number) =>
                      formatAxisCurrency(v, displayCurrency)
                    }
                    tick={{ fontSize: 10, fill: "#71717A" }}
                    axisLine={false}
                    tickLine={false}
                    width={70}
                  />
                  <Tooltip
                    labelFormatter={(v) =>
                      `Ventas: ${formatCurrency(Number(v), displayCurrency)}/m`
                    }
                    formatter={(v) =>
                      typeof v === "number"
                        ? formatCurrency(v, displayCurrency)
                        : "—"
                    }
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      border: "1px solid #E5E7EB",
                      borderRadius: "8px",
                      fontSize: "11px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "10px", paddingTop: "6px" }} />
                  <ReferenceLine
                    x={conv(be.currentMonthlySales)}
                    stroke="#18181B"
                    strokeDasharray="3 3"
                  />
                  <Line
                    type="monotone"
                    dataKey="ingresos"
                    name="Ingresos"
                    stroke="#10B981"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="costosOperativos"
                    name="Costos Operativos"
                    stroke="#F59E0B"
                    strokeWidth={1.75}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="salidasTotales"
                    name="Salidas + Deuda"
                    stroke="#EF4444"
                    strokeWidth={1.75}
                    strokeDasharray="4 3"
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full animate-pulse rounded bg-zinc-100" />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
