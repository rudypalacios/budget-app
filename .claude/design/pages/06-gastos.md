# Gastos — instrucciones de implementación

> **Destinatario:** Claude Code, trabajando en el repo `rudypalacios/budget-app`.
> **Ubicación de estos archivos:** `.claude/design/pages/06-gastos.md` (este documento).
> **Prototipo de referencia:** `.claude/design/prototypes/gastos-v1.html`.
> **Depende de:** `04-etapa-a-datos.md` (esquema) y `05-panel.md` §5 (reglas de negocio
> compartidas, referenciadas aquí por ID — no las repite completas). Lee ambos primero.
>
> Verificado contra `develop` en el commit `1334d21`.

---

## 0. Reglas de trabajo

Idénticas a `05-panel.md` §0 — léelas ahí. Commits: `feat(expenses): … (Gastos
redesign, fase N)`.

---

## 1. Propósito y alcance

Gastos (`src/app/(tabs)/expenses.tsx`) es la **casa de las reglas** de los gastos:
define cómo se comporta un recurrente **de aquí en adelante** y administra los gastos
únicos y los grupos como contenedores. Todo lo que el Panel deja de hacer (nombre,
categoría, monto fijo, grupo por defecto, resto del estado de cuenta, fin,
recordatorios, detener el recurrente, renombrar/eliminar grupos) ocurre aquí.

**Dentro:** `src/app/(tabs)/expenses.tsx`, `src/components/recurring-definition-row-item.tsx`,
`src/components/expense-form.tsx`, `src/components/recurring-expense-form.tsx`,
`src/components/recurring-group-field.tsx`, `src/components/ui/group-picker-dialog.tsx`,
`src/components/ui/group-name-dialog.tsx`, `src/components/budget-recommendation-badge.tsx`
(verificar si ya tiene el look v9 de Presupuesto — si sí, no rehacer), i18n.

**Fuera:** Ingresos (documento separado, `07-ingresos.md`), Panel (`05-panel.md`,
salvo el punto de integración §6 de este documento), `firestore.rules` fuera de lo
aprobado en Etapa A.

---

## 2. Estado actual verificado (`1334d21`)

| Archivo | Qué hace hoy |
|---|---|
| `src/app/(tabs)/expenses.tsx` (375 líneas) | **Ya tiene agrupación completa** en ambas secciones ("Recurrentes" y "Una vez"): `groupRowsIntoSections`, `GroupPickerDialog`, `GroupHeaderRow`, un `renderGroupSections` compartido. Ya reusa `PaymentRowItem` para "Una vez" (incluye `formatCurrencyWithConversion`). **Esto es más de lo que el prototipo original asumía** — no reconstruyas la agrupación desde cero; este documento describe el **reskin visual y los campos de formulario nuevos** (Etapa A), no la mecánica de grupos, que ya existe y funciona. |
| `src/components/recurring-definition-row-item.tsx` | Ya existe, ya usado en ambas pantallas (Panel y Gastos). Verifica su anatomía actual antes de "ampliarla" — puede que ya muestre buena parte de lo que la §2.3 de este documento pide. |
| `src/components/budget-recommendation-badge.tsx` | Ya tiene el look v9 (Presupuesto lo actualizó y esto también afecta la vista de Expenses, según `CLAUDE.md`). **No la rediseñes de nuevo** — solo confirma que su render en esta pantalla coincide con §2.6. |
| `src/store/recurring-groups.ts` | CRUD + ciclo de vida completo, ya con pantalla de administración (`src/app/recurring-groups/index.tsx`, del fix post-Stage-18). Renombrar/eliminar grupo **ya existe ahí** — verifica si ese flujo ya cumple §3.2/§3.5 de este documento o si falta ajustar solo el texto/anatomía visual. |
| Campos nuevos de Etapa A (`fixedAmount`, `isStatementRemainder`, `recurrenceEnd`) | **No existen todavía.** Este documento asume que `04-etapa-a-datos.md` ya se implementó — si no, detente y haz esa fase primero. |

---

## 3. Delta frente a la pantalla actual

| Tema | Hoy | Rediseño |
|---|---|---|
| Lista | Ya con Recurrentes/Únicos + grupos | Se mantiene la estructura; ajustar anatomía de fila (§2.3/§2.4) y encabezados (`SectionHeader trailingText`) |
| Monto fijo | No existe el campo | Interruptor en el formulario (Etapa A `fixedAmount`) |
| Resto del estado de cuenta | No existe | Interruptor "Es lo que sobra del total" (solo con grupo), Etapa A `isStatementRemainder` |
| Fin de recurrencia | No existe | Select "Termina" (Nunca/N pagos/fecha), Etapa A `recurrenceEnd` |
| "Aplicar también al mes actual" | No existe | Casilla en edición (RN-PAN-A4) |
| Menú ⋮ de fila | Ya en `ActionSheet`/`OverflowMenu` (verificar cuál) | Editar / Grupo… / Archivar / Eliminar, con descripciones (§3.1) |
| Formulario | Pantalla propia (`/expenses/new`, `/recurring-expenses/…`) | Se mantiene como pantalla propia (no hoja) — agrega los campos nuevos |

---

## 4. Lista

### 4.1 Encabezado

Título "Gastos" + FAB existente (mismo patrón que hoy) para "+ Nuevo".

### 4.2 Secciones

| Sección | Encabezado (`trailingText`) | Vacío |
|---|---|---|
| **Recurrentes** | `N · Q x al mes` (Σ del equivalente en Q de definiciones activas — RN-PAN-F8) | "Todavía no tienes gastos recurrentes." |
| **Únicos** | `N` | "No tienes gastos únicos." |

Dentro de cada sección: primero una tarjeta con los gastos sin grupo, luego una tarjeta
por grupo con miembros de esa sección (ya construido — verificar visualmente, no
reconstruir).

### 4.3 Fila de definición recurrente

Toda la fila (excepto el kebab) abre el formulario de edición.

```
Nombre                                        ≈ $ 6.45        [⋮]
Vence el día 25 · Monto fijo                   ≈ Q 49.99
Suscripciones · Quedan 8 pagos
```

| Línea | Regla |
|---|---|
| 1 | Nombre (varias líneas si hace falta) |
| 2 | `Vence el día D · ` + uno de: **"Resto del estado de cuenta"** (si `isStatementRemainder`), **"Monto fijo"** (si `fixedAmount`), **"Monto variable"** |
| 3 | `Categoría` + ` · Quedan N pagos` / ` · Último pago` si tiene `recurrenceEnd` (derivado — ver `04-etapa-a-datos.md` §3) |
| Monto | `≈` si es variable o resto; nativo; extranjera → línea 2 `≈ Q x` |

### 4.4 Fila de gasto único

```
Orange Host                                    $ 13.88        [⋮]
Pendiente · vence 4 sep                        ≈ Q 107.85
Programación
```

Línea 2: `Pagado|Pendiente · vence {día mes}`. Sin `≈` en línea 1 (monto exacto).

### 4.5 Tarjeta de grupo

Ya construida (verifica anatomía): cabecera con ícono, nombre, "N gasto(s)", total Q de
esa sección, chevron, ⋮ del grupo (hermano del botón de expandir). Miembros ordenados
por día/fecha.

### 4.6 Chip de recomendación de presupuesto

```
Promedio 6 meses Q 112.00 vs presupuestado Q 85.00
[ Actualizar presupuesto ]  [ Mantener actual ]
```

Ya existe el motor (`budgetRecommendation.status`) y el badge con look v9 — **no
reimplementar los umbrales** (10 %/Q20 viven en `budget-recommendation.ts`). Verifica
solo que se muestre igual aquí que en Presupuesto. "Actualizar presupuesto" cambia
`amount` de la definición desde el próximo mes; "Mantener actual" descarta
(`dismissBudgetRecommendation`).

---

## 5. Menús ⋮

### 5.1 De una fila (definición o único)

| Opción | Descripción (recurrente / único) |
|---|---|
| **Editar** | "Monto, día, grupo, recordatorios…" / "Nombre, monto, fecha y grupo" |
| **Grupo…** | "Dónde nace cada mes" / "En qué grupo queda" |
| *(separador)* | |
| **Archivar** | "Deja de generarse y conserva el historial" / "Lo oculta y conserva el historial" |
| **Eliminar** (peligro) | "Deja de generarse y va a la papelera" / "Va a la papelera y se puede restaurar" |

### 5.2 De un grupo

| Opción | Descripción |
|---|---|
| **Renombrar** | "El nombre cambia en todos lados" |
| *(separador)* | |
| **Eliminar grupo** (peligro) | "Los gastos quedan sin grupo; se puede restaurar" |

Verifica si esto ya existe (vía `src/app/recurring-groups/index.tsx`) antes de
reconstruirlo aquí — puede que solo falte enlazar el mismo flujo desde el ⋮ de la
tarjeta de grupo en esta lista.

### 5.3 Hoja "Grupo…" (asignar grupo por defecto)

Lista: "Sin grupo" + cada grupo activo (✓ en el actual); separador; campo "Nuevo grupo";
para recurrentes con instancia de este mes sin pagar/omitir, casilla **"Aplicar también
al mes actual"** (RN-PAN-A4, desmarcada); botón "Crear y usar" / cancelar.

Elegir aplica de inmediato y cierra. Mensaje: `«X» ahora está en «G»` / `«X» quedó sin
grupo` + para recurrentes: `, también este mes.` o `; el cambio empieza el próximo
mes.`; si era resto y deja de serlo (RN-PAN-D12): ` Dejó de ser lo que sobra del
total.`

### 5.4 Archivar / Eliminar (RN-PAN-E2…E4)

- **Único, o recurrente con instancia de este mes ya pagada/omitida:** directo, aviso
  con [Deshacer] (8 s).
- **Recurrente con instancia sin pagar/omitir:** hoja *"{nombre} ya tiene su gasto de
  este mes sin pagar. ¿Qué hacemos con él?"* — "Mantener el de este mes" (por defecto) /
  "Quitar también el de este mes".
- Nunca se borra historial de pagos (RN-PAN-E3).

### 5.5 Eliminar grupo

Hoja: *"Sus N gasto(s) queda(n) sin grupo, tanto recurrentes como únicos. Ninguno se
borra. Si restauras el grupo, vuelven a él."* Efecto: grupo a papelera; miembros sin
grupo (RN-PAN-D10); aviso con [Deshacer].

---

## 6. Formulario (crear / editar)

Pantalla propia (no hoja) con encabezado, botón "Volver", barra fija inferior con
Cancelar y Crear/Guardar cambios.

### 6.1 Campos y visibilidad

| Orden | Campo | Recurrente | Único | Detalle |
|:-:|---|:-:|:-:|---|
| 0 | Tipo (Recurrente/Único) | solo creación | | |
| 1 | Nombre | ✓ | ✓ | Obligatorio |
| 2 | Categoría | ✓ | ✓ | Obligatoria |
| 3 | Monto presupuestado/Monto + Moneda | ✓ | ✓ | > 0; línea "≈ Q x" si moneda ≠ default |
| 4a | Vence el día del mes | ✓ | – | 1–31; "si el mes no tiene ese día, se usa el último" |
| 4b | Vence (fecha) | – | ✓ | |
| 5 | **Monto fijo** (interruptor, Etapa A `fixedAmount`) | ✓ | – | "Se paga con un toque, sin confirmar el monto..." |
| 6 | **Grupo** (abre §5.3) | ✓ | ✓ | Muestra nombre o "Sin grupo" |
| 7 | **Es lo que sobra del total** (Etapa A `isStatementRemainder`, solo si hay grupo) | ✓ | – | Deshabilitado si otro miembro ya lo es, con nota |
| 8 | **Termina** (Etapa A `recurrenceEnd`: Nunca/N pagos/fecha) | ✓ | – | "Al terminar se archiva solo y conserva el historial" |
| 9 | Recordatorio (usar ajuste general/sí/no + días) | ✓ | – | Ya existe el campo base (`remindersEnabled`/`reminderLeadDays`) — solo confirma que el formulario ya lo expone bien |
| 10 | Empieza (Este mes/El próximo) | solo creación | – | |
| 11 | **Aplicar también al mes actual** (RN-PAN-A4/A5) | solo edición, si aplica | – | Nota si pagada/omitida en vez de casilla |

### 6.2 Validación (orden)

1. Nombre vacío → "Escribe un nombre."
2. Categoría vacía → "Escribe una categoría."
3. Monto ≤ 0 → "Escribe un monto mayor que 0."
4. (rec.) día fuera de 1–31 → "El día de vencimiento debe estar entre 1 y 31."
5. (rec.) "N pagos" con N < 1 → "Escribe cuántos pagos faltan (1 o más)."
6. (rec.) fecha de fin inválida → mensaje de fecha inválida (cualquier mes futuro, sin
   el rango sep–oct del prototipo).
7. (rec.) recordatorio "Sí" con días fuera de 1–14 → "Los días de aviso van de 1 a 14."
8. (rec.) resto sin grupo → "“Es lo que sobra del total” necesita un grupo."
9. (rec.) resto y otro miembro ya lo es → "«{otro}» ya es lo que sobra en este grupo."
10. (único) fecha inválida → mensaje de fecha inválida.

### 6.3 Guardar

- Tasa: default → 1; misma moneda ya configurada → conserva la tasa del registro; nueva
  moneda → tasa configurada en Ajustes/Monedas.
- Edición de recurrente con casilla marcada y aplicable →
  `applyDefinitionChangeToCurrentInstances` (`04-etapa-a-datos.md` §5).
- Mensaje: recurrente → `«X» actualizado` + `; también este mes.` / `; el cambio
  empieza el próximo mes.` (si cambió monto/moneda/día/grupo) o solo `.` (RN-PAN-A8).
  Único → `«X» actualizado.` Creación: `«X» creado` + rec.: `; ya aparece este mes.` /
  `; aparecerá el próximo mes.`
- Tras guardar: vuelve a la lista, o al **Panel** si se llegó desde "Editar
  recurrente…" (§7).

### 6.4 Salir con cambios

Reusa el patrón de `DiscardChangesSheet` (ya construido en Ajustes fase 2a sobre
`ActionSheet`) en vez de construir uno nuevo — verifica si ya se extendió a los
formularios de gasto o si sigue pendiente (`CLAUDE.md`, Known Issues: "Expense/Income/
recurring forms don't use it yet").

---

## 7. Integración con el Panel

El Panel abre este formulario con "Editar recurrente…", llevando el id de la definición
y un indicador de origen ("panel"), para regresar al Panel al guardar/cancelar (ver
`05-panel.md` §11/P5 — confirma primero si ya existe un patrón de "origen"/"volver" en
el router antes de construir uno).

---

## 8. Preguntas que debes hacerme **antes** de la fase 1

**P1.** Confirma en tu plan el estado real de `recurring-definition-row-item.tsx`,
`budget-recommendation-badge.tsx` y el flujo de renombrar/eliminar grupo
(`src/app/recurring-groups/index.tsx`) — dime qué de este documento ya está construido.

**P2.** ¿El formulario de gasto/recurrente ya usa `DiscardChangesSheet` o sigue
pendiente? Repórtalo como hallazgo antes de tocar el flujo de salida con cambios.

**P3.** Verifica `applyDefinitionChangeToCurrentInstances` — es una operación nueva de
Etapa A (`04-etapa-a-datos.md` §5); confirma que esa fase ya la implementó antes de
depender de ella aquí.

---

## 9. Plantilla de reporte de cada fase

```
Gastos redesign — fase N: <nombre>
Rama: <rama> · Commit: <hash> · Árbol limpio: sí
Origen: develop @ <hash>
tsc --noEmit: <ok> · npm run lint: <ok> · npm test: <n>/<n>
Archivos tocados: <lista>
Desviaciones del plan aprobado: <lista o "ninguna">
Claves i18n añadidas/cambiadas/retiradas: <lista>
Verificación manual (claro/oscuro, 150 %): <checklist>
Dudas abiertas: <lista o "ninguna">
```

## 10. Accesibilidad y responsivo

Objetivos ≥ 44 px, cada campo con `label` asociado, interruptores con `role="switch"`,
hojas con las mismas reglas de foco que `05-panel.md` §9.3, reflow a 150 % sin truncar.

## 11. Simplificaciones del prototipo (no replicar)

Fechas en rango sep–oct 2026, tasa fija 7.75, el "resto" y el "fin" en memoria con la
forma del prototipo (no la de Etapa A), sin FAB ni barra de pestañas en el HTML.
