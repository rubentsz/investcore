import type { InvestmentProject } from "@/types/investcore";
import { createProjectFromTemplate } from "./templates";

/**
 * Generates the two realistic preloaded demo projects:
 * 1. Real estate development in Asunción (PYG) with Month 0 + 6 months closed & real variances.
 * 2. Residential rental property in USD in initial phase (Month 0 closed, Months 1..36 open).
 */
export function buildSeedProjects(): InvestmentProject[] {
  // 1. Desarrollo Inmobiliario en Asunción (PYG) — 6 meses ejecutados con desviaciones reales
  const asuncionDev = createProjectFromTemplate({
    id: "proj-asuncion-yvyra",
    name: "Edificio Yvyra — Villa Morra",
    description:
      "Desarrollo residencial en pozo de 16 departamentos (1.120 m² vendibles) sobre eje corporativo de Villa Morra, Asunción.",
    templateType: "real_estate_dev",
    country: "PY",
    currency: "PYG",
    startDate: "2026-01",
    discountRateAnnual: 14.5,
    inflationRateAnnual: 4.2,
    params: {
      landPaymentMode: "cash",
      landCost: 1_450_000_000,
      landBarterPercent: 20,
      landBarterUpfrontCost: 180_000_000,
      constructionCostPerM2: 5_350_000,
      sellableAreaM2: 1_120,
      salePricePerM2: 9_850_000,
      durationMonths: 18,
      disbursementCurve: "curva_s",
      presalePercent: 48,
      commercialExpensePercent: 4,
      financedPercent: 0,
      annualLoanRate: 9.5,
      loanTermMonths: 24,
      loanGraceMonths: 0,
    },
  });

  // Apply realistic closed execution data for Month 0 through Month 6
  const asuncionOverrides: Record<
    number,
    {
      inflowFactor?: number;
      outflowFactor?: number;
      actualInflow?: number;
      actualOutflow?: number;
      notes: string;
    }
  > = {
    0: {
      actualInflow: 0,
      actualOutflow: 1_420_000_000,
      notes:
        "Escrituración cerrada con descuento de ₲ 30M por pago contado del terreno y aprobación municipal en plazo.",
    },
    1: {
      actualInflow: 0,
      outflowFactor: 1.04,
      notes:
        "Excavación y pilotaje: +4% en hormigón armado por refuerzo geotécnico de subsuelo.",
    },
    2: {
      inflowFactor: 1.18,
      outflowFactor: 1.02,
      notes:
        "Lanzamiento comercial superó preventa esperada (+18% en señas y entregas iniciales).",
    },
    3: {
      inflowFactor: 1.08,
      outflowFactor: 1.09,
      notes:
        "Sobrecosto puntual de +9% por ajuste en precio de varillas de acero y subcontrato de encofrado.",
    },
    4: {
      inflowFactor: 0.94,
      outflowFactor: 1.06,
      notes:
        "Lluvias retrasaron 5 días la losa del 3.º piso y una cuota de inversor se difirió al Mes 5.",
    },
    5: {
      inflowFactor: 1.22,
      outflowFactor: 0.97,
      notes:
        "Regularización de cobranza diferida + venta adicional de unidad de 2 dormitorios; ahorro de 3% en compra anticipada de aberturas.",
    },
    6: {
      inflowFactor: 1.05,
      outflowFactor: 0.98,
      notes:
        "Estructura al 60% de avance físico. Desvío de obra estabilizado mediante negociación directa de materiales.",
    },
  };

  asuncionDev.periods = asuncionDev.periods.map((period) => {
    const ov = asuncionOverrides[period.periodIndex];
    if (!ov) return period;
    const actualInflow =
      ov.actualInflow !== undefined
        ? ov.actualInflow
        : Math.round(period.plannedInflow * (ov.inflowFactor ?? 1));
    const actualOutflow =
      ov.actualOutflow !== undefined
        ? ov.actualOutflow
        : Math.round(period.plannedOutflow * (ov.outflowFactor ?? 1));

    return {
      ...period,
      actualInflow,
      actualOutflow,
      status: "closed",
      notes: ov.notes,
    };
  });
  asuncionDev.capTable = {
    mode: "waterfall",
    preferredReturnAnnual: 8.0,
    gpPromotePercent: 20,
    partners: [
      {
        id: "partner-gp-dev",
        name: "Desarrolladora Yvyra (Operador)",
        role: "GP",
        capitalSharePercent: 30,
      },
      {
        id: "partner-lp-anchor",
        name: "Inversor Ancla",
        role: "LP",
        capitalSharePercent: 45,
      },
      {
        id: "partner-lp-fund",
        name: "Fondo Privado Asunción",
        role: "LP",
        capitalSharePercent: 25,
      },
    ],
  };
  asuncionDev.createdAt = "2026-01-05T12:00:00.000Z";
  asuncionDev.updatedAt = "2026-07-04T15:30:00.000Z";

  // 2. Inmueble para Renta en USD — Fase inicial
  const rentalUsd = createProjectFromTemplate({
    id: "proj-miami-brickell-rental",
    name: "Residencia Brickell Bay — Renta USD",
    description:
      "Unidad de 1 dormitorio + den orientada a alquiler residencial anual en USD con administración delegada y salida proyectada al Mes 36.",
    templateType: "rental_property",
    country: "US",
    currency: "USD",
    startDate: "2026-07",
    discountRateAnnual: 9.0,
    inflationRateAnnual: 2.8,
    params: {
      acquisitionPrice: 235_000,
      closingAndRenovation: 15_000,
      financedPercent: 0,
      annualLoanRate: 6.8,
      loanTermMonths: 180,
      loanGraceMonths: 0,
      monthlyRent: 2_350,
      annualVacancyPercent: 5,
      monthlyOpex: 540,
      adjustFixedCostsForInflation: 1,
      horizonMonths: 36,
      annualAppreciationPercent: 3.5,
      includeExitSale: 1,
    },
  });

  // Close Month 0 (initial purchase completed cleanly) and leave Months 1..36 open for testing
  rentalUsd.periods = rentalUsd.periods.map((period) => {
    if (period.periodIndex === 0) {
      return {
        ...period,
        actualInflow: 0,
        actualOutflow: 247_600,
        status: "closed",
        notes:
          "Cierre de escritura y reforma estética completados US$ 2.400 debajo del presupuesto inicial.",
      };
    }
    return period;
  });
  rentalUsd.createdAt = "2026-07-01T10:00:00.000Z";
  rentalUsd.updatedAt = "2026-07-03T11:20:00.000Z";

  return [asuncionDev, rentalUsd];
}
