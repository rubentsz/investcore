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

const TONE_COLOR: Record<
  SankeyItem["tone"],
  { stroke: string; fill: string; badge: string }
> = {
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
  labelY: number;
}

function truncateSvgLabel(text: string, maxChars = 26): string {
  return text.length > maxChars ? `${text.slice(0, maxChars - 1)}…` : text;
}

/**
 * Computes bar positions and resolves vertical label collisions so adjacent
 * two-line labels never overlap regardless of how thin a bar is.
 */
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
  const availH = Math.max(60, usableH - totalGap);

  const rawHeights = valid.map((it) =>
    Math.max(18, (it.amount / total) * availH)
  );
  const rawSum = rawHeights.reduce((s, h) => s + h, 0);
  const scale = rawSum > availH ? availH / rawSum : 1;

  const totalColumnH =
    rawHeights.reduce((s, h) => s + Math.max(12, h * scale), 0) + totalGap;
  let cursor = topY + Math.max(0, (usableH - totalColumnH) / 2);

  const nodes: PositionedNode[] = valid.map((item, idx) => {
    const h = Math.max(12, rawHeights[idx] * scale);
    const node: PositionedNode = {
      item,
      y: cursor,
      h,
      labelY: cursor + h / 2,
    };
    cursor += h + gap;
    return node;
  });

  // Deterministic vertical collision avoidance for two-line SVG labels (min 38px apart)
  const MIN_LABEL_GAP = 38;
  const minY = topY + 14;
  const maxY = topY + usableH - 12;

  for (let i = 0; i < nodes.length; i++) {
    if (i === 0) {
      nodes[i].labelY = Math.max(minY, nodes[i].labelY);
    } else {
      const prevY = nodes[i - 1].labelY;
      if (nodes[i].labelY < prevY + MIN_LABEL_GAP) {
        nodes[i].labelY = prevY + MIN_LABEL_GAP;
      }
    }
  }

  // Push upward from bottom if the last label overflowed maxY
  for (let i = nodes.length - 1; i >= 0; i--) {
    if (i === nodes.length - 1) {
      if (nodes[i].labelY > maxY) nodes[i].labelY = maxY;
    } else {
      const nextY = nodes[i + 1].labelY;
      if (nodes[i].labelY > nextY - MIN_LABEL_GAP) {
        nodes[i].labelY = Math.max(minY, nextY - MIN_LABEL_GAP);
      }
    }
  }

  return nodes;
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
    const y0End =
      direction === "toCenter" ? node.y + node.h : cursor + centerSliceH;
    const y1Start = direction === "toCenter" ? cursor : node.y;
    const y1End =
      direction === "toCenter" ? cursor + centerSliceH : node.y + node.h;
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

  const maxNodesCount = Math.max(
    data.sources.filter((i) => i.amount > 0).length,
    data.uses.filter((i) => i.amount > 0).length,
    3
  );

  // Outer label columns prevent any text from ever overlapping ribbons or center pool
  const svgWidth = 920;
  const topY = 48;
  const usableH = Math.max(240, maxNodesCount * 46);
  const svgHeight = topY + usableH + 26;

  const leftBarX = 228;
  const barW = 14;
  const centerBarX = svgWidth / 2 - barW / 2;
  const rightBarX = svgWidth - 228 - barW;

  const leftNodes = layoutColumn(data.sources, topY, usableH, 14);
  const rightNodes = layoutColumn(data.uses, topY, usableH, 14);

  const centerTotalH = Math.max(
    leftNodes.reduce((s, n) => s + n.h, 0),
    rightNodes.reduce((s, n) => s + n.h, 0),
    72
  );
  const centerY = topY + Math.max(0, (usableH - centerTotalH) / 2);

  const leftRibbons = buildRibbons(
    leftNodes,
    centerY,
    centerTotalH,
    leftBarX + barW,
    centerBarX,
    "toCenter"
  );

  const rightRibbons = buildRibbons(
    rightNodes,
    centerY,
    centerTotalH,
    centerBarX + barW,
    rightBarX,
    "fromCenter"
  );

  const allItems = [...data.sources, ...data.uses];
  const hoveredItem =
    allItems.find((it) => it.id === activeId) ??
    data.uses[data.uses.length - 1] ??
    null;

  return (
    <section className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-4">
      {/* Header + Temporal Cut Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3.5">
        <div className="min-w-0">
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

      {/* Pure SVG Proportional Sankey with Non-Overlapping Outer Labels */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Diagrama Sankey interactivo de flujo de dinero"
        className="w-full overflow-x-auto investcore-scroll focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30"
      >
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full min-w-[700px] h-auto select-none"
          role="img"
          aria-label={`Diagrama Sankey de flujo de dinero para ${data.cutLabel}`}
        >
          {/* Dedicated Top Column Headers (well above bars) */}
          <text
            x={leftBarX - 10}
            y={20}
            textAnchor="end"
            className="fill-zinc-400 text-[10px] font-semibold uppercase tracking-wider"
          >
            Origen / Fuentes
          </text>
          <text
            x={centerBarX + barW / 2}
            y={20}
            textAnchor="middle"
            className="fill-zinc-700 text-[10px] font-semibold uppercase tracking-wider"
          >
            Caja del Proyecto
          </text>
          <text
            x={rightBarX + barW + 10}
            y={20}
            textAnchor="start"
            className="fill-zinc-400 text-[10px] font-semibold uppercase tracking-wider"
          >
            Destino / Aplicaciones
          </text>
          <line
            x1={16}
            y1={30}
            x2={svgWidth - 16}
            y2={30}
            stroke="#F1F5F9"
            strokeWidth={1}
          />

          {/* Left Ribbons (Sources -> Pool) */}
          {leftRibbons.map(({ node, path }) => {
            const palette = TONE_COLOR[node.item.tone];
            const isDimmed = activeId !== null && activeId !== node.item.id;
            return (
              <path
                key={`lr-${node.item.id}`}
                d={path}
                fill={palette.stroke}
                fillOpacity={isDimmed ? 0.08 : 0.24}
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
                fillOpacity={isDimmed ? 0.08 : 0.26}
                className="transition-opacity duration-150 cursor-pointer"
                onMouseEnter={() => setActiveId(node.item.id)}
                onMouseLeave={() => setActiveId(null)}
              />
            );
          })}

          {/* Center Pool Bar */}
          <rect
            x={centerBarX}
            y={centerY}
            width={barW}
            height={centerTotalH}
            rx={3}
            fill="#18181B"
          />

          {/* Left Source Bars & Outer Right-Aligned Labels */}
          {leftNodes.map((node) => {
            const palette = TONE_COLOR[node.item.tone];
            const barMidY = node.y + node.h / 2;
            const isActive = activeId === node.item.id;
            return (
              <g
                key={`ln-${node.item.id}`}
                className="cursor-pointer"
                onMouseEnter={() => setActiveId(node.item.id)}
                onMouseLeave={() => setActiveId(null)}
              >
                <rect
                  x={leftBarX}
                  y={node.y}
                  width={barW}
                  height={node.h}
                  rx={3}
                  fill={palette.stroke}
                  opacity={isActive ? 1 : 0.9}
                />
                {Math.abs(node.labelY - barMidY) > 4 && (
                  <path
                    d={`M ${leftBarX - 2} ${barMidY} L ${leftBarX - 10} ${node.labelY}`}
                    stroke="#D4D4D8"
                    strokeWidth={1}
                    fill="none"
                  />
                )}
                <text
                  x={leftBarX - 14}
                  y={node.labelY - 3}
                  textAnchor="end"
                  className="fill-zinc-900 text-[11px] font-semibold"
                >
                  {truncateSvgLabel(node.item.label, 27)}
                </text>
                <text
                  x={leftBarX - 14}
                  y={node.labelY + 11}
                  textAnchor="end"
                  className="fill-zinc-500 text-[10px] font-mono"
                >
                  {formatCurrency(conv(node.item.amount), displayCurrency, {
                    compact: true,
                  })}{" "}
                  · {node.item.sharePct.toFixed(1)}%
                </text>
              </g>
            );
          })}

          {/* Right Use Bars & Outer Left-Aligned Labels */}
          {rightNodes.map((node) => {
            const palette = TONE_COLOR[node.item.tone];
            const barMidY = node.y + node.h / 2;
            const isActive = activeId === node.item.id;
            return (
              <g
                key={`rn-${node.item.id}`}
                className="cursor-pointer"
                onMouseEnter={() => setActiveId(node.item.id)}
                onMouseLeave={() => setActiveId(null)}
              >
                <rect
                  x={rightBarX}
                  y={node.y}
                  width={barW}
                  height={node.h}
                  rx={3}
                  fill={palette.stroke}
                  opacity={isActive ? 1 : 0.9}
                />
                {Math.abs(node.labelY - barMidY) > 4 && (
                  <path
                    d={`M ${rightBarX + barW + 2} ${barMidY} L ${rightBarX + barW + 10} ${node.labelY}`}
                    stroke="#D4D4D8"
                    strokeWidth={1}
                    fill="none"
                  />
                )}
                <text
                  x={rightBarX + barW + 14}
                  y={node.labelY - 3}
                  textAnchor="start"
                  className="fill-zinc-900 text-[11px] font-semibold"
                >
                  {truncateSvgLabel(node.item.label, 27)}
                </text>
                <text
                  x={rightBarX + barW + 14}
                  y={node.labelY + 11}
                  textAnchor="start"
                  className="fill-zinc-500 text-[10px] font-mono"
                >
                  {formatCurrency(conv(node.item.amount), displayCurrency, {
                    compact: true,
                  })}{" "}
                  · {node.item.sharePct.toFixed(1)}%
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Interactive Inspector Footer */}
      {hoveredItem && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              className={`rounded border px-2 py-0.5 text-[10px] font-semibold shrink-0 ${
                TONE_COLOR[hoveredItem.tone].badge
              }`}
            >
              {hoveredItem.label}
            </span>
            <span className="text-zinc-600">{hoveredItem.description}</span>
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
