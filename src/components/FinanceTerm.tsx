"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Info } from "lucide-react";
import { GLOSSARY_MAP } from "@/lib/glossary-data";

interface FinanceTermProps {
  termKey: string;
  label?: string;
  className?: string;
  showIcon?: boolean;
  align?: "left" | "right";
}

export function FinanceTerm({
  termKey,
  label,
  className = "",
  showIcon = true,
  align = "left",
}: FinanceTermProps) {
  const entry = GLOSSARY_MAP[termKey];
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const containerRef = useRef<HTMLSpanElement>(null);
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
        setPinned(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (closeTimeoutRef.current) {
        clearTimeout(closeTimeoutRef.current);
      }
    };
  }, []);

  if (!entry) {
    return <span className={className}>{label ?? termKey}</span>;
  }

  const handleMouseEnter = () => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
    setOpen(true);
  };

  const handleMouseLeave = () => {
    if (pinned) return;
    closeTimeoutRef.current = setTimeout(() => {
      setOpen(false);
    }, 150);
  };

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setPinned((prev) => {
      const next = !prev;
      setOpen(next);
      return next;
    });
  };

  return (
    <span
      ref={containerRef}
      className={`relative inline-flex items-center gap-1 max-w-full ${className}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        type="button"
        onClick={handleClick}
        aria-expanded={open}
        aria-label={`Definición de ${entry.term}`}
        className="inline-flex items-center gap-1 text-left underline decoration-zinc-300 decoration-dotted underline-offset-4 hover:decoration-zinc-500 transition-colors cursor-help focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 rounded"
      >
        <span>{label ?? entry.acronym}</span>
        {showIcon && (
          <Info className="h-3.5 w-3.5 text-zinc-400 hover:text-zinc-600 shrink-0" />
        )}
      </button>

      {open && (
        <span
          role="tooltip"
          className={`absolute ${
            align === "right" ? "right-0" : "left-0"
          } top-full z-50 mt-2 w-80 max-w-[85vw] rounded-lg border border-[#E5E7EB] bg-white p-3.5 shadow-[0_10px_30px_-10px_rgba(9,9,11,0.14)] text-left font-normal normal-case tracking-normal whitespace-normal`}
          onClick={(e) => e.stopPropagation()}
        >
          <span className="flex items-start justify-between gap-2">
            <span>
              <span className="block text-xs font-semibold text-zinc-900">
                {entry.term}
              </span>
              <span className="text-[11px] font-medium text-zinc-500">
                {entry.acronym} · {entry.category}
              </span>
            </span>
          </span>

          <span className="mt-2 block text-xs leading-relaxed text-zinc-600">
            {entry.shortDefinition}
          </span>

          <span className="mt-2.5 block rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1.5 font-mono text-[11px] text-zinc-800 break-words">
            {entry.formula}
          </span>

          <span className="mt-2 block text-[11px] leading-relaxed text-zinc-500">
            <strong className="font-medium text-zinc-700">Criterio:</strong>{" "}
            {entry.interpretationRule}
          </span>

          <span className="mt-2.5 flex items-center justify-end border-t border-[#E5E7EB] pt-2">
            <Link
              href={`/glosario?term=${entry.id}`}
              onClick={() => {
                setOpen(false);
                setPinned(false);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:text-blue-700 transition-colors"
            >
              Ver en glosario
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </span>
        </span>
      )}
    </span>
  );
}
