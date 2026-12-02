"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download } from "lucide-react";
import type {
  CurrencyCode,
  ExchangeRates,
  InvestmentProject,
} from "@/types/investcore";
import { calculateDebtAmortization, calculateLTV } from "@/lib/finance-engine";
import {
  convertAmount,
  formatAxisCurrency,
  formatCurrency,
  formatPercent,
} from "@/lib/currency";
import { FinanceTerm } from "./FinanceTerm";

interface DebtAmortizationPanelProps {
  project: InvestmentProject;
  displayCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
}

const emptySubscribe = () => () => {};

export function DebtAmortizationPanel({
  project,
  displayCurrency,
  exchangeRates,
}: DebtAmortizationPanelProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [showFullTerm, setShowFullTerm] = useState(false);

  const debtAmount = project.debtAmount ?? 0;
  const loanRate =
    project.loanRateAnnual ?? Number(project.templateParams.annualLoanRate ?? 7.5);
  const loanTerm =
    project.loanTermMonths ?? Number(project.templateParams.loanTermMonths ?? 180);
  const loanGrace =
    project.loanGraceMonths ?? Number(project.templateParams.loanGraceMonths ?? 0);
  const horizonMonths = Math.max(1, project.periods.length - 1);

  const schedule = useMemo(
    () =>
      debtAmount > 0
        ? calculateDebtAmortization(
            debtAmount,
            loanRate,
            loanTerm,
            horizonMonths,
            loanGrace
          )
        : null,
    [debtAmount, loanRate, loanTerm, horizonMonths, loanGrace]
  );

  const conv = (amount: number) =>
    convertAmount(amount, project.currency, displayCurrency, exchangeRates);

  if (!schedule) {
    return (
      <div className="rounded-lg border border-dashed border-[#E5E7EB] bg-[#FAFAFA] p-8 text-center">
        <h3 className="text-sm font-semibold text-zinc-900">
          Sin financiamiento de deuda configurado (LTV 0%)
        </h3>
        <p className="mt-1 text-xs text-zinc-500">
          Este proyecto se financia 100% con capital propio. Al crear un proyecto
          con financiamiento (&gt; 0%), aquí verás la tabla completa de
          amortización en Sistema Francés.
        </p>
      </div>
    );
  }

  const ltv =
    project.propertyValue && project.propertyValue > 0
      ? calculateLTV(debtAmount, project.propertyValue)
      : null;

  const visibleRows = showFullTerm
    ? schedule.rows
    : schedule.rows.slice(0, Math.min(horizonMonths, schedule.rows.length));

  const chartData = schedule.rows
    .filter((_, idx) => idx === 0 || (idx + 1) % Math.max(1, Math.floor(schedule.rows.length / 24)) === 0 || idx === schedule.rows.length - 1)
    .map((r) => ({
      mes: `M${r.month}`,
      interes: conv(r.interest),
      capital: conv(r.principal),
      saldo: conv(r.closingBalance),
    }));

  const exportDebtCsv = () => {
    const headers = [
      "Mes",
      "Tipo",
      `Saldo Inicial (${displayCurrency})`,
      `Cuota Total (${displayCurrency})`,
      `Interes (${displayCurrency})`,
      `Amortizacion Capital (${displayCurrency})`,
      `Saldo Final (${displayCurrency})`,
    ];
    const fmt = (n: number) => {
      const c = conv(n);
      return displayCurrency === "PYG" ||
        displayCurrency === "COP" ||
        displayCurrency === "CLP"
        ? String(Math.round(c))
        : c.toFixed(2);
    };
    const rows = schedule.rows.map((r) =>
      [
        r.month,
        r.isGrace ? "Gracia (Solo Interes)" : "Amortizacion",
        fmt(r.openingBalance),
        fmt(r.payment),
        fmt(r.interest),
        fmt(r.principal),
        fmt(r.closingBalance),
      ].join(",")
    );
    const blob = new Blob(["\uFEFF" + [headers.join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `amortizacion-${project.id}-${displayCurrency}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-3.5">
          <div className="text-[11px] text-zinc-500">Monto Financiado</div>
          <div className="mt-1 text-sm font-semibold tabular-nums text-zinc-950">
            {formatCurrency(conv(schedule.principalAmount), displayCurrency)}
          </div>
          {ltv !== null && (
            <div className="text-[10px] text-zinc-400">
              <FinanceTerm termKey="ltv" label="LTV" showIcon={false} />:{" "}
              {formatPercent(ltv)}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-[#E5E7EB] bg-white p-3.5">
          <div className="text-[11px] text-zinc-500">Cuota Mensual Fija</div>
          <div className="mt-1 text-sm font-semibold tabular-nums text-[#2563EB]">
            {formatCurrency(conv(schedule.monthlyPayment), displayCurrency)}
          </div>
          <div className="text-[10px] text-zinc-400">
            {schedule.graceMonths > 0
              ? `${schedule.graceMonths}m gracia (${formatCurrency(conv(schedule.monthlyGraceInterest), displayCurrency)}/m) + ${schedule.termMonths - schedule.graceMonths} cuotas`
              : `Sistema Francés (${schedule.termMonths} cuotas)`}
          </div>
        </div>

        <div className="rounded-lg border border-[#E5E7EB] bg-white p-3.5">
          <div className="text-[11px] text-zinc-500">Tasa Nominal Anual</div>
          <div className="mt-1 text-sm font-semibold tabular-nums text-zinc-950">
            {schedule.annualRatePercent.toFixed(2)}%
          </div>
          <div className="text-[10px] text-zinc-400">
            {(schedule.annualRatePercent / 12).toFixed(3)}% mensual
          </div>
        </div>

        <div className="rounded-lg border border-[#E5E7EB] bg-white p-3.5">
          <div className="text-[11px] text-zinc-500">Total Intereses</div>
          <div className="mt-1 text-sm font-semibold tabular-nums text-[#EF4444]">
            {formatCurrency(conv(schedule.totalInterest), displayCurrency)}
          </div>
          <div className="text-[10px] text-zinc-400">
            Costo financiero total
          </div>
        </div>

        <div className="rounded-lg border border-[#E5E7EB] bg-white p-3.5">
          <div className="text-[11px] text-zinc-500">
            Saldo al Mes {horizonMonths}
          </div>
          <div className="mt-1 text-sm font-semibold tabular-nums text-zinc-950">
            {formatCurrency(
              conv(schedule.remainingBalanceAtHorizon),
              displayCurrency
            )}
          </div>
          <div className="text-[10px] text-zinc-400">
            Deuda remanente al cierre
          </div>
        </div>
      </section>

      {/* Amortization Chart */}
      <section className="rounded-lg border border-[#E5E7EB] bg-white p-5">
        <h3 className="mb-3 text-xs font-semibold text-zinc-900">
          Composición de la Cuota Mensual: Capital vs. Intereses ({displayCurrency})
        </h3>
        <div className="h-[220px] w-full min-w-0">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 6, right: 12, left: 4, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#F1F5F9"
                  vertical={false}
                />
                <XAxis
                  dataKey="mes"
                  minTickGap={24}
                  tick={{ fontSize: 11, fill: "#71717A" }}
                  axisLine={{ stroke: "#E5E7EB" }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v: number) =>
                    formatAxisCurrency(v, displayCurrency)
                  }
                  tick={{ fontSize: 11, fill: "#71717A" }}
                  axisLine={false}
                  tickLine={false}
                  width={72}
                />
                <Tooltip
                  formatter={(v) =>
                    typeof v === "number"
                      ? formatCurrency(v, displayCurrency)
                      : "—"
                  }
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    border: "1px solid #E5E7EB",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Area
                  type="monotone"
                  dataKey="capital"
                  stackId="1"
                  name="Amortización Capital"
                  stroke="#2563EB"
                  fill="#2563EB"
                  fillOpacity={0.2}
                />
                <Area
                  type="monotone"
                  dataKey="interes"
                  stackId="1"
                  name="Interés Mensual"
                  stroke="#EF4444"
                  fill="#EF4444"
                  fillOpacity={0.18}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full w-full animate-pulse rounded bg-[#FAFAFA]" />
          )}
        </div>
      </section>

      {/* Schedule Table */}
      <section className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] px-4 py-3">
          <div>
            <h3 className="text-xs font-semibold text-zinc-950">
              Tabla de Amortización (Sistema Francés)
            </h3>
            <p className="text-[11px] text-zinc-500">
              Mostrando {visibleRows.length} de {schedule.rows.length} cuotas
              mensuales.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {schedule.rows.length > horizonMonths && (
              <button
                type="button"
                onClick={() => setShowFullTerm((v) => !v)}
                className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-[#FAFAFA]"
              >
                {showFullTerm
                  ? `Solo horizonte (${horizonMonths}m)`
                  : `Ver plazo completo (${schedule.rows.length}m)`}
              </button>
            )}
            <button
              type="button"
              onClick={exportDebtCsv}
              className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-[#FAFAFA]"
            >
              <Download className="h-3 w-3 text-zinc-500" />
              Exportar CSV
            </button>
          </div>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Tabla de amortización en sistema francés"
          className="investcore-scroll max-h-[380px] overflow-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30"
        >
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-[#FAFAFA] border-b border-[#E5E7EB] text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-4 py-2">Cuota</th>
                <th className="px-3 py-2 text-right">Saldo Inicial</th>
                <th className="px-3 py-2 text-right">Cuota Fija</th>
                <th className="px-3 py-2 text-right">Interés</th>
                <th className="px-3 py-2 text-right">Capital</th>
                <th className="px-4 py-2 text-right">Saldo Final</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {visibleRows.map((row) => (
                <tr
                  key={row.month}
                  className={
                    row.month === horizonMonths
                      ? "bg-blue-50/50 font-medium"
                      : "bg-white hover:bg-[#FAFAFA]"
                  }
                >
                  <td className="px-4 py-2 tabular-nums text-zinc-700">
                    Mes {row.month}
                    {row.isGrace && (
                      <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-semibold text-amber-800">
                        Gracia
                      </span>
                    )}
                    {row.month === horizonMonths && (
                      <span className="ml-1.5 rounded bg-blue-100 px-1.5 py-0.5 text-[9px] font-semibold text-[#2563EB]">
                        Horizonte
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-zinc-600">
                    {formatCurrency(conv(row.openingBalance), displayCurrency)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums font-medium text-zinc-900">
                    {formatCurrency(conv(row.payment), displayCurrency)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-[#EF4444]">
                    {formatCurrency(conv(row.interest), displayCurrency)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-[#10B981]">
                    {formatCurrency(conv(row.principal), displayCurrency)}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums text-zinc-800">
                    {formatCurrency(conv(row.closingBalance), displayCurrency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
