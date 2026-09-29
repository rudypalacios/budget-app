# Historial — instrucciones de implementación

> **Destinatario:** Claude Code, trabajando en el repo `rudypalacios/budget-app`.
> **Ubicación de estos archivos:** `.claude/design/pages/03-historial.md` (este
> documento).
> **Prototipo de referencia:** `.claude/design/prototypes/historial-v2.html` — ábrelo y
> compáralo contra `src/app/(tabs)/history.tsx` antes de escribir código.
> **Este documento es independiente de la Etapa A** (`04-etapa-a-datos.md`) — Historial
> no usa `fixedAmount`/`isStatementRemainder`/`recurrenceEnd`, así que puede
> implementarse antes o después de esa fase, en cualquier orden.
>
> Verificado contra `develop` en el commit `1334d21`.

---

## 0. Reglas de trabajo (obligatorias — idénticas a Presupuesto/Ajustes)

1. **Lee primero:** este documento completo y `CLAUDE.md` (*Working process*, *Stage
   Closeout Checklist*, *Code style*, *Git conventions*).
2. **Una fase a la vez**, cada una en su rama y su PR, creada **desde `develop`
   actualizado**. Si la fase anterior no está fusionada, detente y pregunta.
3. **Plan antes del código:** al iniciar cada fase, escribe un plan corto (archivos,
   pruebas, dudas) y espera aprobación.
4. **No inventes.** Si algo no está aquí ni en el código citado, pregunta. Si un dato de
   la §2 no coincide con lo que ves en el repo, avísalo antes de seguir.
5. **Sin merge automático.** Reporta rama + hash (plantilla en la §9).
6. Commits: `feat(history): … (Historial redesign, fase N)`.
7. Estilo del repo: TypeScript estricto sin `any`; lógica en `src/lib` con pruebas
   unitarias junto al archivo; comentar el porqué.
8. Textos: toda cadena visible sale de `es.json`/`en.json`, mismas claves en ambos,
   plurales `_one`/`_other` + `count`.

---

## 1. Aviso importante: esto **no es solo un reskin**

A diferencia de Ajustes o del reskin de Monedas, Historial hoy es una pantalla **de solo
lectura**: no tiene filtros, búsqueda, ni ninguna acción por fila (ni un menú ⋮). El
prototipo agrega filtro por tipo, búsqueda, una hoja de detalle por movimiento, y
**edición/deshacer directamente desde aquí**. Esto es una **ampliación real de alcance**,
no cosmética — dilo explícitamente en tu plan de fase 1 y trátalo como tal (equivalente
al "modo Agrupar" nuevo de `05-panel.md`), no como un ajuste puntual.

**Dentro:** `src/app/(tabs)/history.tsx` (reescritura sustancial), nuevo
`src/lib/history-filters.ts` (búsqueda/filtro, con pruebas), el chart con datos reales
(§4), i18n.

**Fuera:** el modelo de datos (ningún campo nuevo), Panel/Gastos/Ingresos (aunque
Historial reutiliza sus funciones de lectura), `firestore.rules`.

---

## 2. Estado actual verificado (`1334d21`)

| Archivo | Qué hace hoy |
|---|---|
| `src/app/(tabs)/history.tsx` (197 líneas) | `buildHistoryRows` filtra `paid \|\| skipped` de `buildPaymentRows(expenses, incomes)` (ya existe y ya excluye no-activos). Agrupa por mes (`groupByMonth`, `Intl.DateTimeFormat`); acordeón con el mes más reciente expandido por defecto y los demás colapsados (`HistoryMonthGroup`, ya construido en `fix/ux-polish-round-4`). Cada fila: nombre, `CategoryLabel`, chip "Omitido" si `skipped`, monto con signo/color (`formatCurrencyWithConversion`). **Sin filtro, sin búsqueda, sin ⋮, sin hoja de detalle.** Gráfico: `LineChart` con **`sampleMonthlyTotals`** — dato de ejemplo hardcodeado, **no** los movimientos reales del usuario. |
| `src/components/ui/line-chart.tsx` | Componente real (`react-native-svg`), ya usado — no rediseñar el componente en sí, solo lo que le pasas como datos (§4). |
| `src/lib/payments-dashboard.ts` | `buildPaymentRows` ya expone `PaymentRow` (con `date`, `paid`, `skipped`, `amount`, `amountInDefaultCurrency`, `currency`, `direction`, `categoryId`, `kind`, `recurringExpenseId`/`recurringIncomeId`) — reutilízalo, no dupliques la lectura de `expenses`/`incomes`. |
| `src/store/expenses.ts`/`incomes.ts` | `setExpensePaid`/`setIncomeReceived` (deshacer = `paid=false`), `setExpenseSkipped`/equivalente (reactivar = `skipped=false`) — todo ya existe y es lo que este documento reutiliza para las acciones de la hoja de detalle (§6). Ninguna función nueva de store hace falta aquí. |
| `src/components/ui/action-sheet.tsx` | Real, del rediseño de Presupuesto — úsalo para la hoja de filtro y la hoja de detalle/edición (§5, §6). |
| `src/constants/sample-data.ts`'s `sampleMonthlyTotals` | Sigue existiendo y en uso solo aquí — una vez que el gráfico use datos reales (§4), confirma si algo más lo importa antes de considerar quitarlo; si no, déjalo (no es parte del alcance de esta fase decidir su destino salvo que ya no lo use nadie). |

---

## 3. Estructura, de arriba a abajo

1. **Encabezado:** título "Historial".
2. **Botón de filtro** (chip que muestra el filtro activo, o botón "Filtrar" si es
   "Todo" — ver prototipo `historial-v2.html` línea ~332) + **campo de búsqueda**
   (texto libre, ver §5).
3. **Tarjeta del gráfico:** "Gastos de los últimos 6 meses" + botón de información (ⓘ)
   que abre la hoja de datos accesibles (§4.2) + `LineChart`.
4. **Lista agrupada por mes** (acordeón, mes más reciente expandido) — ya construida,
   ajustar solo para aplicar el filtro/búsqueda activos y agregar el ⋮/tap por fila
   (§6).

---

## 4. Gráfico con datos reales

### 4.1 Cálculo

Sustituye `sampleMonthlyTotals` por una función pura nueva,
`computeMonthlySeries(expenses, incomes, categories, months = 6)` en
`src/lib/history-chart.ts` (con pruebas unitarias), que para cada uno de los últimos
`months` ciclos calendario devuelve:

```ts
type MonthlyPoint = {
  label: string;        // "sep 2026" — mismo formato que ya usa groupByMonth, o abreviado si el chart lo requiere
  isCurrent: boolean;   // el ciclo en curso — se marca con "*" (§4.2)
  expenseTotal: number; // Σ amountInDefaultCurrency de gastos PAGADOS ese mes (por paidDate, igual que budget.tsx — ver cycle.ts)
  incomeTotal: number;  // Σ amountInDefaultCurrency de ingresos RECIBIDOS ese mes
  net: number;          // incomeTotal - expenseTotal
};
```

- Usa `src/lib/cycle.ts` (`getCurrentCycleRange`/`isWithinCycle`, ya existentes) para
  determinar a qué ciclo pertenece cada `paidDate` — **no inventes tu propio cálculo de
  mes**, reutiliza el mismo utilitario que ya usa `budget.tsx` (Stage post-13 review) y
  que ya es la convención documentada del repo.
- Meses **omitidos** no cuentan en `expenseTotal`/`incomeTotal` (son movimientos
  resueltos pero sin dinero real de por medio — mismo principio que RN-PAN-C2 del
  Panel, aunque esa regla vive en `05-panel.md`; aquí aplica igual por la misma razón:
  omitir no mueve dinero).
- La **línea de presupuesto** del gráfico (ver prototipo, "la línea es la suma de tus
  presupuestos actuales por categoría: no guarda historial de cambios") = Σ
  `Category.monthlyBudget` de las categorías de tipo `expense`/`both` **activas hoy**
  (no un histórico — el prototipo lo aclara explícitamente y es una simplificación real
  del diseño, no del prototipo: no hay que reconstruir presupuestos pasados). Constante
  para los 6 meses mostrados, no una serie.

### 4.2 Hoja de información del gráfico (ⓘ)

`ActionSheet` con:
- Texto: "Las barras son lo pagado en cada mes, por fecha de pago. La línea es la suma
  de tus presupuestos actuales por categoría: no guarda historial de cambios. * es el
  mes en curso."
- Una **tabla accesible** con los mismos datos que el gráfico (mes, gastos, ingresos,
  neto) — es la alternativa textual para lectores de pantalla, ya que un SVG de
  `react-native-svg` no es accesible por sí solo. Usa `caption` visualmente oculto
  ("Datos del gráfico") + encabezados de columna reales, no solo texto en negrita.
- Línea final: "Presupuestado: Q x al mes." (el total de la línea de presupuesto, §4.1).

---

## 5. Filtro y búsqueda (funcionalidad nueva)

- **Botón de filtro** (encabezado): abre `ActionSheet` con 4 opciones exclusivas (✓ en
  la activa): **Todo** / **Solo gastos** / **Solo ingresos** / **Solo omitidos**. El
  botón del encabezado muestra el nombre del filtro activo con una "×" para quitarlo
  cuando no es "Todo" (ver prototipo).
- **Campo de búsqueda:** texto libre, compara contra el nombre del movimiento
  (normalizado, sin acentos/mayúsculas — reutiliza `normalizeSearchText` si ya existe
  de Ajustes, o créalo en `src/lib/` con su prueba si no).
- Ambos se combinan (AND). Función pura `filterHistoryRows(rows, { type, query })` en
  `src/lib/history-filters.ts`, con pruebas unitarias por cada combinación.
- **Estado vacío:** sin resultados de búsqueda → "Sin resultados para «{query}»."; sin
  movimientos de ese tipo → "No hay movimientos de este tipo."
- El filtro/búsqueda actúan **dentro de cada mes visible** (no cambian qué meses se
  muestran ni el acordeón); un mes que queda sin filas tras filtrar no se muestra.

---

## 6. Detalle, edición y deshacer por fila (funcionalidad nueva)

Cada fila del historial se vuelve **interactiva** (hoy no lo es): tocarla abre una hoja
de detalle.

### 6.1 Hoja de detalle

`ActionSheet`, título = nombre del movimiento. Contenido (pares clave-valor):

| Campo | Siempre / condición |
|---|---|
| Tipo | "Ingreso"/"Gasto" · "Recurrente"/"Único" |
| Categoría | siempre |
| Grupo | solo si tiene `recurringGroupId` con nombre de grupo activo |
| Vencía | fecha esperada (`date`) |
| Estado | "Omitido este mes" si `skipped` — en ese caso, **no** se muestran los campos de pago/monto siguientes |
| Pagado el / Recibido el | `paidDate` (si no `skipped`) |
| Monto | monto nativo |
| Cobrado en Q / Recibido en Q + Tipo de cambio | solo si `currency !== defaultCurrency` |

**Acciones** (debajo, según estado):
- **Omitido:** botón "Reactivar" ("Vuelve a quedar pendiente en el Panel") —
  `setExpenseSkipped(id, false)` / equivalente de ingreso.
- **No omitido:** "Editar pago"/"Editar recepción" ("Monto y fecha", o "Monto, cobrado
  en Q y fecha" si es moneda extranjera) + separador + "Deshacer pago"/"Deshacer
  recepción" (peligro) — `setExpensePaid(id, false)`/`setIncomeReceived(id, false)`
  (ya limpia `paidDate`, conserva el último `amount`, mismo comportamiento que el check
  del Panel — RN-PAN-B15, definida en `05-panel.md` §5, reutilizada aquí sin cambios).

### 6.2 Hoja de edición (corrección de un pago ya hecho)

Campos: **Monto** (nativo; label "Monto ($)"/"Monto (Q)" según si es extranjero) +
**Cobrado/Recibido en Q** (solo si extranjero, con línea de tipo de cambio derivado en
vivo, mismo cálculo que `05-panel.md` §10) + **Fecha de pago/recepción**. Guardar valida
monto > 0 y, si extranjero, Q > 0 — error "Revisa los montos: deben ser mayores que 0."
Al guardar: recalcula `exchangeRateToDefault`/`amountInDefaultCurrency` con la misma
fórmula del pago con dos montos (`04-etapa-a-datos.md` §5) si esa fase ya está
implementada; si no, usa el camino existente de un solo monto y **pregúntame** si
prefieres esperar a Etapa A antes de construir el campo "Cobrado en Q" editable aquí, ya
que ambos documentos tocan la misma fórmula.

---

## 7. Preguntas que debes hacerme **antes** de la fase 1

**P1.** Confirma si conviene una sola fase para filtro+búsqueda+detalle+edición, o
separarlas (p. ej. fase 1: gráfico con datos reales + acordeón sin tocar; fase 2:
filtro/búsqueda; fase 3: detalle/edición/deshacer) — es tu llamada de secuencia, pero
dime la propuesta en tu primer plan antes de empezar a codificar cualquiera.

**P2.** La edición de un pago ya hecho (§6.2) con dos montos depende de la misma fórmula
de derivación de tasa que `04-etapa-a-datos.md` §5 — ¿esa fase ya está implementada?
Si no, dime si prefieres que Historial la reimplemente de forma acotada aquí (solo para
este caso) o que espere a que Etapa A la construya para reutilizarla.

**P3.** ¿El botón "Editar pago"/"Editar recepción" debe estar disponible para **toda**
fila pagada, o solo para instancias/únicos que cumplan alguna condición (p. ej. no
tiene sentido corregir el monto de un recurrente fijo en moneda por defecto, ya que
nunca se confirma)? El prototipo lo ofrece siempre — confírmame si eso es correcto o si
hay que restringirlo antes de construirlo.

---

## 8. Accesibilidad (checklist)

- Objetivos táctiles ≥ 44 px (fila completa como botón, botón de filtro, opciones de
  la hoja, ⓘ del gráfico).
- `accessibilityRole="button"` + `accessibilityLabel` en cada fila (nombre + monto +
  fecha, para que un lector de pantalla no dependa solo de tocar para saber qué hay).
- Tabla de datos del gráfico (§4.2) con encabezados reales, no solo texto en negrita.
- Estado del filtro anunciado (`accessibilityLiveRegion`/`aria-live` si cambia sin
  navegación, p. ej. al quitar el filtro con la "×" del chip).
- Escala de fuente 150 %: nombres largos a varias líneas, nada truncado.
- Contraste ≥ 4,5:1 en claro y oscuro.

---

## 9. Plantilla de reporte de cada fase

```
Historial redesign — fase N: <nombre>
Rama: <rama> · Commit: <hash> · Árbol limpio: sí
Origen: develop @ <hash>
tsc --noEmit: <ok> · npm run lint: <ok> · npm test: <n>/<n>
Archivos tocados: <lista>
Desviaciones del plan aprobado: <lista o "ninguna">
Claves i18n añadidas/cambiadas/retiradas: <lista>
Verificación manual (claro/oscuro, 150 %): <checklist>
Dudas abiertas: <lista o "ninguna">
```

---

## 10. Simplificaciones del prototipo (no replicar)

`hoy` fijo, fechas acotadas a sep–oct 2026, tasa de cambio fija, presupuesto fijo de
ejemplo (`BUDGET`) — en la app, calculado en vivo de `Category.monthlyBudget` (§4.1).
