"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  BookOpen,
  Database,
  GitCompareArrows,
  HardDrive,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PlusSquare,
  RotateCcw,
  Wallet,
  X,
} from "lucide-react";
import type { CurrencyCode, DisplayCurrencyMode } from "@/types/investcore";
import { useInvestCore } from "@/context/InvestCoreContext";
import { CURRENCIES } from "@/lib/currency";
import { NumericInput } from "./NumericInput";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  match: (pathname: string) => boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Dashboard / Proyectos",
    icon: LayoutDashboard,
    match: (p) => p === "/" || p.startsWith("/proyectos"),
  },
  {
    href: "/nuevo-proyecto",
    label: "Nuevo Proyecto",
    icon: PlusSquare,
    match: (p) => p.startsWith("/nuevo-proyecto"),
  },
  {
    href: "/tesoreria",
    label: "Tesorería / Cash Calls",
    icon: Wallet,
    match: (p) => p.startsWith("/tesoreria"),
  },
  {
    href: "/comparador",
    label: "Comparador",
    icon: GitCompareArrows,
    match: (p) => p.startsWith("/comparador"),
  },
  {
    href: "/glosario",
    label: "Glosario Financiero",
    icon: BookOpen,
    match: (p) => p.startsWith("/glosario"),
  },
];

const DISPLAY_OPTIONS: Array<{ value: DisplayCurrencyMode; label: string }> = [
  { value: "ORIGINAL", label: "Original" },
  { value: "USD", label: "USD" },
  { value: "EUR", label: "EUR" },
  { value: "PYG", label: "PYG" },
];

const EDITABLE_FX_CURRENCIES: CurrencyCode[] = [
  "PYG",
  "EUR",
  "BRL",
  "ARS",
  "MXN",
  "COP",
  "CLP",
  "UYU",
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    displayCurrency,
    setDisplayCurrency,
    exchangeRates,
    updateExchangeRate,
    resetExchangeRates,
    persistenceMode,
    projects,
  } = useInvestCore();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [fxOpen, setFxOpen] = useState(false);
  const fxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (fxRef.current && !fxRef.current.contains(e.target as Node)) {
        setFxOpen(false);
      }
    }
    if (fxOpen) {
      document.addEventListener("mousedown", handleOutside);
    }
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [fxOpen]);

  const activeNav = NAV_ITEMS.find((item) => item.match(pathname));

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-zinc-900 flex">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-zinc-900/20 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-[#E5E7EB] bg-[#FAFAFA] transition-all duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        } ${collapsed ? "lg:w-[68px]" : "w-64"}`}
      >
        {/* Brand header */}
        <div className="flex h-14 items-center justify-between border-b border-[#E5E7EB] px-3.5">
          <Link
            href="/"
            className="flex items-center gap-2.5 overflow-hidden"
            onClick={() => setMobileOpen(false)}
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-zinc-900 text-white text-xs font-semibold tracking-tight">
              IC
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <span className="block text-sm font-semibold tracking-tight text-zinc-950 truncate">
                  InvestCore
                </span>
                <span className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                  Quantitative Studio
                </span>
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? "Expandir menú" : "Colapsar menú"}
            className="hidden lg:inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-200/60 hover:text-zinc-700 transition-colors"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Cerrar menú"
            className="lg:hidden inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-200/60"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 p-2.5" aria-label="Navegación principal">
          {!collapsed && (
            <div className="px-2 pb-1.5 pt-1 text-[10px] font-medium uppercase tracking-wider text-zinc-400">
              Navegación
            </div>
          )}
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? item.label : undefined}
                className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors ${
                  isActive
                    ? "bg-white text-zinc-950 shadow-[0_1px_2px_rgba(0,0,0,0.04)] border border-[#E5E7EB]"
                    : "text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-900 border border-transparent"
                } ${collapsed ? "justify-center px-0" : ""}`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? "text-[#2563EB]" : "text-zinc-400"
                  }`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}

          {!collapsed && projects.length > 0 && (
            <div className="pt-5">
              <div className="px-2 pb-1.5 text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                Portafolio Activo ({projects.length})
              </div>
              <div className="space-y-0.5">
                {projects.slice(0, 6).map((proj) => {
                  const isCurrent = pathname === `/proyectos/${proj.id}`;
                  return (
                    <Link
                      key={proj.id}
                      href={`/proyectos/${proj.id}`}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                        isCurrent
                          ? "bg-zinc-200/70 font-medium text-zinc-950"
                          : "text-zinc-600 hover:bg-zinc-200/40 hover:text-zinc-900"
                      }`}
                    >
                      <span className="truncate">{proj.name}</span>
                      <span className="shrink-0 rounded bg-zinc-200/70 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600">
                        {proj.currency}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </nav>

        {/* Persistence footer */}
        <div className="border-t border-[#E5E7EB] p-3">
          <div
            className={`flex items-center gap-2 text-[11px] text-zinc-500 ${
              collapsed ? "justify-center" : ""
            }`}
            title={
              persistenceMode === "supabase"
                ? "Conectado a Supabase PostgreSQL"
                : "Modo Local / Demo con localStorage activo"
            }
          >
            {persistenceMode === "supabase" ? (
              <Database className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
            ) : (
              <HardDrive className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            )}
            {!collapsed && (
              <div className="min-w-0">
                <div className="font-medium text-zinc-700 truncate">
                  {persistenceMode === "supabase"
                    ? "Supabase Conectado"
                    : "Modo Local / Demo"}
                </div>
                <div className="text-[10px] text-zinc-400 truncate">
                  {persistenceMode === "supabase"
                    ? "Sincronización cloud activa"
                    : "Persistencia automática local"}
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[#E5E7EB] bg-white/95 backdrop-blur px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir navegación"
              className="lg:hidden inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E5E7EB] text-zinc-600 hover:bg-[#FAFAFA]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-zinc-500 min-w-0">
              <span className="hidden sm:inline font-medium text-zinc-400">
                InvestCore
              </span>
              <span className="hidden sm:inline text-zinc-300">/</span>
              <span className="font-medium text-zinc-900 truncate">
                {activeNav?.label ?? "Proyecto"}
              </span>
            </div>
          </div>

          {/* Right controls: Display Currency + Editable FX */}
          <div className="flex items-center gap-2">
            {/* Segmented Display Currency Switcher */}
            <div
              className="inline-flex items-center rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-0.5"
              role="group"
              aria-label="Moneda de visualización"
            >
              {DISPLAY_OPTIONS.map((opt) => {
                const active = displayCurrency === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDisplayCurrency(opt.value)}
                    className={`rounded px-2 py-1 text-[11px] font-medium transition-all ${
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

            {/* Editable Exchange Rates Popover */}
            <div ref={fxRef} className="relative">
              <button
                type="button"
                onClick={() => setFxOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  fxOpen
                    ? "border-[#2563EB] bg-blue-50/40 text-[#2563EB]"
                    : "border-[#E5E7EB] bg-white text-zinc-700 hover:bg-[#FAFAFA]"
                }`}
                title="Configurar tipos de cambio para conversión de moneda"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">TC</span>
                <span className="tabular-nums text-[11px] text-zinc-500 hidden md:inline">
                  1 USD = {exchangeRates.PYG.toLocaleString("es-PY")} ₲
                </span>
              </button>

              {fxOpen && (
                <div className="absolute right-0 top-full mt-2 w-72 rounded-lg border border-[#E5E7EB] bg-white p-4 shadow-[0_12px_32px_-12px_rgba(9,9,11,0.16)] z-50">
                  <div className="flex items-center justify-between pb-2.5 border-b border-[#E5E7EB]">
                    <div>
                      <h3 className="text-xs font-semibold text-zinc-900">
                        Tipos de Cambio (Base 1 USD)
                      </h3>
                      <p className="text-[11px] text-zinc-500">
                        Editable en tiempo real para conversión visual.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={resetExchangeRates}
                      title="Restablecer tipos de cambio referenciales"
                      className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-3 max-h-72 space-y-2.5 overflow-y-auto investcore-scroll pr-1">
                    {EDITABLE_FX_CURRENCIES.map((code) => (
                      <label
                        key={code}
                        className="flex items-center justify-between gap-3 text-xs"
                      >
                        <span className="flex items-center gap-1.5 font-medium text-zinc-700">
                          <span className="w-8 font-mono text-[11px] text-zinc-500">
                            {code}
                          </span>
                          <span className="text-[11px] text-zinc-400 truncate max-w-[90px]">
                            {CURRENCIES[code].symbol}
                          </span>
                        </span>
                        <NumericInput
                          value={exchangeRates[code]}
                          decimals={
                            code === "PYG" ||
                            code === "ARS" ||
                            code === "COP" ||
                            code === "CLP"
                              ? 0
                              : 4
                          }
                          min={0.0001}
                          onChange={(val) => {
                            if (val > 0) updateExchangeRate(code, val);
                          }}
                          ariaLabel={`Tipo de cambio ${code}`}
                          className="w-28 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-1 text-right text-xs text-zinc-900 focus:border-[#2563EB] focus:bg-white focus:outline-none"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Container */}
        <main className="flex-1 bg-[#FFFFFF]">
          <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
