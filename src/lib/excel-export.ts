import * as XLSX from "xlsx";
import type {
  CurrencyCode,
  ExchangeRates,
  InvestmentProject,
  ProjectEvaluation,
} from "@/types/investcore";
import { convertAmount, COUNTRIES, CURRENCIES } from "./currency";
import {
  calculateDebtAmortization,
  calculateDetailedFinancialProjection,
  calculateFourLevelBreakEven,
  calculateProductMixSummary,
  evaluateCapTable,
} from "./finance-engine";
import { TEMPLATE_CATALOG } from "./templates";

/**
 * Generates and downloads a multi-sheet Excel (.xlsx) workbook for an InvestCore project:
 * 1. Resumen KPIs
 * 2. Flujo Plan vs Real
 * 3. Punto de Equilibrio (4 Niveles)
 * 4. Mix de Productos (if present)
 * 5. Amortizacion Deuda (if debtAmount > 0)
 * 6. Cap Table Socios (if capTable present)
 */
export function exportProjectExcelWorkbook(
  project: InvestmentProject,
  evaluation: ProjectEvaluation,
  targetCurrency: CurrencyCode,
  rates: ExchangeRates
): void {
  const wb = XLSX.utils.book_new();
  const isZeroDec =
    targetCurrency === "PYG" ||
    targetCurrency === "COP" ||
    targetCurrency === "CLP";

  const templateTitle =
    TEMPLATE_CATALOG.find((t) => t.type === project.templateType)?.title ??
    project.templateType;

  const round = (val: number | null): number | string => {
    if (val === null || !Number.isFinite(val)) return "";
    const c = convertAmount(val, project.currency, targetCurrency, rates);
    return isZeroDec ? Math.round(c) : Math.round(c * 100) / 100;
  };

  const pct = (val: number | null): string =>
    val === null || !Number.isFinite(val) ? "N/A" : `${val.toFixed(2)}%`;

  // 1. Sheet: Resumen KPIs
  const summaryRows: Array<Array<string | number>> = [
    ["InvestCore — Reporte Financiero Cuantitativo"],
    ["Proyecto", project.name],
    ["Descripción", project.description],
    ["Plantilla", templateTitle],
    ["País", COUNTRIES[project.country].name],
    ["Moneda Original", project.currency],
    ["Moneda del Reporte", `${targetCurrency} (${CURRENCIES[targetCurrency].symbol})`],
    ["Fecha de Inicio", project.startDate],
    ["Tasa de Descuento (WACC anual)", `${project.discountRateAnnual.toFixed(2)}%`],
    [
      "Inflación Anual Esperada",
      `${(project.inflationRateAnnual ?? 0).toFixed(2)}%`,
    ],
    [
      "Tasa Alternativa Benchmark",
      `${(project.benchmarkRateAnnual ?? 6.5).toFixed(2)}%`,
    ],
    [
      "Modo Fiscal",
      evaluation.isAfterTax
        ? `Después de Impuestos (${project.taxRateReference}%)`
        : "Antes de Impuestos (Pre-Tax)",
    ],
    [],
    ["INDICADOR", "PLAN ORIGINAL", "PROYECTADO ACTUALIZADO", "NOTAS"],
    [
      `VAN (${targetCurrency})`,
      round(evaluation.baselineNPV),
      round(evaluation.forecastNPV),
      evaluation.forecastNPV >= 0 ? "Crea valor (> 0)" : "Destruye valor (< 0)",
    ],
    [
      "TIR Anual (Capital Propio)",
      pct(evaluation.baselineIRRAnnual),
      pct(evaluation.forecastIRRAnnual),
      `WACC: ${project.discountRateAnnual.toFixed(2)}%`,
    ],
    [
      "TIRM Anual (Modificada)",
      pct(evaluation.baselineMIRRAnnual),
      pct(evaluation.forecastMIRRAnnual),
      evaluation.hasMultipleSignChanges
        ? "Recomendada por múltiples cambios de signo"
        : "Reinversión al WACC",
    ],
    [
      "TIR Económica (Sin Deuda)",
      pct(evaluation.unleveredIRRAnnual),
      pct(evaluation.unleveredIRRAnnual),
      `VAN Sin Deuda: ${round(evaluation.unleveredNPV)}`,
    ],
    [
      "DSCR (Cobertura de Deuda)",
      evaluation.dscrMin !== null ? `${evaluation.dscrMin.toFixed(2)}x (Mín)` : "Sin deuda",
      evaluation.dscrAvg !== null ? `${evaluation.dscrAvg.toFixed(2)}x (Prom)` : "Sin deuda",
      evaluation.dscrMin !== null && evaluation.dscrMin >= 1.25
        ? "Cobertura bancaria saludable (>= 1.25x)"
        : evaluation.dscrMin !== null
          ? "Cobertura ajustada (< 1.25x)"
          : "100% Capital propio",
    ],
    [
      "Payback Simple (meses)",
      evaluation.baselineSimplePayback !== null
        ? Number(evaluation.baselineSimplePayback.toFixed(1))
        : "No recupera",
      evaluation.forecastSimplePayback !== null
        ? Number(evaluation.forecastSimplePayback.toFixed(1))
        : "No recupera",
      "",
    ],
    [
      "Payback Descontado (meses)",
      evaluation.baselineDiscountedPayback !== null
        ? Number(evaluation.baselineDiscountedPayback.toFixed(1))
        : "No recupera",
      evaluation.forecastDiscountedPayback !== null
        ? Number(evaluation.forecastDiscountedPayback.toFixed(1))
        : "No recupera",
      "",
    ],
    [
      "ROI Total",
      pct(evaluation.baselineTotalROI),
      pct(evaluation.forecastTotalROI),
      "",
    ],
    [
      "ROI Anualizado",
      pct(evaluation.baselineAnnualizedROI),
      pct(evaluation.forecastAnnualizedROI),
      "",
    ],
    [
      `CAPEX (${targetCurrency})`,
      round(evaluation.capexPlanned),
      round(evaluation.capexActual),
      `Ejecución: ${evaluation.capexExecutionPct.toFixed(1)}%`,
    ],
    [
      `Flujo Neto Total (${targetCurrency})`,
      round(evaluation.baselineTotalNet),
      round(evaluation.forecastTotalNet),
      `Impuestos estimados: ${round(evaluation.forecastTotalTax)}`,
    ],
  ];

  if (evaluation.capRate !== null || evaluation.cashOnCash !== null) {
    summaryRows.push(
      [],
      ["MÉTRICAS INMOBILIARIAS", "VALOR", "", ""],
      [
        `NOI Anual (${targetCurrency})`,
        round(evaluation.noiAnnual),
        "",
        "",
      ],
      ["Cap Rate", pct(evaluation.capRate), "", ""],
      ["Cash-on-Cash", pct(evaluation.cashOnCash), "", ""],
      ["LTV (Deuda / Activo)", pct(evaluation.ltv), "", ""]
    );
  }

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary["!cols"] = [{ wch: 32 }, { wch: 22 }, { wch: 24 }, { wch: 40 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, "Resumen KPIs");

  // 2. Sheet: Flujo Plan vs Real
  const flowHeaders = [
    "Mes",
    "Período",
    "Estado",
    `Ingresos Op. Plan (${targetCurrency})`,
    `Ingresos Op. Reales (${targetCurrency})`,
    `Ingreso Préstamo (${targetCurrency})`,
    `Egresos Plan (${targetCurrency})`,
    `Egresos Reales (${targetCurrency})`,
    `Cubierto Préstamo/Escrow (${targetCurrency})`,
    `Impuesto Est. (${targetCurrency})`,
    `Flujo Neto Plan (${targetCurrency})`,
    `Flujo Neto Real (${targetCurrency})`,
    `Desviación (${targetCurrency})`,
    "Desviación (%)",
    `Acumulado Plan (${targetCurrency})`,
    `Acumulado Proyectado (${targetCurrency})`,
    `Caja Disponible (${targetCurrency})`,
    "Notas",
  ];
  const flowRows = evaluation.periods.map((p) => [
    p.periodIndex,
    p.label,
    p.status === "closed" ? "Cerrado" : "Abierto",
    round(p.plannedInflow),
    round(p.actualInflow),
    round(p.loanDisbursement),
    round(p.totalPlannedOutflow),
    round(p.totalActualOutflow),
    round(p.loanFundedOutflow),
    round(p.estimatedTax),
    round(p.plannedNet),
    round(p.actualNet),
    round(p.varianceAmount),
    p.variancePct !== null ? `${p.variancePct.toFixed(2)}%` : "",
    round(p.plannedCumulative),
    round(p.forecastCumulative),
    round(p.availableCashBalance),
    p.notes,
  ]);
  const wsFlows = XLSX.utils.aoa_to_sheet([flowHeaders, ...flowRows]);
  wsFlows["!cols"] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 10 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 22 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 16 },
    { wch: 14 },
    { wch: 20 },
    { wch: 20 },
    { wch: 20 },
    { wch: 36 },
  ];
  XLSX.utils.book_append_sheet(wb, wsFlows, "Flujo Plan vs Real");

  // 2b. Sheet: Proyección Financiera Detallada (Anual)
  const proj = calculateDetailedFinancialProjection(project, evaluation);
  const projCols = [...proj.annualRows, proj.totals];
  const projHeaders = [
    `Concepto (${targetCurrency})`,
    ...projCols.map((c) => c.label),
  ];
  const projMatrix: Array<Array<string | number>> = [
    ["Ingresos / Ventas Brutas", ...projCols.map((c) => round(c.revenue))],
    ["(-) Costo de Ventas (Mix)", ...projCols.map((c) => round(-c.variableCosts))],
    ["Margen Bruto", ...projCols.map((c) => round(c.grossMargin))],
    ["Margen Bruto (%)", ...projCols.map((c) => pct(c.grossMarginPct))],
    ...(proj.hasCommercialVariableCosts
      ? [
          [
            "(-) Gastos Variables Comerciales",
            ...projCols.map((c) => round(-c.commercialVariableCosts)),
          ],
          [
            "Margen de Contribución Neto",
            ...projCols.map((c) => round(c.contributionMargin)),
          ],
          [
            "Margen de Contribución (%)",
            ...projCols.map((c) => pct(c.contributionMarginPct)),
          ],
        ]
      : []),
    ["(-) Gastos Fijos / OPEX", ...projCols.map((c) => round(-c.fixedOpex))],
    ["EBITDA", ...projCols.map((c) => round(c.ebitda))],
    ["Margen EBITDA (%)", ...projCols.map((c) => pct(c.ebitdaMarginPct))],
    ["(-) Depreciación Ref.", ...projCols.map((c) => round(-c.depreciation))],
    ["EBIT", ...projCols.map((c) => round(c.ebit))],
    ["(-) Intereses Deuda", ...projCols.map((c) => round(-c.debtInterest))],
    ["(-) Impuesto a la Renta", ...projCols.map((c) => round(-c.incomeTax))],
    ["Utilidad Neta Estimada", ...projCols.map((c) => round(c.netIncome))],
    ...(proj.hasDebt
      ? [
          [
            "(+) Desembolso de Préstamo",
            ...projCols.map((c) => round(c.loanDisbursement)),
          ],
        ]
      : []),
    ["(-) Inversión / CAPEX", ...projCols.map((c) => round(-c.capex))],
    [
      "(-) Amortización Capital",
      ...projCols.map((c) => round(-c.debtPrincipal)),
    ],
    [
      "Flujo de Caja Libre (Proyecto)",
      ...projCols.map((c) => round(c.freeCashFlowProject)),
    ],
    [
      "Flujo Neto Inversor (FCFE)",
      ...projCols.map((c) => round(c.freeCashFlowEquity)),
    ],
    [
      "Flujo de Caja Acumulado (Socio)",
      ...projCols.map((c) => round(c.cumulativeCashFlow)),
    ],
    ...(proj.hasLoanEscrow
      ? [
          [
            "Saldo Remanente del Préstamo (Sin Gastar)",
            ...projCols.map((c) => round(c.remainingLoanEscrow)),
          ],
        ]
      : []),
    ...(proj.hasDebt
      ? [
          [
            "Efectivo Disponible en Caja (Tesorería)",
            ...projCols.map((c) => round(c.availableCashBalance)),
          ],
        ]
      : []),
  ];
  if (proj.hasDebt) {
    projMatrix.push([
      "DSCR",
      ...projCols.map((c) => (c.dscr !== null ? `${c.dscr.toFixed(2)}x` : "—")),
    ]);
  }
  const wsProj = XLSX.utils.aoa_to_sheet([projHeaders, ...projMatrix]);
  wsProj["!cols"] = [
    { wch: 30 },
    ...projCols.map(() => ({ wch: 18 })),
  ];
  XLSX.utils.book_append_sheet(wb, wsProj, "Proyeccion Detallada");

  // 3. Sheet: Punto de Equilibrio (4 Niveles)
  const be = calculateFourLevelBreakEven(project, evaluation);
  const beRows: Array<Array<string | number>> = [
    ["ANÁLISIS DE PUNTO DE EQUILIBRIO (4 NIVELES)"],
    [
      `Ventas / Ingresos Mensuales Régimen (${targetCurrency})`,
      round(be.currentMonthlySales),
    ],
    [
      "Margen de Contribución Ponderado",
      `${(be.contributionMarginRatio * 100).toFixed(2)}%`,
    ],
    [`Costos Fijos Mensuales (${targetCurrency})`, round(be.fixedMonthlyOpex)],
    [`Servicio de Deuda Mensual (${targetCurrency})`, round(be.monthlyDebtService)],
    [],
    [
      "NIVEL",
      `VENTAS REQUERIDAS / MES (${targetCurrency})`,
      "MARGEN DE SEGURIDAD (%)",
      "DEFINICIÓN",
    ],
    [
      "1. PE Operativo (EBITDA = 0)",
      round(be.peOperativo),
      pct(be.safetyOperativoPct),
      "Cubre costos variables y gastos fijos operativos.",
    ],
    [
      "2. PE Contable (EBIT = 0)",
      round(be.peContable),
      pct(be.safetyContablePct),
      "Cubre operación más depreciación e intereses.",
    ],
    [
      "3. PE Caja / Deuda (FCFE = 0)",
      round(be.peCajaDeuda),
      pct(be.safetyCajaPct),
      "Cubre operación y servicio total de deuda sin quemar caja.",
    ],
    [
      "4. PE de Inversión (VAN = 0)",
      round(be.peInversion),
      pct(be.safetyInversionPct),
      "Nivel mínimo para recuperar el capital y rendir el WACC.",
    ],
  ];
  const wsBe = XLSX.utils.aoa_to_sheet(beRows);
  wsBe["!cols"] = [{ wch: 34 }, { wch: 26 }, { wch: 22 }, { wch: 50 }];
  XLSX.utils.book_append_sheet(wb, wsBe, "Punto de Equilibrio");

  // 4. Optional Sheet: Mix de Productos
  if (project.productMix && project.productMix.length > 0) {
    const summary = calculateProductMixSummary(project.productMix);
    const mixRows: Array<Array<string | number>> = [
      ["Línea / Producto", "% Participación Ventas", "% Margen Bruto", "Aporte al Margen Ponderado"],
      ...project.productMix.map((item) => [
        item.name,
        `${item.salesSharePercent.toFixed(1)}%`,
        `${item.grossMarginPercent.toFixed(1)}%`,
        `${((item.salesSharePercent * item.grossMarginPercent) / 100).toFixed(2)}%`,
      ]),
      [],
      [
        "TOTAL / PONDERADO",
        `${summary.totalSharePercent.toFixed(1)}%`,
        `${summary.weightedGrossMarginPercent.toFixed(2)}%`,
        `Costo Variable Ponderado: ${summary.weightedVariableCostPercent.toFixed(2)}%`,
      ],
    ];
    const wsMix = XLSX.utils.aoa_to_sheet(mixRows);
    wsMix["!cols"] = [{ wch: 30 }, { wch: 22 }, { wch: 18 }, { wch: 34 }];
    XLSX.utils.book_append_sheet(wb, wsMix, "Mix de Productos");
  }

  // 5. Optional Sheet: Amortización de Deuda
  const debtAmount = project.debtAmount ?? 0;
  if (debtAmount > 0) {
    const rate =
      project.loanRateAnnual ?? Number(project.templateParams.annualLoanRate ?? 7.5);
    const term =
      project.loanTermMonths ?? Number(project.templateParams.loanTermMonths ?? 180);
    const grace =
      project.loanGraceMonths ?? Number(project.templateParams.loanGraceMonths ?? 0);
    const horizon = Math.max(1, project.periods.length - 1);
    const schedule = calculateDebtAmortization(debtAmount, rate, term, horizon, grace);
    if (schedule) {
      const debtHeaders = [
        "Mes",
        "Tipo",
        `Saldo Inicial (${targetCurrency})`,
        `Cuota (${targetCurrency})`,
        `Interés (${targetCurrency})`,
        `Capital (${targetCurrency})`,
        `Saldo Final (${targetCurrency})`,
      ];
      const debtRows = schedule.rows.map((r) => [
        r.month,
        r.isGrace ? "Gracia (Solo Interés)" : "Amortización",
        round(r.openingBalance),
        round(r.payment),
        round(r.interest),
        round(r.principal),
        round(r.closingBalance),
      ]);
      const wsDebt = XLSX.utils.aoa_to_sheet([debtHeaders, ...debtRows]);
      wsDebt["!cols"] = [
        { wch: 8 },
        { wch: 22 },
        { wch: 18 },
        { wch: 16 },
        { wch: 16 },
        { wch: 16 },
        { wch: 18 },
      ];
      XLSX.utils.book_append_sheet(wb, wsDebt, "Amortizacion Deuda");
    }
  }

  // 6. Optional Sheet: Cap Table Socios
  if (project.capTable && project.capTable.partners.length > 0) {
    const capEval = evaluateCapTable(project, evaluation);
    if (capEval) {
      const capHeaders = [
        "Socio",
        "Rol",
        "% Capital",
        `Aporte (${targetCurrency})`,
        `Distribuido (${targetCurrency})`,
        `Ganancia Neta (${targetCurrency})`,
        "MOIC",
        "TIR Socio",
      ];
      const capRows = capEval.partners.map((p) => [
        p.name,
        p.role,
        `${p.capitalSharePercent.toFixed(1)}%`,
        round(p.capitalContributed),
        round(p.totalDistributed),
        round(p.netProfit),
        p.moic !== null ? `${p.moic.toFixed(2)}x` : "N/A",
        pct(p.irrAnnual),
      ]);
      const wsCap = XLSX.utils.aoa_to_sheet([capHeaders, ...capRows]);
      wsCap["!cols"] = [
        { wch: 28 },
        { wch: 8 },
        { wch: 12 },
        { wch: 18 },
        { wch: 18 },
        { wch: 18 },
        { wch: 10 },
        { wch: 14 },
      ];
      XLSX.utils.book_append_sheet(wb, wsCap, "Cap Table Socios");
    }
  }

  const slug = project.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  XLSX.writeFile(wb, `investcore-${slug}-${targetCurrency}.xlsx`);
}
