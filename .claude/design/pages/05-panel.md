# Panel — instrucciones de implementación

> **Destinatario:** Claude Code, trabajando en el repo `rudypalacios/budget-app`.
> **Ubicación de estos archivos:** `.claude/design/pages/05-panel.md` (este documento).
> **Prototipo de referencia:** `.claude/design/prototypes/panel-v4.html` — ábrelo y
> compáralo contra `src/app/(tabs)/index.tsx` antes de escribir código. Es la referencia
> de anatomía visual y de comportamiento, con el mismo peso que tuvo `presupuesto-v9.html`
> para Presupuesto.
> **Este documento depende de `04-etapa-a-datos.md`.** Panel usa `fixedAmount`,
> `isStatementRemainder` y `recurrenceEnd` — esos campos deben existir en el esquema
> (Etapa A aprobada e implementada) antes de iniciar la fase 1 de este documento.
> **Reglas de negocio compartidas con Gastos e Ingresos** viven en la §5 de este
> documento (son la fuente única — `06-gastos.md`/`07-ingresos.md` la referencian por
> ID, no la repiten completa).
>
> Verificado contra `develop` en el commit `1334d21` (ya incluye Presupuesto y Ajustes
> completos, y el grupo de recurrentes con `recurringGroupId`, `GroupPickerDialog`,
> `GroupHeaderRow`, `PaymentRowItem`, drag-and-drop **ya revertido en su totalidad**).
> Si `develop` avanzó, vuelve a comprobar los datos de la §2 antes de codificar.

---

## 0. Reglas de trabajo (obligatorias — idénticas a Presupuesto/Ajustes)

1. **Lee primero:** este documento completo, `04-etapa-a-datos.md`, y `CLAUDE.md`
   (*Working process*, *Stage Closeout Checklist*, *Code style*, *Git conventions*,
   *Known Issues*).
2. **Una fase a la vez**, cada una en su rama y su PR, creada **desde `develop`
   actualizado**. Si la fase anterior no está fusionada, detente y pregunta.
3. **Plan antes del código:** al iniciar cada fase, escribe un plan corto (archivos,
   pruebas, dudas) y espera aprobación.
4. **No inventes.** Si algo no está aquí ni en el código citado, pregunta. Si un dato de
   la §2 no coincide con lo que ves en el repo, avísalo antes de seguir.
5. **Cambios de esquema van en Etapa A, no aquí.** Si durante esta fase descubres que
   necesitas un campo nuevo no listado en `04-etapa-a-datos.md`, detente y pregunta —
   no lo agregues sobre la marcha.
6. **Sin merge automático.** Reporta rama + hash (plantilla en la §12).
7. Commits: `feat(panel): … (Panel redesign, fase N)`.
8. Estilo del repo: TypeScript estricto sin `any`; lógica en `src/lib` con pruebas
   unitarias junto al archivo; comentar el porqué; tokens de `Colors`/`Spacing`/`useTheme`.
9. Textos: toda cadena visible sale de `es.json`/`en.json`, mismas claves en ambos,
   plurales `_one`/`_other` + `count`.
10. **Pregúntame explícitamente** cualquier cosa marcada como pregunta abierta en la §11
    antes de escribir el código que depende de esa respuesta.

---

## 1. Propósito y alcance

Panel (`src/app/(tabs)/index.tsx`, internamente todavía `payments.*`/"Dashboard" en el
código — ver `CLAUDE.md`, "Payments renamed Dashboard") administra **el mes en curso**:
qué falta pagar o recibir, pagar, omitir, ajustar esta instancia y agrupar rápido. **No**
define cómo se comporta un recurrente de aquí en adelante — eso es Gastos/Ingresos
(RN-PAN-A3). Nombre visible: "Panel" (no "Dashboard"; el prototipo usa "Panel" en el
título — usa esa cadena, aunque el archivo/identificadores internos se queden como están,
igual que ya se decidió con "Payments"→"Dashboard").

**Dentro:** `src/app/(tabs)/index.tsx`, `src/components/payment-row-item.tsx`,
`src/components/group-header-row.tsx`, `src/components/confirm-amount-modal.tsx`
(reemplazo), `src/lib/payments-dashboard.ts`, `src/lib/recurring-groups.ts` (ajustes),
nuevo `src/lib/payment-confirmation.ts`, `src/lib/format-date.ts` (ampliar),
`src/store/expenses.ts`/`incomes.ts` (nuevas operaciones de Etapa A), i18n, un modo
"Agrupar" nuevo en el encabezado.

**Fuera:** `EmojiPicker`, `CurrencyRateField` en su uso de formularios, Presupuesto,
Ajustes, Historial, la navegación de pestañas, `firestore.rules` (salvo lo ya aprobado
en Etapa A).

---

## 2. Estado actual verificado (`1334d21`)

| Archivo | Qué hace hoy |
|---|---|
| `src/app/(tabs)/index.tsx` (294 líneas) | Tres secciones (`overdue`/`upcoming`/`completed`) vía `usePaymentsDashboard()`. Filas sueltas y grupos ya renderizados con `PaymentRowItem`/`GroupHeaderRow` (extraídos del Dashboard, reusados por Gastos). `ConfirmAmountModal` para instancias recurrentes al marcar pagado (un solo monto). `GroupPickerDialog` para "Grupo…". Acordeón de grupo colapsado por defecto. FAB de gasto rápido. Sin modo "Agrupar", sin franja de resumen, sin fecha relativa (usa lo que `PaymentRowItem` ya trae — verifica su formato actual antes de asumir que es "(Vence: dd-Mon-aa)"). |
| `src/components/payment-row-item.tsx` | Fila compartida entre Panel y Gastos ("Una vez"). **Verifica su anatomía actual antes de rehacerla** — puede que ya tenga parte de lo que este documento pide (fue tocado en la extensión de agrupación de Gastos); no asumas que sigue igual que en el prototipo original de este documento. |
| `src/components/group-header-row.tsx` | Ya calcula/muestra un subtotal de grupo; **verifica** si ya excluye omitidos (RN-PAN-C2/D3) o si eso sigue pendiente. |
| `src/components/confirm-amount-modal.tsx` | Un solo campo de monto, modal centrado, se abre para **todo** recurrente sin condición. Este documento lo reemplaza por `ConfirmPaymentSheet` sobre `ActionSheet` (§9). |
| `src/lib/payments-dashboard.ts` | `usePaymentsDashboard`, `buildPaymentRows`, `groupPaymentRows` — ya filtra por `lifecycleState==='active'`, ya agrupa en `overdue/upcoming/completed`. Ajustar para RN-PAN-C2 (omitidos no cuentan en totales) y RN-PAN-F6/F7. |
| `src/lib/recurring-groups.ts` | `computeGroupSubtotal`, `groupBucket`, `buildDashboardSections`, `groupRowsIntoSections`, `GroupableItem`, `GroupSection<T>` — ya existen y ya se comparten con Gastos. Ajustar `computeGroupSubtotal` para excluir omitidos si aún no lo hace. |
| `src/components/ui/action-sheet.tsx` | Real, del rediseño de Presupuesto. Úsalo para todas las hojas de este documento (menús ⋮, confirmar pago, mover a grupo, renombrar) — **no** construyas un modal nuevo. |
| `src/store/toast.ts` | `showToast(message, { actions? })` ya soporta 0–2 acciones y no se autocierra con acciones. Úsalo para los avisos con **[Deshacer]**/**[Mantener en los próximos]** (§10). |
| `src/components/ui/section-header.tsx` | `trailingText` ya disponible — úsalo para los encabezados de sección (§8) en vez de un texto suelto. |
| Drag-and-drop-to-group | **Confirmado eliminado por completo** (`CLAUDE.md`, "Drag-and-drop-to-group rolled back in full"). No hay nada que quitar; el modo Agrupar de este documento es la única forma de agrupar varias filas a la vez. |
| `@tabler/icons-react-native` | Ya es el sistema de íconos de la app (adoptado en Ajustes fase 2b). Usa íconos Tabler reales para todo lo que este documento describe como ícono de trazo (ver §30 del prototipo/mapeo de íconos abajo), importados uno por uno (`@tabler/icons-react-native/IconX`), nunca desde la raíz. |

---

## 3. Delta frente a la pantalla actual

| Tema | Hoy (verifica antes de asumir que sigue igual) | Rediseño |
|---|---|---|
| Estado de pago | Revisa si sigue siendo switch+chip o si ya cambió | Un solo control: **botón de ancho completo** ("Marcar como pagado/recibido") |
| Fila completada | Revisa si sigue tachada | **Atenuada** con check; **sin tachado**; el check deshace |
| Fecha | Revisa el formato actual | Línea propia, **relativa** ("Venció hace 15 días") — RN-PAN-F4 |
| Recurrente | Revisa si ya usa el ícono ↻ Tabler | Ícono ↻ (Tabler) junto al nombre |
| Moneda extranjera | Revisa el formato actual (`formatCurrencyWithConversion`) | Nativo arriba, `≈ Q` debajo — RN-PAN-F1 |
| Confirmar monto | Hoy: `ConfirmAmountModal`, para **todo** recurrente, modal centrado | Solo cuando aporta (RN-PAN-B1), en **`ActionSheet`**, con dos monedas |
| Menú ⋮ | Ya usa `OverflowMenu`/`ActionSheet` con Editar/Omitir/Grupo…/Archivar/Eliminar (verifica cuál de los dos) | Depende del tipo y estado (§9); "Editar recurrente…" navega y regresa |
| Grupo | Ya tiene subtotal y acordeón | Total primero, faltante, resumen de estados, modo **Agrupar**, "Mover a grupo…", "Desarmar este mes" |
| Resumen | No existe en Panel hoy | Franja compacta de 1 línea: Por pagar / Ingreso (§8) |
| Navegación / FAB | Sin cambios | Sin cambios — conserva el FAB existente |

---

## 4. Definiciones para derivar la pantalla

- **Entrada (`entry`):** una fila suelta (gasto o ingreso, único o instancia) **o** un
  grupo (siempre de gastos, RN-PAN-D2).
- **Miembro pendiente:** no pagado y no omitido. **Resuelto:** pagado u omitido.
- **Entrada resuelta:** todos sus miembros resueltos (una fila suelta = un miembro).
- **Fecha efectiva de una entrada:** la menor fecha de sus miembros **pendientes**.
- **Sección:** Completados si está resuelta; Vencidos si su fecha efectiva `< hoy`;
  si no, Próximos. Orden: fecha efectiva ascendente.
- **Monto Q de un miembro:** `amountInDefaultCurrency` si está pagado; si no,
  `monto nativo × tasa estimada`.
- Reutiliza `src/lib/payments-dashboard.ts` y `src/lib/recurring-groups.ts`; ajusta
  `computeGroupSubtotal` a RN-PAN-D3/C2 si aún no excluye omitidos.

---

## 5. Reglas de negocio (fuente única — Gastos e Ingresos la referencian por ID)

Convenciones: **Estado** `EXISTENTE` = ya vigente en el código citado; `AJUSTE` = cambia
una regla existente; `NUEVA` = no existe hoy. Moneda por defecto = la configurada en
Ajustes (ejemplos usan Q/GTQ).

### A. Alcance de los cambios (definición vs. instancia)

| ID | Regla | Estado |
|---|---|---|
| RN-PAN-A1 | Un recurrente son dos cosas: la **definición** y sus **instancias** mensuales. Registros distintos, se editan por separado | EXISTENTE |
| RN-PAN-A2 | Editar una **definición** solo afecta instancias generadas **después**; nunca relinka ni reescribe las ya generadas | EXISTENTE |
| RN-PAN-A3 | En el **Panel**, todo cambio a una instancia recurrente es **solo de este mes** | NUEVA |
| RN-PAN-A4 | En **Gastos/Ingresos**, editar una definición ofrece **"Aplicar también al mes actual"** (desmarcada por defecto). Aplica a monto, día/fecha, grupo (y frecuencia en ingresos). Fijo/variable rige de inmediato al leerse de la definición; nombre/categoría se copian solo hacia adelante; fin y recordatorios son de la definición | NUEVA |
| RN-PAN-A5 | Si la instancia de este mes está **pagada/recibida**, la casilla no aparece ("no cambia"). Si está **omitida**, se avisa que el cambio empieza el próximo mes | NUEVA |
| RN-PAN-A6 | **Una instancia pagada nunca se reescribe** por un cambio de definición | EXISTENTE (FR-4d) |
| RN-PAN-A7 | Ingresos semanales/quincenales: "este mes" abarca todas las instancias del mes aún no recibidas; la casilla las afecta a todas | NUEVA |
| RN-PAN-A8 | Un cambio que no toca monto/día/grupo/frecuencia (p. ej. solo el nombre) no menciona meses en el aviso | NUEVA |

### B. Pago y recepción

| ID | Regla | Estado |
|---|---|---|
| RN-PAN-B1 | Marcar pagado/recibido **abre confirmación** si se cumple cualquiera: (a) moneda ≠ por defecto, (b) instancia recurrente **no fija**, (c) es el **rubro resto** de un grupo. Si no, se paga directo | AJUSTE (hoy: todo recurrente confirma) |
| RN-PAN-B2 | **Monto fijo** (`fixedAmount` en la definición, Etapa A): salta la confirmación de monto. Ausente = no fijo | NUEVA |
| RN-PAN-B3 | En moneda extranjera, el **monto nativo** y el **cobrado/recibido en Q** son **ambos editables** al confirmar, incluso si es fijo o único | NUEVA |
| RN-PAN-B4 | El **tipo de cambio de la instancia** se deriva al confirmar: `tasa = Q / monto nativo`; queda fijado en ese registro, no se recalcula después | AJUSTE (FR-16) |
| RN-PAN-B5 | Mientras la instancia está sin pagar, su equivalente en Q es **estimado** (≈) | NUEVA |
| RN-PAN-B6 | Al editar el monto nativo en la hoja de pago, el campo Q se **recalcula** con la tasa estimada, salvo que el usuario ya haya editado Q manualmente en esa hoja | NUEVA |
| RN-PAN-B7 | Si la tasa derivada difiere **> 15 %** de la estimada: aviso + botón pasa a "Guardar de todos modos" (segundo toque). Cualquier edición posterior oculta el aviso y reinicia | NUEVA |
| RN-PAN-B8 | En la hoja de un recurrente **variable**, mostrar el promedio de 6 meses **si existe** (`budgetRecommendation`) | EXISTENTE (datos) |
| RN-PAN-B9 | **Sugerencia "Es fijo":** si un recurrente variable acumula **3 pagos consecutivos** con monto confirmado = presupuestado, la hoja ofrece "Es fijo, no volver a preguntar"; al confirmar marcada, la definición pasa a `fixedAmount = true` | NUEVA |
| RN-PAN-B10 | **"Pagar otro monto…"** (menú) abre la hoja con el monto editable, para recurrentes fijos en moneda por defecto | NUEVA |
| RN-PAN-B11 | **Pagar un grupo** ("Marcar todo/restantes") paga todos los miembros pendientes **no omitidos**. Si ninguno requiere confirmación y no hay resto, se paga directo. Si alguno la requiere, **una sola hoja** con todos | NUEVA |
| RN-PAN-B12 | **Resto del estado de cuenta:** hoja de un grupo con un miembro resto pendiente muestra **"Total del estado de cuenta"** (editable, inicial = Σ estimados de pendientes); `resto = total − Σ(Q de los demás miembros)`, en vivo, debe ser `> 0`. Se guarda en moneda por defecto | NUEVA |
| RN-PAN-B13 | Si ya hay miembros pagados en el grupo, la etiqueta pasa a **"Total que falta pagar"** | NUEVA |
| RN-PAN-B14 | Pagar una instancia **omitida** la reactiva (limpia `skipped`) | EXISTENTE |
| RN-PAN-B15 | Deshacer un pago/recepción devuelve la instancia a pendiente, limpia `paidDate`, conserva el último `amount` | EXISTENTE |

### C. Omitir

| ID | Regla | Estado |
|---|---|---|
| RN-PAN-C1 | **Omitir este mes** solo para instancias **recurrentes sin pagar** | EXISTENTE |
| RN-PAN-C2 | Omitida cuenta como **resuelta**: sale de Vencidos/Próximos, no suma a "Por pagar", no suma al total pagado de Completados, **no suma al total del grupo** | AJUSTE — **verifica si `computeGroupSubtotal` ya excluye omitidos; si no, este es el cambio principal a hacer ahí** |
| RN-PAN-C3 | Un grupo pasa a **Completados** cuando todos sus miembros están pagados **u omitidos** | EXISTENTE |
| RN-PAN-C4 | Reactivar devuelve la instancia a su sección según su fecha | EXISTENTE |
| RN-PAN-C5 | Omitir es **solo de este mes**; no existe "omitir de aquí en adelante" (eso es archivar la definición) | NUEVA |

### D. Grupos

| ID | Regla | Estado |
|---|---|---|
| RN-PAN-D1 | Un grupo **no tiene monto, fecha ni estado propios**: todo se deriva de sus miembros | EXISTENTE |
| RN-PAN-D2 | Los grupos son **solo de gastos**; los ingresos nunca se agrupan | EXISTENTE |
| RN-PAN-D3 | **Total del grupo** = Σ del equivalente en Q de sus miembros pagados y pendientes, **excluyendo omitidos**. Cabecera: total primero; "Faltan Q x" solo si hay pago parcial | AJUSTE |
| RN-PAN-D4 | Ubicación: **Vencidos** si algún miembro pendiente venció; si no, **Próximos**; **Completados** cuando todos resueltos. Orden dentro de sección: fecha pendiente más cercana | EXISTENTE |
| RN-PAN-D5 | Cada miembro conserva su fecha, monto, moneda y estado independientes | EXISTENTE |
| RN-PAN-D6 | **Asignar grupo desde el Panel = solo este mes** (`setExpenseGroupId` en la instancia). No cambia la definición | AJUSTE |
| RN-PAN-D7 | **"Mantener en los próximos"** (aviso tras agrupar): fija el grupo como grupo por defecto de la definición (`recurringGroupId`), solo recurrentes | NUEVA |
| RN-PAN-D8 | **Desarmar este mes:** quita el grupo de todas las instancias de este mes; grupo y definiciones no cambian (se regeneran agrupadas el próximo mes si mantienen su grupo por defecto) | NUEVA |
| RN-PAN-D9 | **Sacar del grupo** desde el Panel = solo este mes; si el rubro tiene grupo por defecto, el mes siguiente vuelve | NUEVA |
| RN-PAN-D10 | **Eliminar/restaurar** grupos vive en Gastos; **renombrar** en ambos (nombre global). Eliminar = papelera: miembros quedan sin grupo, no se borran, vuelven si se restaura | EXISTENTE |
| RN-PAN-D11 | **Sin cascada**: ninguna operación de grupo archiva/elimina/modifica miembros más allá de su membresía | EXISTENTE |
| RN-PAN-D12 | Solo **un** miembro activo por grupo puede ser "resto del estado de cuenta" (`isStatementRemainder`, Etapa A). Moverlo a un grupo que ya tiene uno, o sacarlo de grupo, lo desmarca y avisa | NUEVA |
| RN-PAN-D13 | Un grupo sin miembros en el mes actual no se muestra en el Panel | EXISTENTE |
| RN-PAN-D14 | El modo **Agrupar** crea el contenedor (global) y asigna las filas seleccionadas **solo este mes**; ofrece "Mantener en los próximos" para las recurrentes | NUEVA |

### E. Edición, archivo y eliminación

| ID | Regla | Estado |
|---|---|---|
| RN-PAN-E1 | **Editar en el Panel:** instancia recurrente → solo monto (y Q si extranjera) y fecha. Único → todos sus campos | NUEVA |
| RN-PAN-E2 | **Archivar/eliminar en el Panel:** solo **únicos**. Un recurrente se **omite**; detenerlo es decisión de la definición | AJUSTE |
| RN-PAN-E3 | **Archivar/eliminar una definición:** detiene la generación futura, conserva el historial | EXISTENTE |
| RN-PAN-E4 | Instancia de este mes **sin pagar/recibir** al archivar/eliminar la definición: pregunta "Mantener el de este mes" (por defecto) o "Quitar también el de este mes". Si está pagada/omitida, se ejecuta directo | NUEVA |
| RN-PAN-E5 | **Eliminar** = papelera con retención configurable; **Archivar** = oculta sin plazo. Ambos con **Deshacer** temporal | EXISTENTE + AJUSTE |
| RN-PAN-E6 | **Deshacer** dura **8 s**, un solo nivel, se **cancela** ante cualquier otra mutación | NUEVA |
| RN-PAN-E7 | **Termina** (`recurrenceEnd`, Etapa A): nunca / después de N pagos / en un mes. Al pasar ese mes, la definición se **archiva sola** y conserva el historial | NUEVA |
| RN-PAN-E8 | Edición con cambios sin guardar → al volver se pide confirmar el descarte (reusa `DiscardChangesSheet` de Ajustes si aplica al formulario en cuestión) | NUEVA |
| RN-PAN-E9 | La recomendación de presupuesto vive en **Gastos**; "Actualizar presupuesto" cambia el monto de la definición desde el próximo mes | EXISTENTE (motor) |

### F. Presentación de montos, fechas y totales

| ID | Regla | Estado |
|---|---|---|
| RN-PAN-F1 | Moneda extranjera: línea 1 = monto nativo, línea 2 = equivalente en Q (`≈` si pendiente, exacto si pagado) | AJUSTE |
| RN-PAN-F2 | **"≈" en la línea 1** cuando la instancia está pendiente y es recurrente **no fija**, o es resto del estado de cuenta | NUEVA |
| RN-PAN-F3 | Signo: gasto `−`, ingreso `+` (verde). 2 decimales, separador de miles | EXISTENTE |
| RN-PAN-F4 | **Fecha relativa:** `k = fecha − hoy`. `k<0` → "Venció hace N día(s)" (peligro + ícono); `k=0` → "Vence hoy" (advertencia + reloj); `k>0` → "En N día(s) · 25 sep". El color **nunca** es la única señal | AJUSTE |
| RN-PAN-F5 | **Resumen de estados de grupo:** si las fechas pendientes son una sola, o ninguna venció ni es hoy → texto relativo de la más cercana. Si no → "N vencido(s) · N hoy · N próximo(s)" (solo los no cero) | NUEVA |
| RN-PAN-F6 | **Etiquetas de sección** (usa `SectionHeader trailingText`): Vencidos `N · Q x vencido`; Próximos `N · Q x por pagar`; Completados `N · Q x pagado`. `N` cuenta filas/grupos, no miembros | NUEVA |
| RN-PAN-F7 | **Franja de resumen:** "Por pagar Q X" = gastos pendientes no omitidos (incluye miembros futuros de grupos en Vencidos); "Ingreso +Q Y en N d" = ingresos pendientes y días al más cercano | NUEVA |
| RN-PAN-F8 | **Compromiso mensual (Gastos):** Σ del Q de definiciones activas. **Ingreso mensual estimado (Ingresos):** mensual ×1, quincenal ×26/12, semanal ×52/12; con "≈" si hay algo variable o no mensual | NUEVA |
| RN-PAN-F9 | Nombres largos **pasan a varias líneas**, nunca se truncan | NUEVA |

### G. Reglas heredadas que **no cambian**

FR-4a/4b/4c (archivo→papelera→purga), FR-4d/4e (definiciones no borran historial y
detienen la regeneración), FR-6a (ventana de 6 meses fija), FR-14–18 (tasas por
registro), FR-5c (ingresos pagado/no pagado), el ciclo de vida `active/archived/trashed`
y la retención de papelera.

---

## 6. Estructura, de arriba a abajo

1. **Encabezado:** título "Panel" + indicador de sincronización + botón **Agrupar**
   (alterna a "Cancelar").
2. **Barra de agrupar** (solo en modo Agrupar): §7.
3. **Franja de resumen** (§8, RN-PAN-F7).
4. **Línea de mensajes** (`aria-live="polite"`).
5. **Vencidos** (solo si hay).
6. **Próximos.**
7. **Completados** (colapsable, expandido por defecto).
8. FAB existente (sin cambios) + **aviso con acciones** (§10) anclado abajo.

Contenido máximo ~480 px de ancho, centrado en pantallas anchas.

## 7. Modo Agrupar

- Botón **Agrupar** (`aria-pressed`, alterna a "Cancelar"). Al activarlo: casillas en
  filas **de gasto pendientes** (nunca en ingresos, RN-PAN-D2) y una barra bajo el
  encabezado.
- **Barra:** campo "Nombre del grupo", contador ("0/1/N seleccionada(s)"), botón
  **"Crear grupo"**.
- Errores (sin cerrar el modo): "Selecciona al menos 2 filas para agrupar." / "Escribe
  un nombre para el grupo."
- **Crear:** nuevo `RecurringGroup`; filas seleccionadas pasan a miembros **solo este
  mes** (RN-PAN-D14). Sale del modo. Aviso: `Grupo «X» creado con N filas este mes.` con
  **[Mantener en los próximos]** (solo si alguna es recurrente) y **[Deshacer]**.
- Cancelar limpia selección y nombre.

## 8. Franja de resumen y mensajes

- **Franja** (tarjeta de una línea, texto pequeño): izquierda **"Por pagar Q 1,103.84"**;
  derecha **"Ingreso +Q 6,755.48 en 11 d"** (verde). Si no hay ingresos pendientes, se
  omite "en N d". RN-PAN-F7.
- **Línea de mensajes:** confirmaciones simples (pagos, ediciones, reactivar) —
  **reemplazada** con cada acción, se limpia al abrir un menú.

## 9. Fila pendiente (suelta) y fila resuelta

**Pendiente:**

```
[☐*] (●icono)  Nombre ↻                      ≈ −$ 13.88     [⋮]
               Venció hace 15 días            ≈ Q 107.85
               Categoría · nota
[        Marcar como pagado / recibido        ]
```

`*` casilla solo en modo Agrupar, solo gastos pendientes.

| Elemento | Regla |
|---|---|
| Icono (círculo 36 px) | Ícono Tabler de la categoría. Fondo: peligro si vencida; éxito si ingreso; neutro si no |
| Nombre | Varias líneas si hace falta (RN-PAN-F9). `↻` (Tabler `repeat`) si recurrente, etiqueta accesible "Recurrente" |
| Línea de fecha | RN-PAN-F4 |
| Línea categoría | `Categoría` + ` · nota` si existe |
| Monto | Signo + monto nativo, negrita; `≈` si RN-PAN-F2; ingreso verde; línea 2 solo si extranjera |
| Kebab | 44 px, "Más opciones: {nombre}" |
| Botón inferior | 44 px mínimo, ancho completo, ícono ✓ |

**Resuelta** (en Completados), tarjeta transparente con borde fino:

```
(✓)  Nombre ↻                        −Q 295.00   [⋮]
     Pagado 19 sep · Categoría
```

- Check (44 px, sin fondo): "Deshacer: {nombre}" → vuelve a pendiente (RN-PAN-B15).
- Omitida: ícono "saltar" con "Reactivar: {nombre}"; texto "Omitido · Categoría"; monto
  atenuado.
- Texto: `Pagado|Recibido {día mes} · Categoría` (día omitido si no hay `paidDate`).

## 9.1 Grupo

**Cabecera** (botón que expande/colapsa + kebab hermano):

```
(●icono)  Nombre del grupo                −Q 249.99    ⌄ [⋮]
          {resumen de estados}             Faltan Q 100.00
          1 de 3 pagados · 1 omitido
[▬▬▬▬▬▬▬░░░░░]  barra de avance (solo si hay pago parcial)
```

- Botón de cabecera y ⋮ son **hermanos** (tocar ⋮ no expande). `aria-expanded`, chevron
  rota 180°.
- Línea de estados: RN-PAN-F5, oculta en Completados.
- "N de M pagados" (`M` = no omitidos) + ` · K omitido(s)`.
- Total (RN-PAN-D3, negrita; atenuado en Completados). "Faltan Q x" solo si
  `pagados > 0` y `pendientes > 0`.
- Barra de avance: `(total − pendiente)/total`, `role="progressbar"`, solo con pago
  parcial y pendientes.
- Borde/ícono de peligro si el grupo está en Vencidos.

**Miembros** (expandido, orden por fecha ascendente, vencidos primero):

```
(◯|✓|▶|)  Nombre ↻                 −Q 150.00   [⋮]
          Venció hace 1 día         ≈ $ 6.45 …
          Categoría · nota
```

- Control izquierdo (44 px, círculo 26 px): vacío = pendiente (tocar → pagar, abre hoja
  si RN-PAN-B1); ✓ verde = pagado (tocar → deshacer); borde punteado ▶ = omitido (tocar
  → reactivar). `aria-pressed` refleja pagado.
- Cada miembro tiene su propio ⋮ (mismas acciones que una fila suelta, §9.2).

**Botón de pago del grupo** (si hay pendientes no omitidos):

| Situación | Texto |
|---|---|
| Todos pendientes | "Marcar todo como pagado" |
| Queda 1 pendiente | "Marcar el restante como pagado" |
| Otro caso | "Marcar los N restantes" |

## 9.2 Menús ⋮ (en `ActionSheet`)

Encabezado = nombre. Cada opción: ícono Tabler 22 px + etiqueta + descripción (color
secundario); áreas 56 px; separador entre grupos de acciones; destructivas en color de
peligro.

**Fila suelta o miembro, por tipo y estado:**

| Opción | Único pendiente | Recurrente pendiente | Recurrente fijo, moneda por defecto, pendiente | Omitida | Pagada |
|---|:-:|:-:|:-:|:-:|:-:|
| Editar / Editar este mes (rec.) | ✓ | ✓ | ✓ | ✓ | ✓ |
| Pagar otro monto… | – | – | ✓ | – | – |
| Omitir este mes | – | ✓ | ✓ | – | – |
| Reactivar este mes | – | – | – | ✓ | – |
| Mover a grupo… / Sacar del grupo | ✓ (gasto) | ✓ (gasto) | ✓ (gasto) | ✓ (gasto) | ✓ (gasto) |
| Editar recurrente… | – | ✓ | ✓ | ✓ | ✓ |
| Archivar | ✓ | – | – | – | ✓ (único) |
| Eliminar | ✓ | – | – | – | ✓ (único) |

- "Mover a grupo…/Sacar del grupo" no se ofrece a ingresos (RN-PAN-D2).
- "Editar recurrente…" para ingresos → Ingresos; para gastos → Gastos.
- Archivar/Eliminar solo si no es recurrente (RN-PAN-E2).

**Cabecera de grupo:** Renombrar · (separador) · Desarmar este mes (RN-PAN-D8). No hay
"Archivar/Eliminar grupo" aquí (vive en Gastos, RN-PAN-D10).

## 9.3 Hojas (`ActionSheet`)

Todas: `role="dialog"`, `aria-modal`, `aria-labelledby`, foco inicial en el primer campo
u opción, foco atrapado, foco devuelto al disparador al cerrar, scroll de fondo
bloqueado. Cierre con ✕, scrim, Escape (web), atrás de hardware (Android).

**Editar (fila):** título "Editar este mes" (instancia recurrente) o "Editar" (único).

| Campo | Recurrente | Único |
|---|:-:|:-:|
| Nombre | – | ✓ |
| Monto (nativo) | ✓ | ✓ |
| Cobrado/Equivalente estimado en Q | ✓ si extranjera | ✓ si extranjera, editable (RN-PAN-B3) |
| Vence (fecha) | ✓ | ✓ |
| Categoría | – | ✓ |

Recurrente: nota "Este cambio aplica solo a este mes..." + botón "Editar recurrente…".
Guardar valida monto > 0, equivalente > 0 si extranjera, fecha válida.

**Mover a grupo…:** lista de grupos activos (nombre + "N rubro(s)") + campo "Nuevo
grupo" + "Crear y mover". Efecto: instancia pasa a miembro **solo este mes**
(RN-PAN-D6). Aviso `«X» agrupado este mes.` con [Mantener en los próximos] (solo
recurrentes) y [Deshacer].

**Renombrar grupo:** campo "Nombre del grupo" (valor actual). Vacío → error.

**Confirmar pago (`ConfirmPaymentSheet`, reemplaza `ConfirmAmountModal`):** ver §10.

## 10. Hoja de confirmar pago (`ConfirmPaymentSheet`)

Se abre cuando RN-PAN-B1 lo exige. Reemplaza `confirm-amount-modal.tsx`. Dos modos:

**Modo simple** (una instancia, o grupo con un solo objetivo sin resto):

| Campo | Cuándo |
|---|---|
| Monto (nativo) editable | moneda extranjera, o recurrente variable, o "Pagar otro monto…" |
| Cobrado en Q editable | moneda extranjera; recalcula al editar el nativo (RN-PAN-B6) |
| Tipo de cambio (lectura) | moneda extranjera; `Q / monto`, 4 decimales, en vivo |
| Promedio 6 meses | recurrente variable con promedio (RN-PAN-B8) |
| Casilla "Es fijo, no volver a preguntar" | recurrente variable con racha ≥ 3 (RN-PAN-B9) |
| Aviso de tasa | RN-PAN-B7 |

Botón principal (etiqueta viva): moneda por defecto → `Pagar Q 312.50`; extranjera →
`Pagar $ 13.88 · Q 108.50`; con aviso de tasa activo → `Guardar de todos modos` (segundo
toque). Error: "Revisa los montos: deben ser mayores que 0."

**Modo grupo** (más de un objetivo, o con resto):

1. Título "Pagar «Grupo»".
2. Si hay resto: "Total del estado de cuenta (Q)" o "Total que falta pagar (Q)"
   (RN-PAN-B13), inicial = Σ estimados de los objetivos.
3. Un bloque por objetivo no-resto (fijo+default → texto directo; con campos → como
   modo simple).
4. Si hay resto: bloque con "Calculado: Q x · total menos los demás rubros" (en vivo).
5. Botón "Confirmar y pagar"; error si resto ≤ 0.

**Al confirmar (ambos modos):** por objetivo → `amount`, tasa derivada,
`amountInDefaultCurrency`, `paid=true`, `paidDate=ahora`, `skipped=false`; resto guarda
en moneda por defecto; casillas "Es fijo" marcadas → `fixedAmount=true`. Mensaje: `«X»
pagado.` o `«Grupo»: N pagos registrados.`; si queda resuelto: `X pasó a Completados.`

Toda la aritmética vive en `src/lib/payment-confirmation.ts` (nuevo, con pruebas
unitarias): `needsConfirmation(...)`, `deriveRate(...)`, `fxDeviation(...)`,
`sameAmountStreak(...)`, `residualAmount(...)`, `paymentButtonLabel(...)`.

## 11. Preguntas que debes hacerme **antes** de la fase 1

**P1.** Verifica el estado real de `payment-row-item.tsx`, `group-header-row.tsx` y
`payments-dashboard.ts` contra §2/§3 de este documento — dime en tu plan **qué de este
documento ya está construido** (aunque sea parcialmente) y qué falta, en vez de asumir
que partes de cero.

**P2.** ¿`computeGroupSubtotal` ya excluye instancias omitidas del total del grupo
(RN-PAN-C2/D3)? Repórtalo como hallazgo de código.

**P3.** El modo Agrupar (§7) es una funcionalidad nueva, no solo un reskin — confírmame
que la entiendes como tal antes de estimar la fase que la incluya (probablemente
merece su propia fase, separada del resto del reskin de filas/hojas).

**P4.** ¿Construimos `ConfirmPaymentSheet` como reemplazo total de
`confirm-amount-modal.tsx` en esta misma fase, o prefieres una fase separada dado que
toca la lógica de pago (`setExpensePaid`/`setIncomeReceived`) además de la UI? Es tu
decisión de secuencia, pero dímela en el plan antes de empezar.

**P5.** El botón "Editar recurrente…" (§9.2) debe navegar a Gastos/Ingresos y volver al
Panel al guardar/cancelar — ¿existe ya algún patrón de "origen"/"volver a" en el router
de la app (`expo-router`) que debamos reutilizar, o hace falta uno nuevo? Repórtalo como
hallazgo antes de construirlo.

## 12. Plantilla de reporte de cada fase

```
Panel redesign — fase N: <nombre>
Rama: <rama> · Commit: <hash> · Árbol limpio: sí
Origen: develop @ <hash>
tsc --noEmit: <ok> · npm run lint: <ok> · npm test: <n>/<n>
Archivos tocados: <lista>
Desviaciones del plan aprobado: <lista o "ninguna">
Claves i18n añadidas/cambiadas/retiradas: <lista>
Verificación manual (claro/oscuro, 150 %, dataset §13): <checklist>
Dudas abiertas: <lista o "ninguna">
```

## 13. Accesibilidad (checklist)

- Objetivos táctiles ≥ 44 px (kebab, checks, botones, radios/casillas en filas de 44 px).
- El estado nunca depende solo del color (peligro=ícono+texto, advertencia=ícono+texto,
  omitido=ícono+texto, pagado=✓+texto).
- `aria-pressed` en checks de miembro; `aria-expanded` en cabeceras y "Completados";
  `role="progressbar"` con valores; `aria-label` en todo botón de ícono.
- `aria-live="polite"` en mensajes y avisos.
- Foco: al abrir/cerrar hojas, y tras acciones que re-renderizan, devolver el foco al
  elemento lógico (kebab de la fila afectada o el siguiente).
- Escala de fuente 150 %: reflow completo, nada truncado.
- Contraste ≥ 4,5:1 en claro y oscuro.

## 14. Dataset de verificación (valores esperados con datos del prototipo)

| Dato | Valor |
|---|---|
| Por pagar | Q 1,103.84 |
| Ingreso | +Q 6,755.48 en 11 d |
| Vencidos | `2 · Q 157.85 vencido` |
| Grupo Tarjeta (total) | −Q 249.99 (150 + 49.99 + 50) |
| Pedro (total) | −Q 411.00; resumen "1 vencido · 1 hoy · 1 próximo" |
| Orange Host | `−$ 13.88` / `≈ Q 107.85` / "Venció hace 15 días" |
| Pagar Orange Host con Q 108.50 | Botón `Pagar $ 13.88 · Q 108.50`; tipo de cambio 7.8170 |
| Pagar Orange Host con Q 200 | Aviso de tasa (14.41 vs 7.77) → "Guardar de todos modos" |
| Omitir Internet | Por pagar baja a Q 853.84 |

## 15. Estados vacíos y casos borde

| Caso | Comportamiento |
|---|---|
| Sin Vencidos | La sección no se muestra |
| Sin pendientes | Próximos: "No tienes nada pendiente este ciclo." |
| Grupo con todos omitidos | Va a Completados: "0 de 0 pagados · 3 omitidos", total Q 0.00 |
| Grupo con un vencido y un futuro | Vive en Vencidos con todos sus miembros; sección solo suma lo vencido |
| Último miembro sale del grupo | El grupo deja de mostrarse (RN-PAN-D13) |
| Fecha "hoy" | Estilo advertencia; no cuenta como vencido |

## 16. Simplificaciones del prototipo (no replicar)

`hoy` fijo, fechas acotadas a sep–oct 2026, tipo de cambio fijo, "Editar recurrente…"
solo muestra un mensaje (en la app navega de verdad), deshacer por instantánea completa
en memoria (en la app: revertir la escritura por lote si es transaccional; si no,
ofrecerlo solo donde sea seguro), sin FAB/barra de pestañas/sincronización real en el
HTML.

---

## 17. Decisiones del dueño (2026-10-03) — mandan sobre el resto del documento

**Criterio general**
1. Los valores quemados del prototipo (moneda GTQ, `hoy`, tasas, íconos de grupo, categorías
   como texto) **ceden ante los datos reales**: moneda por defecto del usuario, `roundMoney`,
   `categoryId`, fecha y `paidDate` reales.
2. **La UI y los comportamientos visibles los manda el prototipo** (es un reskin).
3. Si el prototipo traía un error que la app ya corrigió, **manda la app** (p. ej. Completados
   sigue acotado al ciclo actual por `paidDate`; los avisos con acciones duran lo que fija
   `src/store/toast.ts`, no los 8 s del prototipo).

**Decisiones concretas**

| # | Tema | Decisión |
|---|---|---|
| 1 | Tasa al pagar | El prototipo manda: la tasa de la instancia se deriva al confirmar el pago (`Q / monto`). `firestore.rules` pasa a permitir cambiar `currency`/`exchangeRateToDefault` solo mientras `paid == false`; una vez pagado vuelven a ser inmutables (FR-16). El cambio de rules va en la fase 3 y se despliega con `.github/workflows/deploy-firestore.yml` |
| 2 | Editar una instancia pagada | Solo la fecha. Para corregir el monto: Deshacer → editar → pagar de nuevo |
| 3 | "Pagar otro monto…" | También para ingresos fijos en moneda por defecto |
| 4 | Resto pagado desde el check de un solo miembro | Abre la hoja de grupo con el resto y todos los demás pendientes no omitidos; `resto = total − Σ(esos otros)` |
| 5 | Ingreso vencido en la franja | Muestra "N días vencido" en lugar de "en N d" |
| 6 | "Es fijo, no volver a preguntar" | Racha = 3 pagos consecutivos con monto confirmado = presupuestado, calculada del historial; al marcarla se escribe `fixedAmount=true` en la **definición**. Aplica también a ingresos |
| 7 | Mensajes | Se limpian al abrir un menú |
| 8 | Fases | 1 filas sueltas + franja + secciones + menú · 2 grupos · 3 `ConfirmPaymentSheet` + rules + `fixedAmount`/resto/"Es fijo" · 4 modo Agrupar |

**Pendiente de asignar a una fase:** la **hoja de edición** (§9.3: "Editar este mes" con
solo monto y fecha para instancias recurrentes) y **"Editar recurrente…"** (navegar a la
definición y volver al Panel — P5). La fase 1 deja "Editar" abriendo la pantalla de edición
actual y no ofrece "Editar recurrente…".

### Ajustes a las fases tras la fase 2 (2026-10-04)

- **"Marcar todo / los N restantes" pasa a la fase 3** (necesita `ConfirmPaymentSheet` en modo
  grupo, RN-PAN-B11). En la fase 2 cada miembro se paga con su propio control.
- **La hoja de edición (§9.3) pasa a la fase 3**: edita montos y tasas, que dependen del cambio de
  rules. En la fase 2 "Editar" sigue abriendo la pantalla de edición actual; "Editar recurrente…"
  ya navega a la definición (y vuelve al Panel con `goBack`).
- **"Mover a grupo…" reutiliza `GroupPickerDialog`** (no la hoja del prototipo): mismo efecto
  (solo este mes), cero código nuevo. El aviso ofrece [Mantener en los próximos] y [Deshacer].
- **El resto del estado de cuenta no se mueve desde el Panel**: "Sacar del grupo" y "Mover a
  grupo…" aparecen deshabilitados con el motivo.
- **Pendiente heredado:** mover una instancia a un grupo que tiene un resto no recalcula el resto
  de este mes (ya pasaba con el "Grupo…" anterior).

### Fase 3a — decisiones adicionales (2026-10-04)

- **El total del estado de cuenta que se escribe al pagar el resto no se guarda en la definición**
  (`statementTotal`): el historial real vive en las instancias pagadas (el resto guarda su monto,
  tasa y `paidDate` como cualquier pago; la suma del grupo de un mes es el total real de la
  tarjeta). Cambiar `statementTotal` solo ocurre cuando el usuario acepta una **sugerencia**.
- **Seguimiento: recomendación de presupuesto para el resto.** `recomputeBudgetRecommendation`
  hoy lo excluye. Debe comparar `statementTotal` con el promedio robusto (6 meses) de los totales
  reales mensuales del grupo, con el mismo umbral que los recurrentes (10 % **y** más de Q20),
  y al aceptar escribir `statementTotal`. Rama aparte, sin cambios de esquema ni de rules.
- **Una fila única en moneda extranjera ahora también pide confirmación en el Panel** (la tasa
  se deriva al pagar). Las filas "Una vez" de la pestaña Gastos siguen pagándose de un toque.

### Fase 3b — decisiones adicionales (2026-10-04)

- **"Editar" abre `EditRowSheet`** (§9.3) en lugar de la pantalla de edición. Campos según
  `editableFields`: único → todo; instancia recurrente → monto (y Q si extranjera) y fecha; pagada →
  solo la fecha. Para una instancia, la hoja trae la nota "Este cambio aplica solo a este mes…" y el
  botón "Editar recurrente…".
- **La tasa solo se reescribe si el monto cambió**: una fila extranjera sin tocar conserva su tasa
  guardada en vez de re-derivarla (evita deriva por redondeo).
- La fecha editada es la de **vencimiento** (`date`), no `paidDate`.

### Fase 4 — decisiones adicionales (2026-10-04)

- **Casillas** solo en filas **sueltas**, de gasto, pendientes y que no sean el resto del estado de
  cuenta; una fila que ya está en un grupo se mueve con "Grupo…".
- **Deshacer** también elimina el grupo recién creado (y revierte "Mantener en los próximos" si ya se
  había pulsado).
- `createRecurringGroup` es local-first (id en el cliente), como `createCategory`: el modo funciona sin
  conexión.
