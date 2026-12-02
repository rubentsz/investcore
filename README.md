# InvestCore

Plataforma web minimalista de finanzas cuantitativas para evaluar, simular y controlar inversiones reales frente a lo proyectado.

## Stack Tecnológico

- **Framework:** Next.js (App Router), React 19, TypeScript (`strict: true`)
- **UI & Visualización:** Tailwind CSS, Lucide React, Recharts (`tabular-nums` en todas las cifras)
- **Persistencia Dual:**
  - **Supabase (PostgreSQL):** esquema listo para ejecutar en [`supabase/schema.sql`](./supabase/schema.sql)
  - **Modo Local / Demo (`localStorage`):** 100% funcional sin credenciales externas, con 2 proyectos realistas precargados (*Desarrollo Inmobiliario en Asunción en PYG* con 6 meses cerrados y desviaciones reales + *Inmueble para Renta en USD* en fase inicial)

## Motor Financiero (`src/lib/finance-engine.ts`)

Todas las métricas se ejecutan mediante funciones puras y determinísticas:

- **VAN (NPV):** Descuento de flujos período a período convirtiendo la tasa anual efectiva a mensual (`(1 + rₐ)^(1/12) - 1`).
- **TIR (IRR):** Algoritmo **Newton-Raphson** multi-semilla con fallback automático por **bisección** para garantizar convergencia en flujos no convencionales.
- **Payback Simple y Payback Descontado:** Recuperación exacta en meses con interpolación lineal.
- **ROI Total y ROI Anualizado.**
- **Métricas Inmobiliarias y Operativas:** Cap Rate, Cash-on-Cash Return, NOI, LTV, Punto de Equilibrio y tasa real ajustada por inflación (Fisher).
- **Motor Dinámico (Actuals + Forecast):** Combina períodos cerrados/ejecutados con los proyectados restantes para recalcular en tiempo real la **TIR Actualizada** y el **VAN Actualizado** frente a la línea base original.

## Módulos Principales

- **`/` — Dashboard / Proyectos:** Resumen consolidado del portafolio en divisa normalizada y tarjetas de proyectos con progreso de ejecución CAPEX.
- **`/proyectos/[id]` — Planificado vs. Real:** 4 tarjetas KPI comparativas, gráficos Recharts (Flujo Neto Mensual + Curva Acumulada con cruce de Payback) y tabla maestra con edición inline, cierre de períodos, notas y exportación CSV.
- **`/nuevo-proyecto` — Plantillas:** 4 plantillas (*Desarrollo Inmobiliario*, *Inmueble para Renta*, *Negocio Operativo*, *Inversión Financiera*), soporte multi-país (`PY`, `US`, `ES`, `BR`, `AR`) y multi-moneda (`PYG`, `USD`, `EUR`, `BRL`, `ARS`) con simulación en vivo.
- **`/comparador` — Comparador Multi-Proyecto:** Matriz comparativa y gráficos normalizados a moneda común con tipos de cambio editables en el header.
- **`/glosario` — Glosario Financiero Contextual:** 16 términos financieros esenciales en español integrados mediante `<FinanceTerm termKey="..." />` en KPIs y formularios.

## Inicio Rápido

```bash
npm install
npm run dev
```

Abre `http://localhost:3000` en tu navegador. La aplicación inicia inmediatamente en **Modo Local / Demo**.

### Conectar Supabase (Opcional)

1. Ejecuta el script [`supabase/schema.sql`](./supabase/schema.sql) en el SQL Editor de tu proyecto Supabase.
2. Copia `.env.example` a `.env.local` y completa `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. Reinicia el servidor de desarrollo; InvestCore detectará automáticamente las credenciales y habilitará la sincronización con Supabase.
