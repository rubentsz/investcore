"use client";

import React, { useMemo, useState } from "react";
import type {
  CurrencyCode,
  ExchangeRates,
  InvestmentProject,
  ProjectEvaluation,
  SankeyCutKey,
  SankeyItem,
} from "@/types/investcore";
import { calculateSankeyFlows } from "@/lib/finance-engine";
import { convertAmount, formatCurrency } from "@/lib/currency";

interface MoneyFlowSankeyProps {
  project: InvestmentProject;
  evaluation: ProjectEvaluation;
  displayCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
}

const CUT_OPTIONS: Array<{ key: SankeyCutKey; label: string }> = [
  { key: "m0", label: "Mes 0 (Inversión)" },
  { key: "y1", label: "Año 1" },
  { key: "regime", label: "Año Régimen" },
  { key: "total", label: "Total Horizonte" },
];

const TONE_COLOR: Record<SankeyItem["tone"], { stroke: string; fill: string; badge: string }> = {
  inflow: {
    stroke: "#2563EB",
    fill: "#DBEAFE",
    badge: "bg-blue-50 text-[#2563EB] border-blue-200",
  },
  cost: {
    stroke: "#F59E0B",
    fill: "#FEF3C7",
    badge: "bg-amber-50 text-amber-700 border-amber-200",
  },
  finance: {
    stroke: "#7C3AED",
    fill: "#EDE9FE",
    badge: "bg-violet-50 text-violet-700 border-violet-200",
  },
  tax: {
    stroke: "#64748B",
    fill: "#E2E8F0",
    badge: "bg-slate-100 text-slate-700 border-slate-200",
  },
  positive: {
    stroke: "#10B981",
    fill: "#D1FAE5",
    badge: "bg-emerald-50 text-[#10B981] border-emerald-200",
  },
  negative: {
    stroke: "#EF4444",
    fill: "#FEE2E2",
    badge: "bg-red-50 text-[#EF4444] border-red-200",
  },
};

interface PositionedNode {
  item: SankeyItem;
  y: number;
  h: number;
}

function layoutColumn(
  items: SankeyItem[],
  topY: number,
  usableH: number,
  gap: number
): PositionedNode[] {
  const valid = items.filter((it) => it.amount > 0);
  if (valid.length === 0) return [];
  const total = valid.reduce((s, it) => s + it.amount, 0) || 1;
  const totalGap = gap * Math.max(0, valid.length - 1);
  const availH = Math.max(40, usableH - totalGap);

  const rawHeights = valid.map((it) => Math.max(16, (it.amount / total) * availH));
  const rawSum = rawHeights.reduce((s, h) => s + h, 0);
  const scale = rawSum > availH ? availH / rawSum : 1;

  let cursor = topY;
  return valid.map((item, idx) => {
    const h = Math.max(12, rawHeights[idx] * scale);
    const node = { item, y: cursor, h };
    cursor += h + gap;
    return node;
  });
}

function buildRibbons(
  nodes: PositionedNode[],
  centerY: number,
  centerTotalH: number,
  x0: number,
  x1: number,
  direction: "toCenter" | "fromCenter"
): Array<{ node: PositionedNode; path: string }> {
  const sumH = nodes.reduce((s, n) => s + n.h, 0) || 1;
  const mx = (x0 + x1) / 2;
  const result: Array<{ node: PositionedNode; path: string }> = [];
  let cursor = centerY;

  for (const node of nodes) {
    const centerSliceH = (node.h / sumH) * centerTotalH;
    const y0Start = direction === "toCenter" ? node.y : cursor;
    const y0End = direction === "toCenter" ? node.y + node.h : cursor + centerSliceH;
    const y1Start = direction === "toCenter" ? cursor : node.y;
    const y1End = direction === "toCenter" ? cursor + centerSliceH : node.y + node.h;
    cursor += centerSliceH;
    const path = `M ${x0} ${y0Start} C ${mx} ${y0Start}, ${mx} ${y1Start}, ${x1} ${y1Start} L ${x1} ${y1End} C ${mx} ${y1End}, ${mx} ${y0End}, ${x0} ${y0End} Z`;
    result.push({ node, path });
  }
  return result;
}

export function MoneyFlowSankey({
  project,
  evaluation,
  displayCurrency,
  exchangeRates,
}: MoneyFlowSankeyProps) {
  const [cut, setCut] = useState<SankeyCutKey>("total");
  const [activeId, setActiveId] = useState<string | null>(null);

  const data = useMemo(
    () => calculateSankeyFlows(project, evaluation, cut),
    [project, evaluation, cut]
  );

  const conv = (amount: number) =>
    convertAmount(amount, project.currency, displayCurrency, exchangeRates);

  const svgWidth = 820;
  const svgHeight = 320;
  const topY = 24;
  const usableH = svgHeight - 48;
  const leftX = 18;
  const leftW = 14;
  const centerX = svgWidth / 2 - 7;
  const centerW = 14;
  const rightX = svgWidth - 32;
  const rightW = 14;

  const leftNodes = layoutColumn(data.sources, topY, usableH, 12);
  const rightNodes = layoutColumn(data.uses, topY, usableH, 12);

  const centerTotalH = Math.max(
    leftNodes.reduce((s, n) => s + n.h, 0),
    rightNodes.reduce((s, n) => s + n.h, 0),
    60
  );
  const centerY = topY + Math.max(0, (usableH - centerTotalH) / 2);

  const leftRibbons = buildRibbons(
    leftNodes,
    centerY,
    centerTotalH,
    leftX + leftW,
    centerX,
    "toCenter"
  );

  const rightRibbons = buildRibbons(
    rightNodes,
    centerY,
    centerTotalH,
    centerX + centerW,
    rightX,
    "fromCenter"
  );

  const allItems = [...data.sources, ...data.uses];
  const hoveredItem =
    allItems.find((it) => it.id === activeId) ?? data.uses[data.uses.length - 1] ?? null;

  return (
    <section className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-4">
      {/* Header + Temporal Cut Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3.5">
        <div>
          <h3 className="text-sm font-semibold text-zinc-950">
            Flujo del Dinero (Diagrama Sankey)
          </h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            Origen y destino proporcional de cada {displayCurrency} en{" "}
            <strong className="font-medium text-zinc-800">{data.cutLabel}</strong>.
          </p>
        </div>

        <div
          className="inline-flex flex-wrap items-center rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-0.5"
          role="group"
          aria-label="Corte temporal del diagrama Sankey"
        >
          {CUT_OPTIONS.map((opt) => {
            const active = cut === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  setCut(opt.key);
                  setActiveId(null);
                }}
                className={`rounded px-2.5 py-1 text-[11px] font-medium transition-all ${
                  active
                    ? "bg-white text-zinc-950 shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    : "text-zinc-500 hover:text-zinc-900"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5">
          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            Entradas / Fuentes
          </div>
          <div className="mt-0.5 text-sm font-semibold tabular-nums text-[#2563EB]">
            {formatCurrency(conv(data.totalInflow), displayCurrency)}
          </div>
        </div>
        <div className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5">
          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            Salidas / Aplicaciones
          </div>
          <div className="mt-0.5 text-sm font-semibold tabular-nums text-zinc-900">
            {formatCurrency(conv(data.totalOutflow), displayCurrency)}
          </div>
        </div>
        <div className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5">
          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            Resultado Neto del Corte
          </div>
          <div
            className={`mt-0.5 text-sm font-semibold tabular-nums ${
              data.netFlow >= 0 ? "text-[#10B981]" : "text-[#EF4444]"
            }`}
          >
            {formatCurrency(conv(data.netFlow), displayCurrency, {
              signed: true,
            })}
          </div>
        </div>
      </div>

      {/* Pure SVG Proportional Sankey */}
      <div className="w-full overflow-x-auto investcore-scroll">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full min-w-[620px] h-auto select-none"
          role="img"
          aria-label={`Diagrama Sankey de flujo de dinero para ${data.cutLabel}`}
        >
          {/* Left Ribbons (Sources -> Pool) */}
          {leftRibbons.map(({ node, path }) => {
            const palette = TONE_COLOR[node.item.tone];
            const isDimmed = activeId !== null && activeId !== node.item.id;
            return (
              <path
                key={`lr-${node.item.id}`}
                d={path}
                fill={palette.stroke}
                fillOpacity={isDimmed ? 0.1 : 0.24}
                className="transition-opacity duration-150 cursor-pointer"
                onMouseEnter={() => setActiveId(node.item.id)}
                onMouseLeave={() => setActiveId(null)}
              />
            );
          })}

          {/* Right Ribbons (Pool -> Uses) */}
          {rightRibbons.map(({ node, path }) => {
            const palette = TONE_COLOR[node.item.tone];
            const isDimmed = activeId !== null && activeId !== node.item.id;
            return (
              <path
                key={`rr-${node.item.id}`}
                d={path}
                fill={palette.stroke}
                fillOpacity={isDimmed ? 0.1 : 0.26}
                className="transition-opacity duration-150 cursor-pointer"
                onMouseEnter={() => setActiveId(node.item.id)}
                onMouseLeave={() => setActiveId(null)}
              />
            );
          })}

          {/* Center Pool Bar */}
          <rect
            x={centerX}
            y={centerY}
            width={centerW}
            height={centerTotalH}
            rx={3}
            fill="#18181B"
          />
          <text
            x={centerX + centerW / 2}
            y={centerY - 8}
            textAnchor="middle"
            className="fill-zinc-500 text-[10px] font-semibold uppercase tracking-wider"
          >
            Caja del Proyecto
          </text>

          {/* Left Source Nodes & Labels */}
          {leftNodes.map((node) => {
            const palette = TONE_COLOR[node.item.tone];
            const midY = node.y + node.h / 2;
            const isActive = activeId === node.item.id;
            return (
              <g
                key={`ln-${node.item.id}`}
                className="cursor-pointer"
                onMouseEnter={() => setActiveId(node.item.id)}
                onMouseLeave={() => setActiveId(null)}
              >
                <rect
                  x={leftX}
                  y={node.y}
                  width={leftW}
                  height={node.h}
                  rx={3}
                  fill={palette.stroke}
                  opacity={isActive ? 1 : 0.88}
                />
                <text
                  x={leftX + leftW + 10}
                  y={midY - 2}
                  className="fill-zinc-900 text-[11px] font-semibold"
                >
                  {node.item.label}
                </text>
                <text
                  x={leftX + leftW + 10}
                  y={midY + 11}
                  className="fill-zinc-500 text-[10px] font-mono"
                >
                  {formatCurrency(conv(node.item.amount), displayCurrency, {
                    compact: true,
                  })}{" "}
                  ({node.item.sharePct.toFixed(1)}%)
                </text>
              </g>
            );
          })}

          {/* Right Use Nodes & Labels */}
          {rightNodes.map((node) => {
            const palette = TONE_COLOR[node.item.tone];
            const midY = node.y + node.h / 2;
            const isActive = activeId === node.item.id;
            return (
              <g
                key={`rn-${node.item.id}`}
                className="cursor-pointer"
                onMouseEnter={() => setActiveId(node.item.id)}
                onMouseLeave={() => setActiveId(null)}
              >
                <rect
                  x={rightX}
                  y={node.y}
                  width={rightW}
                  height={node.h}
                  rx={3}
                  fill={palette.stroke}
                  opacity={isActive ? 1 : 0.88}
                />
                <text
                  x={rightX - 10}
                  y={midY - 2}
                  textAnchor="end"
                  className="fill-zinc-900 text-[11px] font-semibold"
                >
                  {node.item.label}
                </text>
                <text
                  x={rightX - 10}
                  y={midY + 11}
                  textAnchor="end"
                  className="fill-zinc-500 text-[10px] font-mono"
                >
                  {formatCurrency(conv(node.item.amount), displayCurrency, {
                    compact: true,
                  })}{" "}
                  ({node.item.sharePct.toFixed(1)}%)
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Interactive Inspector Footer */}
      {hoveredItem && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                TONE_COLOR[hoveredItem.tone].badge
              }`}
            >
              {hoveredItem.label}
            </span>
            <span className="text-zinc-600 truncate">
              {hoveredItem.description}
            </span>
          </div>
          <div className="font-semibold tabular-nums text-zinc-950 whitespace-nowrap">
            {formatCurrency(conv(hoveredItem.amount), displayCurrency)}{" "}
            <span className="text-zinc-400 font-normal">
              ({hoveredItem.sharePct.toFixed(1)}%)
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
