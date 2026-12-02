import type { GlossaryCategory, GlossaryTerm } from "@/types/investcore";

export const GLOSSARY_CATEGORIES: GlossaryCategory[] = [
  "Rentabilidad",
  "Inmobiliario",
  "Flujos y Costos",
  "Riesgo y Valoración",
];

export const GLOSSARY_TERMS: GlossaryTerm[] = [
  {
    id: "van",
    term: "Valor Actual Neto",
    acronym: "VAN / NPV",
    category: "Rentabilidad",
    shortDefinition:
      "Suma de todos los flujos de caja futuros descontados al presente menos la inversión inicial.",
    detailedExplanation:
      "El Valor Actual Neto traduce los flujos proyectados en distintos meses o años a dinero equivalente de hoy utilizando una tasa de descuento (costo de oportunidad). Permite determinar cuánto valor económico absoluto crea o destruye un proyecto por encima del rendimiento mínimo exigido.",
    formula: "VAN = Σ [ CFₜ / (1 + r)ᵗ ]  para t = 0 hasta N",
    interpretationRule:
      "Si VAN > 0, la inversión crea valor por encima de tu costo de oportunidad. Si VAN < 0, destruye valor frente a alternativas comparables.",
    example:
      "Un proyecto que requiere US$ 100.000 hoy y genera flujos cuyo valor presente es US$ 124.500 tiene un VAN de +US$ 24.500: es financieramente viable.",
  },
  {
    id: "tir",
    term: "Tasa Interna de Retorno",
    acronym: "TIR / IRR",
    category: "Rentabilidad",
    shortDefinition:
      "Tasa de rendimiento anualizada efectiva que iguala el Valor Actual Neto (VAN) a exactamente cero.",
    detailedExplanation:
      "La TIR mide la rentabilidad intrínseca porcentual del capital invertido considerando el momento exacto en que entra y sale cada flujo. InvestCore la calcula mediante el método iterativo de Newton-Raphson con respaldo por bisección para garantizar convergencia incluso en flujos no convencionales.",
    formula: "0 = Σ [ CFₜ / (1 + TIRₘ)ᵗ ]   ⇒   TIRₐ = (1 + TIRₘ)¹² - 1",
    interpretationRule:
      "Si TIR > Tasa de Descuento (WACC), el proyecto supera la rentabilidad mínima exigida. Cuanto mayor la brecha, mayor margen de seguridad.",
    example:
      "Si tu costo de oportunidad es 12% anual y un desarrollo inmobiliario arroja una TIR actualizada de 21,4% anual, genera un spread favorable de +9,4 pp.",
  },
  {
    id: "payback-simple",
    term: "Payback Simple",
    acronym: "Payback",
    category: "Riesgo y Valoración",
    shortDefinition:
      "Tiempo exacto (en meses) necesario para recuperar el 100% del capital invertido sin descontar los flujos.",
    detailedExplanation:
      "Indica en qué momento la curva de flujo de caja neto acumulado cruza la línea de cero y pasa a terreno positivo. InvestCore aplica interpolación lineal dentro del mes de cruce para ofrecer una medida exacta en meses decimales.",
    formula: "Payback = (t - 1) + |Acumuladoₜ₋₁| / CFₜ",
    interpretationRule:
      "A menor Payback, menor exposición temporal al riesgo de iliquidez. Debe evaluarse siempre junto al VAN y la TIR.",
    example:
      "Si al Mes 14 el acumulado es -US$ 10.000 y el Mes 15 genera +US$ 25.000, el Payback Simple es 14 + (10.000 / 25.000) = 14,4 meses.",
  },
  {
    id: "payback-descontado",
    term: "Payback Descontado",
    acronym: "Payback Desc.",
    category: "Riesgo y Valoración",
    shortDefinition:
      "Tiempo requerido para recuperar la inversión inicial considerando el valor del dinero en el tiempo.",
    detailedExplanation:
      "A diferencia del Payback Simple, descuenta cada flujo mensual según la tasa de descuento antes de acumularlo. Corrige la subestimación del tiempo real de recuperación en entornos con inflación o tasas de interés elevadas.",
    formula: "Acumulado Desc.ₜ = Σ [ CFᵢ / (1 + r)ⁱ ] ≥ 0",
    interpretationRule:
      "Siempre es mayor o igual al Payback Simple. Si el proyecto nunca recupera en términos descontados, su VAN es negativo.",
    example:
      "Un proyecto con Payback Simple de 14,4 meses puede tener un Payback Descontado de 16,1 meses al 12% anual de descuento.",
  },
  {
    id: "roi",
    term: "Retorno sobre la Inversión",
    acronym: "ROI",
    category: "Rentabilidad",
    shortDefinition:
      "Porcentaje de ganancia neta total obtenida en relación con el capital total desembolsado.",
    detailedExplanation:
      "Mide la eficiencia global del capital sin ponderar el calendario interno de flujos. Para comparar proyectos con distinta duración, InvestCore calcula tanto el ROI Total como el ROI Anualizado compuesto.",
    formula: "ROI Total = (Σ CFₜ) / Capital Invertido  |  ROI Anual = (1 + ROI)^(12/N) - 1",
    interpretationRule:
      "Un ROI Total alto en 5 años puede ser inferior a un ROI menor obtenido en 12 meses: compara siempre el ROI Anualizado y la TIR.",
    example:
      "Una ganancia neta de US$ 45.000 sobre US$ 150.000 invertidos en 18 meses equivale a un ROI Total de 30,0% (19,1% anualizado).",
  },
  {
    id: "cap-rate",
    term: "Tasa de Capitalización",
    acronym: "Cap Rate",
    category: "Inmobiliario",
    shortDefinition:
      "Rendimiento operativo anual de un inmueble antes de financiamiento e impuestos respecto a su valor total.",
    detailedExplanation:
      "Es el estándar global para comparar propiedades de renta independientemente de cómo se financien. Relaciona el Ingreso Operativo Neto (NOI) anual con el valor total de adquisición y puesta a punto del activo.",
    formula: "Cap Rate = NOI Anual / Valor Total de la Inversión",
    interpretationRule:
      "En renta residencial madura suele oscilar entre 5% y 8% en USD; en comercial o mercados emergentes suele exigirse 7% a 11%.",
    example:
      "Un departamento de US$ 240.000 que genera un NOI anual de US$ 18.000 ofrece un Cap Rate de 7,5% anual.",
  },
  {
    id: "cash-on-cash",
    term: "Retorno Cash-on-Cash",
    acronym: "CoC",
    category: "Inmobiliario",
    shortDefinition:
      "Porcentaje de flujo de caja anual antes de impuestos recibido sobre el capital propio efectivamente aportado.",
    detailedExplanation:
      "A diferencia del Cap Rate, el Cash-on-Cash incorpora el efecto del apalancamiento financiero (cuotas de crédito) y mide únicamente el retorno líquido sobre el dinero propio (equity) puesto por el inversor.",
    formula: "Cash-on-Cash = Flujo de Caja Neto Anual (antes de imp.) / Capital Propio Invertido",
    interpretationRule:
      "Si el Cash-on-Cash supera al Cap Rate, existe apalancamiento financiero positivo (la tasa del crédito es menor al rendimiento del activo).",
    example:
      "Si invertiste US$ 100.000 de capital propio (resto financiado) y tras pagar cuotas y gastos te quedan US$ 11.200/año, tu Cash-on-Cash es 11,2%.",
  },
  {
    id: "noi",
    term: "Ingreso Operativo Neto",
    acronym: "NOI",
    category: "Inmobiliario",
    shortDefinition:
      "Ingresos efectivos por renta (descontando vacancia) menos todos los gastos operativos del inmueble.",
    detailedExplanation:
      "Mide la capacidad pura del activo inmobiliario para generar caja operativa recurrente. Excluye cuotas de deuda (servicio de capital e intereses), depreciaciones contables, impuestos personales y mejoras mayores de capital (CAPEX).",
    formula: "NOI = Ingreso Bruto × (1 - % Vacancia) - OPEX Anual",
    interpretationRule:
      "Un NOI creciente o estable respecto al presupuesto indica gestión eficiente de ocupación y control de gastos de mantenimiento.",
    example:
      "Con US$ 25.800 de renta bruta anual, 6% de vacancia (US$ 24.252 efectivos) y US$ 5.760 de OPEX, el NOI anual es US$ 18.492.",
  },
  {
    id: "ltv",
    term: "Relación Préstamo-Valor",
    acronym: "LTV",
    category: "Inmobiliario",
    shortDefinition:
      "Proporción del valor total de un activo financiada mediante deuda o crédito hipotecario.",
    detailedExplanation:
      "Cuantifica el grado de apalancamiento y el riesgo financiero asociado a una inversión inmobiliaria o corporativa. Un LTV más alto reduce el equity inicial pero incrementa la vulnerabilidad ante caídas de ingresos o subas de tasas.",
    formula: "LTV = Monto de Deuda / Valor Total del Activo",
    interpretationRule:
      "Niveles por debajo de 65%–70% suelen considerarse prudentes; por encima de 80% elevan sensiblemente el riesgo de estrés de caja.",
    example:
      "Un préstamo de US$ 140.000 para comprar una propiedad valuada en US$ 220.000 implica un LTV de 63,6%.",
  },
  {
    id: "capex",
    term: "Gastos de Capital",
    acronym: "CAPEX",
    category: "Flujos y Costos",
    shortDefinition:
      "Desembolsos destinados a adquirir, construir o mejorar activos de largo plazo necesarios para el proyecto.",
    detailedExplanation:
      "Incluye compra de terreno, costos directos de construcción, maquinaria, equipamiento y reformas iniciales. Controlar el CAPEX real ejecutado frente al presupuestado es crítico porque un sobrecosto temprano impacta directamente en la TIR final.",
    formula: "% Ejecución CAPEX = (CAPEX Real Ejecutado / CAPEX Presupuestado) × 100",
    interpretationRule:
      "Desviaciones negativas (gasto real mayor al presupuestado) reducen el VAN dólar por dólar al ocurrir en los primeros períodos.",
    example:
      "En un edificio con presupuesto de obra de ₲ 6.500M, un desvío de +4% en acero y hormigón exige ajustar ventas o absorber menor margen.",
  },
  {
    id: "opex",
    term: "Gastos Operativos",
    acronym: "OPEX",
    category: "Flujos y Costos",
    shortDefinition:
      "Costos recurrentes necesarios para mantener la operación diaria de un negocio o propiedad.",
    detailedExplanation:
      "Comprende expensas, mantenimiento preventivo, seguros, impuestos prediales, administración, nómina y servicios públicos. Se devengan mes a mes y se deducen directamente de los ingresos operativos.",
    formula: "OPEX = Gastos Fijos Operativos + Gastos Variables de Operación",
    interpretationRule:
      "Mantener el OPEX controlado protege el NOI y el EBITDA frente a períodos de menor demanda o vacancia temporal.",
    example:
      "Un departamento de renta con US$ 480 mensuales entre expensas, seguro, administración e impuesto inmobiliario tiene US$ 5.760 de OPEX anual.",
  },
  {
    id: "ebitda",
    term: "Beneficio Antes de Intereses, Impuestos y Depreciación",
    acronym: "EBITDA",
    category: "Flujos y Costos",
    shortDefinition:
      "Resultado operativo puro de un negocio antes de estructura financiera, carga fiscal y partidas no monetarias.",
    detailedExplanation:
      "Sirve como aproximación rápida de la generación de caja operativa de una empresa y permite comparar negocios con diferentes niveles de deuda o políticas fiscales. No sustituye al Flujo de Caja Libre cuando hay fuerte CAPEX.",
    formula: "EBITDA = Ingresos Operativos - Costo de Ventas - OPEX (sin D&A)",
    interpretationRule:
      "Un margen EBITDA sostenido y creciente refleja escalabilidad operativa y apalancamiento de costos fijos.",
    example:
      "Un comercio que factura US$ 25.000/mes con US$ 10.500 de costo variable y US$ 6.200 de gastos fijos genera US$ 8.300 de EBITDA mensual (33,2%).",
  },
  {
    id: "fcf",
    term: "Flujo de Caja Libre",
    acronym: "FCF",
    category: "Flujos y Costos",
    shortDefinition:
      "Efectivo neto realmente disponible después de cubrir gastos operativos, impuestos e inversiones de capital.",
    detailedExplanation:
      "Es la base sobre la cual se calculan el VAN y la TIR. A diferencia de la utilidad contable, el Flujo de Caja Libre refleja el dinero real que entra o sale de la cuenta bancaria del proyecto en cada período.",
    formula: "FCF = Flujo Operativo (Ingresos - Costos - OPEX) - CAPEX - Δ Capital de Trabajo",
    interpretationRule:
      "Un proyecto puede mostrar utilidad contable positiva y quebrar por falta de FCF: gestiona siempre el flujo real mes a mes.",
    example:
      "Si en el Mes 5 ingresan ₲ 850M por cuotas de preventa y egresan ₲ 620M por certificados de obra, el FCF del mes es +₲ 230M.",
  },
  {
    id: "wacc",
    term: "Costo de Capital / Tasa de Descuento",
    acronym: "WACC",
    category: "Riesgo y Valoración",
    shortDefinition:
      "Tasa de rendimiento mínima exigida para compensar el riesgo del proyecto y el costo del financiamiento.",
    detailedExplanation:
      "Representa el costo promedio ponderado entre capital propio (equity) y deuda después de impuestos, o bien el costo de oportunidad del inversor. Es el parámetro clave que descuenta los flujos en el cálculo del VAN y el Payback Descontado.",
    formula: "WACC = (E / V) × Ke + (D / V) × Kd × (1 - t)",
    interpretationRule:
      "A mayor incertidumbre macroeconómica o riesgo sectorial, mayor debe ser la tasa de descuento aplicada al modelo.",
    example:
      "Si un inversor puede obtener 8% en bonos soberanos y exige +6% de prima por riesgo inmobiliario en Paraguay, su tasa de descuento es 14% anual.",
  },
  {
    id: "punto-equilibrio",
    term: "Punto de Equilibrio",
    acronym: "Break-even",
    category: "Flujos y Costos",
    shortDefinition:
      "Nivel mínimo de ingresos mensuales donde las ventas cubren exactamente todos los costos fijos y variables.",
    detailedExplanation:
      "Define el umbral de supervivencia operativa de un negocio o proyecto recurrente: por debajo de este nivel de facturación el proyecto quema caja cada mes; por encima comienza a generar contribución neta positiva.",
    formula: "Punto de Equilibrio = Costos Fijos Mensuales / (1 - % Costo Variable)",
    interpretationRule:
      "Cuanto menor sea el punto de equilibrio respecto a las ventas proyectadas, mayor resiliencia tendrá el negocio ante caídas de demanda.",
    example:
      "Con US$ 6.200 de gastos fijos mensuales y 42% de costo variable (margen 58%), el punto de equilibrio es US$ 10.690/mes.",
  },
  {
    id: "tasa-absorcion",
    term: "Tasa de Absorción",
    acronym: "Absorción",
    category: "Inmobiliario",
    shortDefinition:
      "Velocidad a la cual el mercado compra o alquila las unidades disponibles de un proyecto inmobiliario.",
    detailedExplanation:
      "Se expresa habitualmente en unidades vendidas por mes o en porcentaje del inventario absorbido por período. Una absorción más lenta que la proyectada desplaza los ingresos hacia adelante y deteriora la TIR aunque los precios se mantengan.",
    formula: "Tasa de Absorción = (Unidades Vendidas en Período / Inventario Disponible) × 100",
    interpretationRule:
      "Compara la absorción real trimestral contra el ritmo de preventa planificado para anticipar necesidades adicionales de capital de trabajo.",
    example:
      "Si un edificio de 24 departamentos vende 6 unidades en sus primeros 3 meses, su ritmo es de 2 unidades/mes (8,3% mensual del inventario).",
  },
  {
    id: "moic",
    term: "Múltiplo sobre Capital Invertido",
    acronym: "MOIC",
    category: "Rentabilidad",
    shortDefinition:
      "Cuántas veces recupera un inversor el capital efectivamente aportado al proyecto, expresado como múltiplo (ej. 1,85x).",
    detailedExplanation:
      "El MOIC (Multiple on Invested Capital o Equity Multiple) divide el total de distribuciones recibidas entre el total de capital aportado (Cash Calls). Complementa a la TIR porque mide la creación absoluta de riqueza sin depender de la duración del proyecto.",
    formula: "MOIC = Distribuciones Totales Recibidas / Capital Total Aportado",
    interpretationRule:
      "Un MOIC de 1,00x equivale a recuperar el capital sin ganancia. En desarrollos inmobiliarios suele buscarse 1,40x a 2,00x+ según plazo y riesgo.",
    example:
      "Si un socio aporta US$ 100.000 en cuotas y recibe US$ 165.000 totales al cierre, su MOIC es 1,65x (+65% neto).",
  },
  {
    id: "monte-carlo",
    term: "Simulación Monte Carlo",
    acronym: "Monte Carlo",
    category: "Riesgo y Valoración",
    shortDefinition:
      "Método cuantitativo que ejecuta cientos o miles de escenarios aleatorios controlados para medir la probabilidad de éxito de una inversión.",
    detailedExplanation:
      "En lugar de evaluar un único escenario estático, InvestCore ejecuta 1.000 iteraciones determinísticas variando ingresos, costos y posibles retrasos en cobros futuros. Permite conocer la probabilidad de obtener VAN > 0 y los percentiles P10 (pesimista), P50 (mediana) y P90 (optimista).",
    formula: "Prob(VAN > 0) = (Iteraciones con VAN > 0 / N Iteraciones) × 100",
    interpretationRule:
      "Una inversión robusta suele exhibir una probabilidad de VAN > 0 superior al 75%–80% y un percentil P10 manejable.",
    example:
      "Con ±15% de volatilidad en ventas y ±10% en costos de obra, un proyecto con P50 de +US$ 210k y 88% de probabilidad de VAN > 0 muestra un perfil de riesgo sólido.",
  },
  {
    id: "waterfall",
    term: "Cascada de Distribución y Retorno Preferente",
    acronym: "Waterfall",
    category: "Inmobiliario",
    shortDefinition:
      "Regla contractual de reparto de utilidades entre inversores (LP) y desarrollador/operador (GP) con prioridad de retorno preferente y promote.",
    detailedExplanation:
      "En proyectos con socios, el Waterfall protege primero a quienes aportan capital devolviendo el Retorno Preferente anual (Hurdle) y el 100% del capital invertido. Solo sobre el excedente de ganancia se paga un Promote (Carry) adicional al desarrollador u operador por su gestión.",
    formula: "1. Retorno Preferente (Hurdle) → 2. Devolución Capital → 3. Excedente: Promote GP + Pro-rata LP",
    interpretationRule:
      "Alinea incentivos: el operador (GP) maximiza su ganancia solo si el proyecto supera el retorno preferente comprometido a los inversores (LP).",
    example:
      "Con 8% de retorno preferente y 20% de promote al desarrollador, los inversores cobran primero su capital + 8% anual y el excedente se reparte 20% al GP y 80% a prorrata.",
  },
  {
    id: "tirm",
    term: "Tasa Interna de Retorno Modificada",
    acronym: "TIRM / MIRR",
    category: "Rentabilidad",
    shortDefinition:
      "Versión corregida de la TIR que descuenta flujos negativos al costo de financiamiento y reinvierte los positivos a la tasa WACC.",
    detailedExplanation:
      "La TIR tradicional asume que todos los flujos intermedios se reinvierten a la misma TIR (poco realista cuando la TIR es muy alta) y puede presentar múltiples raíces cuando el proyecto tiene varios cambios de signo. La TIRM elimina esas distorsiones entregando una única tasa anualizada robusta.",
    formula: "TIRM = (VF Flujos Positivos al WACC / VP Flujos Negativos al Costo Deuda)^(1/N) - 1",
    interpretationRule:
      "En proyectos con financiamiento elevado o varios aportes negativos intermedios, la TIRM ofrece una lectura más conservadora y realista que la TIR simple.",
    example:
      "Si una obra apalancada arroja TIR de 68% pero TIRM de 28,4% con WACC de 12%, la TIRM refleja mejor el rendimiento real compuesto del capital.",
  },
  {
    id: "dscr",
    term: "Ratio de Cobertura del Servicio de Deuda",
    acronym: "DSCR",
    category: "Riesgo y Valoración",
    shortDefinition:
      "Mide cuántas veces el flujo operativo (EBITDA / NOI) alcanza para pagar la cuota total del préstamo (interés + capital).",
    detailedExplanation:
      "Es el indicador principal que evalúan los bancos antes de aprobar financiamiento de proyectos o hipotecas comerciales. Un DSCR menor a 1,0x indica que el proyecto no genera caja suficiente para pagar la cuota mensual sin aportes adicionales.",
    formula: "DSCR = EBITDA (o NOI) del Período / (Intereses + Amortización de Capital)",
    interpretationRule:
      "Los bancos exigen habitualmente DSCR ≥ 1,25x como colchón mínimo de seguridad. Por debajo de 1,0x existe riesgo directo de estrés de liquidez.",
    example:
      "Si un negocio genera US$ 15.000 de EBITDA mensual y su cuota bancaria es US$ 10.000, su DSCR es 1,50x (cobertura bancaria saludable).",
  },
  {
    id: "margen-seguridad",
    term: "Margen de Seguridad",
    acronym: "Margen Seg.",
    category: "Riesgo y Valoración",
    shortDefinition:
      "Porcentaje en que pueden caer las ventas actuales antes de tocar el Punto de Equilibrio y entrar en zona de pérdida.",
    detailedExplanation:
      "Cuantifica el colchón comercial del negocio o inmueble respecto a cada nivel de equilibrio (operativo, contable, caja/deuda e inversión VAN = 0). Permite detectar de un vistazo cuán vulnerable es el proyecto ante caídas de demanda o vacancia.",
    formula: "Margen de Seguridad (%) = (Ventas Actuales - Punto de Equilibrio) / Ventas Actuales",
    interpretationRule:
      "Un margen de seguridad superior al 25%–30% brinda holgura operativa; si es negativo, las ventas proyectadas no alcanzan para cubrir ese nivel de equilibrio.",
    example:
      "Si vendes US$ 35.000/mes y tu punto de equilibrio operativo es US$ 14.000/mes, tienes un Margen de Seguridad de +60%.",
  },
  {
    id: "tir-economica",
    term: "TIR Económica (Sin Deuda) vs. Financiera",
    acronym: "TIR Econ.",
    category: "Rentabilidad",
    shortDefinition:
      "Rentabilidad intrínseca pura del activo o negocio asumiendo 100% capital propio, separada del efecto del apalancamiento bancario.",
    detailedExplanation:
      "Permite verificar si el negocio es bueno por sí mismo antes de tomar deuda. Si la TIR Económica supera el costo de la deuda bancaria, el apalancamiento es positivo y eleva la TIR Financiera del capital propio; si es menor, la deuda destruye valor.",
    formula: "Apalancamiento Positivo  ⇔  TIR Económica (sin deuda) > Tasa del Préstamo",
    interpretationRule:
      "Nunca apalanques un proyecto cuya TIR Económica sea inferior a la tasa de interés bancaria, ya que amplificará las pérdidas.",
    example:
      "Un alquiler con TIR Económica de 9,2% financiado al 6,8% eleva la TIR Financiera del equity a 14,5% gracias al apalancamiento positivo.",
  },
];

export const GLOSSARY_MAP: Record<string, GlossaryTerm> = Object.fromEntries(
  GLOSSARY_TERMS.map((item) => [item.id, item])
);
