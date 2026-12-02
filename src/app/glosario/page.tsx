"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronDown, ChevronUp, Search } from "lucide-react";
import type { GlossaryCategory } from "@/types/investcore";
import { GLOSSARY_CATEGORIES, GLOSSARY_TERMS } from "@/lib/glossary-data";

function GlossaryContent() {
  const searchParams = useSearchParams();
  const highlightedTermId = searchParams.get("term");

  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<
    GlossaryCategory | "Todas"
  >("Todas");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!highlightedTermId) return;
    const el = document.getElementById(`term-${highlightedTermId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [highlightedTermId]);

  const isTermExpanded = (id: string): boolean => {
    if (expandedIds[id] !== undefined) return expandedIds[id];
    if (highlightedTermId) return highlightedTermId === id;
    return id === "van" || id === "tir";
  };

  const filteredTerms = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GLOSSARY_TERMS.filter((item) => {
      if (selectedCategory !== "Todas" && item.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.term.toLowerCase().includes(q) ||
        item.acronym.toLowerCase().includes(q) ||
        item.shortDefinition.toLowerCase().includes(q) ||
        item.detailedExplanation.toLowerCase().includes(q) ||
        item.formula.toLowerCase().includes(q)
      );
    });
  }, [query, selectedCategory]);

  const toggleCard = (id: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [id]: !isTermExpanded(id),
    }));
  };

  const expandAll = () => {
    const map: Record<string, boolean> = {};
    for (const item of filteredTerms) {
      map[item.id] = true;
    }
    setExpandedIds(map);
  };

  const collapseAll = () => {
    const map: Record<string, boolean> = {};
    for (const item of GLOSSARY_TERMS) {
      map[item.id] = false;
    }
    setExpandedIds(map);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[#E5E7EB] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-950 sm:text-2xl">
            Glosario Financiero Contextual
          </h1>
          <p className="mt-1 text-xs text-zinc-500 sm:text-sm">
            Base de conocimiento cuantitativo con definiciones precisas,
            fórmulas matemáticas, criterios de decisión y ejemplos reales.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={expandAll}
            className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 font-medium text-zinc-600 hover:bg-[#FAFAFA] hover:text-zinc-900"
          >
            Expandir todos
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 font-medium text-zinc-600 hover:bg-[#FAFAFA] hover:text-zinc-900"
          >
            Contraer
          </button>
        </div>
      </div>

      {/* Search & Category Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar término, sigla o fórmula (ej. TIR, Cap Rate, WACC)..."
            className="w-full rounded-md border border-[#E5E7EB] bg-white py-2 pl-9 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(["Todas", ...GLOSSARY_CATEGORIES] as const).map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-[#2563EB] bg-blue-50/50 text-[#2563EB]"
                    : "border-[#E5E7EB] bg-white text-zinc-600 hover:bg-[#FAFAFA] hover:text-zinc-900"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Count */}
      <div className="text-[11px] font-medium text-zinc-400">
        Mostrando {filteredTerms.length} de {GLOSSARY_TERMS.length} términos
        financieros
      </div>

      {/* Expandable Cards */}
      {filteredTerms.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#E5E7EB] bg-[#FAFAFA] p-10 text-center text-xs text-zinc-500">
          No se encontraron términos que coincidan con &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 items-start">
          {filteredTerms.map((item) => {
            const isExpanded = isTermExpanded(item.id);
            const isHighlighted = highlightedTermId === item.id;

            return (
              <article
                key={item.id}
                id={`term-${item.id}`}
                className={`rounded-lg border bg-white transition-all ${
                  isHighlighted
                    ? "border-[#2563EB] ring-1 ring-[#2563EB]/20"
                    : "border-[#E5E7EB] hover:border-zinc-300"
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleCard(item.id)}
                  aria-expanded={isExpanded}
                  className="flex w-full items-start justify-between gap-3 p-4 text-left"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-[#FAFAFA] border border-[#E5E7EB] px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-800">
                        {item.acronym}
                      </span>
                      <span className="text-[11px] font-medium text-zinc-400">
                        {item.category}
                      </span>
                    </div>
                    <h2 className="mt-2 text-sm font-semibold text-zinc-950">
                      {item.term}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                      {item.shortDefinition}
                    </p>
                  </div>

                  <span className="mt-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100">
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </span>
                </button>

                {isExpanded && (
                  <div className="border-t border-[#E5E7EB] bg-[#FAFAFA]/60 px-4 py-3.5 space-y-3 text-xs">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                        Fórmula Matemática
                      </div>
                      <div className="mt-1 rounded-md border border-[#E5E7EB] bg-white px-3 py-2 font-mono text-[11px] text-zinc-900">
                        {item.formula}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                        Explicación Detallada
                      </div>
                      <p className="mt-1 leading-relaxed text-zinc-600">
                        {item.detailedExplanation}
                      </p>
                    </div>

                    <div className="rounded-md border border-emerald-200/70 bg-emerald-50/40 px-3 py-2">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#10B981]">
                        Regla de Interpretación
                      </span>
                      <p className="mt-0.5 leading-relaxed text-zinc-700">
                        {item.interpretationRule}
                      </p>
                    </div>

                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                        Ejemplo Aplicado
                      </div>
                      <p className="mt-1 leading-relaxed text-zinc-600">
                        {item.example}
                      </p>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function GlossaryPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-12 w-64 animate-pulse rounded bg-[#FAFAFA]" />
          <div className="h-64 w-full animate-pulse rounded-lg bg-[#FAFAFA]" />
        </div>
      }
    >
      <GlossaryContent />
    </Suspense>
  );
}
