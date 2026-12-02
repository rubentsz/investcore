"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type {
  CashflowPeriod,
  CurrencyCode,
  DisplayCurrencyMode,
  ExchangeRates,
  InvestmentProject,
} from "@/types/investcore";
import { DEFAULT_EXCHANGE_RATES } from "@/lib/currency";
import { buildSeedProjects } from "@/lib/seed-data";
import {
  loadDisplayCurrencyMode,
  loadExchangeRates,
  loadProjectsRepository,
  persistProjectDelete,
  persistProjectUpsert,
  saveDisplayCurrencyMode,
  saveExchangeRates,
  saveLocalProjects,
} from "@/lib/storage";
import { formatPeriodLabel } from "@/lib/templates";

interface InvestCoreContextValue {
  projects: InvestmentProject[];
  isHydrated: boolean;
  persistenceMode: "local" | "supabase";
  displayCurrency: DisplayCurrencyMode;
  setDisplayCurrency: (mode: DisplayCurrencyMode) => void;
  exchangeRates: ExchangeRates;
  updateExchangeRate: (currency: CurrencyCode, ratePerUsd: number) => void;
  resetExchangeRates: () => void;
  getProjectById: (id: string) => InvestmentProject | undefined;
  addProject: (project: InvestmentProject) => void;
  duplicateProject: (projectId: string) => string | null;
  updateProject: (
    projectId: string,
    updater: (prev: InvestmentProject) => InvestmentProject
  ) => void;
  deleteProject: (projectId: string) => void;
  updatePeriod: (
    projectId: string,
    periodId: string,
    patch: Partial<CashflowPeriod>
  ) => void;
  togglePeriodStatus: (projectId: string, periodId: string) => void;
  addPeriodToProject: (projectId: string) => void;
  resetDemoData: () => void;
}

const InvestCoreContext = createContext<InvestCoreContextValue | null>(null);

const INITIAL_SEED_PROJECTS = buildSeedProjects();

export function InvestCoreProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [projects, setProjects] = useState<InvestmentProject[]>(
    INITIAL_SEED_PROJECTS
  );
  const [isHydrated, setIsHydrated] = useState(false);
  const [persistenceMode, setPersistenceMode] = useState<"local" | "supabase">(
    "local"
  );
  const [displayCurrency, setDisplayCurrencyState] =
    useState<DisplayCurrencyMode>("ORIGINAL");
  const [exchangeRates, setExchangeRates] = useState<ExchangeRates>(
    DEFAULT_EXCHANGE_RATES
  );

  useEffect(() => {
    let active = true;
    async function hydrate() {
      const [{ projects: loaded, mode }, rates, dispMode] = await Promise.all([
        loadProjectsRepository(),
        Promise.resolve(loadExchangeRates()),
        Promise.resolve(loadDisplayCurrencyMode()),
      ]);
      if (!active) return;
      setProjects(loaded);
      setPersistenceMode(mode);
      setExchangeRates(rates);
      setDisplayCurrencyState(dispMode);
      setIsHydrated(true);
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, []);

  const setDisplayCurrency = useCallback((mode: DisplayCurrencyMode) => {
    setDisplayCurrencyState(mode);
    saveDisplayCurrencyMode(mode);
  }, []);

  const updateExchangeRate = useCallback(
    (currency: CurrencyCode, ratePerUsd: number) => {
      if (currency === "USD" || !Number.isFinite(ratePerUsd) || ratePerUsd <= 0) {
        return;
      }
      setExchangeRates((prev) => {
        const next = { ...prev, [currency]: ratePerUsd };
        saveExchangeRates(next);
        return next;
      });
    },
    []
  );

  const resetExchangeRates = useCallback(() => {
    const fresh = { ...DEFAULT_EXCHANGE_RATES };
    setExchangeRates(fresh);
    saveExchangeRates(fresh);
  }, []);

  const getProjectById = useCallback(
    (id: string) => projects.find((p) => p.id === id),
    [projects]
  );

  const addProject = useCallback((project: InvestmentProject) => {
    setProjects((prev) => {
      const next = [project, ...prev];
      saveLocalProjects(next);
      return next;
    });
    void persistProjectUpsert(project);
  }, []);

  const duplicateProject = useCallback(
    (projectId: string): string | null => {
      const source = projects.find((p) => p.id === projectId);
      if (!source) return null;

      const newId = `proj-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;
      const now = new Date().toISOString();
      const cloned: InvestmentProject = {
        ...source,
        id: newId,
        name: `${source.name} (Copia)`,
        templateParams: { ...source.templateParams },
        productMix: source.productMix
          ? source.productMix.map((item) => ({ ...item }))
          : undefined,
        capTable: source.capTable
          ? {
              ...source.capTable,
              partners: source.capTable.partners.map((pt) => ({ ...pt })),
            }
          : undefined,
        periods: source.periods.map((period) => ({
          ...period,
          id: `${newId}-m${period.periodIndex}`,
        })),
        createdAt: now,
        updatedAt: now,
      };

      setProjects((prev) => {
        const next = [cloned, ...prev];
        saveLocalProjects(next);
        return next;
      });
      void persistProjectUpsert(cloned);
      return newId;
    },
    [projects]
  );

  const updateProject = useCallback(
    (
      projectId: string,
      updater: (prev: InvestmentProject) => InvestmentProject
    ) => {
      let updatedProject: InvestmentProject | null = null;
      setProjects((prev) => {
        const next = prev.map((p) => {
          if (p.id !== projectId) return p;
          const result = {
            ...updater(p),
            updatedAt: new Date().toISOString(),
          };
          updatedProject = result;
          return result;
        });
        saveLocalProjects(next);
        return next;
      });
      if (updatedProject) {
        void persistProjectUpsert(updatedProject);
      }
    },
    []
  );

  const deleteProject = useCallback((projectId: string) => {
    setProjects((prev) => {
      const next = prev.filter((p) => p.id !== projectId);
      saveLocalProjects(next);
      return next;
    });
    void persistProjectDelete(projectId);
  }, []);

  const updatePeriod = useCallback(
    (
      projectId: string,
      periodId: string,
      patch: Partial<CashflowPeriod>
    ) => {
      updateProject(projectId, (project) => ({
        ...project,
        periods: project.periods.map((period) =>
          period.id === periodId ? { ...period, ...patch } : period
        ),
      }));
    },
    [updateProject]
  );

  const togglePeriodStatus = useCallback(
    (projectId: string, periodId: string) => {
      updateProject(projectId, (project) => ({
        ...project,
        periods: project.periods.map((period) => {
          if (period.id !== periodId) return period;
          if (period.status === "open") {
            return {
              ...period,
              status: "closed",
              actualInflow: period.actualInflow ?? period.plannedInflow,
              actualOutflow: period.actualOutflow ?? period.plannedOutflow,
            };
          }
          return {
            ...period,
            status: "open",
          };
        }),
      }));
    },
    [updateProject]
  );

  const addPeriodToProject = useCallback(
    (projectId: string) => {
      updateProject(projectId, (project) => {
        const maxIndex = project.periods.reduce(
          (max, p) => Math.max(max, p.periodIndex),
          -1
        );
        const nextIndex = maxIndex + 1;
        const lastPeriod = project.periods[project.periods.length - 1];
        const newPeriod: CashflowPeriod = {
          id: `${project.id}-m${nextIndex}-${Date.now()}`,
          periodIndex: nextIndex,
          label: formatPeriodLabel(project.startDate, nextIndex),
          plannedInflow: lastPeriod ? lastPeriod.plannedInflow : 0,
          plannedOutflow: lastPeriod ? lastPeriod.plannedOutflow : 0,
          actualInflow: null,
          actualOutflow: null,
          isCapex: false,
          status: "open",
          notes: "Período agregado manualmente",
        };
        return {
          ...project,
          periods: [...project.periods, newPeriod],
        };
      });
    },
    [updateProject]
  );

  const resetDemoData = useCallback(() => {
    const freshSeeds = buildSeedProjects();
    setProjects(freshSeeds);
    saveLocalProjects(freshSeeds);
  }, []);

  const value = useMemo<InvestCoreContextValue>(
    () => ({
      projects,
      isHydrated,
      persistenceMode,
      displayCurrency,
      setDisplayCurrency,
      exchangeRates,
      updateExchangeRate,
      resetExchangeRates,
      getProjectById,
      addProject,
      duplicateProject,
      updateProject,
      deleteProject,
      updatePeriod,
      togglePeriodStatus,
      addPeriodToProject,
      resetDemoData,
    }),
    [
      projects,
      isHydrated,
      persistenceMode,
      displayCurrency,
      setDisplayCurrency,
      exchangeRates,
      updateExchangeRate,
      resetExchangeRates,
      getProjectById,
      addProject,
      duplicateProject,
      updateProject,
      deleteProject,
      updatePeriod,
      togglePeriodStatus,
      addPeriodToProject,
      resetDemoData,
    ]
  );

  return (
    <InvestCoreContext.Provider value={value}>
      {children}
    </InvestCoreContext.Provider>
  );
}

export function useInvestCore(): InvestCoreContextValue {
  const ctx = useContext(InvestCoreContext);
  if (!ctx) {
    throw new Error("useInvestCore must be used within InvestCoreProvider");
  }
  return ctx;
}
