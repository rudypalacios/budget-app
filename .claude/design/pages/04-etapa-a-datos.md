# Etapa A — cambios de modelo de datos (Panel/Gastos/Ingresos)

> **Destinatario:** Claude Code, trabajando en el repo `rudypalacios/budget-app`.
> **Ubicación de estos archivos:** `.claude/design/pages/04-etapa-a-datos.md` (este
> documento).
> **Sin prototipo propio** — este documento no toca UI. Sus campos son consumidos por
> `05-panel.md`, `06-gastos.md` y `07-ingresos.md`.
> **Este documento debe implementarse y aprobarse ANTES de iniciar cualquier fase de
> Panel, Gastos o Ingresos** — los tres dependen de estos campos.
>
> **Todo lo que sigue está pendiente de aprobación explícita.** `CLAUDE.md` exige
> preguntar antes de cambiar el modelo/esquema una vez que existen datos reales y antes
> de tocar `firestore.rules`. Diseñado para **no requerir migración**: todos los campos
> nuevos son **opcionales**, y su ausencia equivale exactamente al comportamiento
> actual — ningún registro existente cambia de significado el día que esto se despliega.
>
> Verificado contra `develop` en el commit `1334d21` — confirmado que `fixedAmount`,
> `isStatementRemainder` y `recurrenceEnd` **no existen hoy** en
> `src/types/firestore.ts`. Si `develop` avanzó, vuelve a comprobarlo antes de escribir
> el plan.

---

## 0. Reglas de trabajo

1. **Lee primero** este documento completo, `docs/data-model.md`,
   `src/types/firestore.ts` y `CLAUDE.md` (*Data integrity reminders*, *Known Issues*).
2. **Plan antes del código**, con espera de aprobación explícita — esto es exactamente
   el tipo de cambio (esquema + `firestore.rules`) que `CLAUDE.md` marca como
   "preguntar antes".
3. **Una fase = todo este documento**, en su propia rama desde `develop` actualizado.
   No mezcles esto con ninguna fase de Panel/Gastos/Ingresos.
4. **No inventes campos adicionales.** Si al implementar Panel/Gastos/Ingresos aparece
   la necesidad de un campo no listado aquí, se detiene esa fase y se vuelve a este
   documento (nueva sección, nueva aprobación) — no se agrega sobre la marcha en otra
   fase.
5. Cambios a `firestore.rules` van con pruebas del emulador (regla del repo).
6. Commits: `feat(data-model): … (Etapa A, fase N)` — probablemente una sola fase, pero
   sigue el mismo formato de reporte que las demás.

---

## 1. Resumen de lo que se agrega

| # | Campo | En | Qué resuelve |
|---|---|---|---|
| 1 | `fixedAmount?: boolean` | `RecurringExpense`, `RecurringIncome` | Salta la confirmación de monto al pagar (RN-PAN-B2) |
| 2 | `isStatementRemainder?: boolean` | `RecurringExpense` + registros de gasto (`OneTimeExpense`/`RecurringExpenseInstance`) | "Resto del estado de cuenta" en grupos (RN-PAN-B12/D12) |
| 3 | `recurrenceEnd?: { lastMonth: Timestamp } \| null` | `RecurringExpense`, `RecurringIncome` | Fin de recurrencia (RN-PAN-E7) |
| — | (sin campo nuevo) | `setExpensePaid`/`setIncomeReceived` | Pago con dos montos, deriva la tasa (ajuste a FR-16, §4) |
| — | (sin campo nuevo) | store, nuevas funciones | Operaciones de aplicación de cambios (§5) |

Referencias del modelo actual (`src/types/firestore.ts`): `RecurringExpense`,
`RecurringIncome`, `RecurringGroup`, `OneTimeExpense`/`RecurringExpenseInstance`
(union `ExpenseRecord`), `OneTimeIncome`/`RecurringIncomeInstance` (union
`IncomeRecord`), `BudgetRecommendation`, `RateSource = 'manual' | 'fetched'`.

---

## 2. Monto fijo — `fixedAmount`

| | |
|---|---|
| **Dónde** | `RecurringExpense` y `RecurringIncome` |
| **Tipo** | `fixedAmount?: boolean` |
| **Ausente / `false`** | Se pide confirmar el monto al pagar (comportamiento de hoy). **Sin regresión** |
| **`true`** | Se paga con un toque (RN-PAN-B2). En moneda extranjera se sigue confirmando lo cobrado en Q (RN-PAN-B1) |
| **Se lee** | **De la definición, al pagar** (join por `recurringExpenseId`/`recurringIncomeId`) — rige de inmediato para todas las instancias sin pagar, sin copiarse a ellas |
| **Se escribe** | Formulario de Gastos/Ingresos (interruptor "Monto fijo"); sugerencia "Es fijo" en la hoja de pago (RN-PAN-B9) |
| **Alternativa descartada** | Copiarlo a cada instancia al generarla (como `recurringGroupId`): obligaría a la casilla "aplicar al mes actual" también para esto y duplicaría estado |

## 3. Resto del estado de cuenta — `isStatementRemainder`

| | |
|---|---|
| **Dónde** | `RecurringExpense` (definición) y registros de gasto (`OneTimeExpense`, `RecurringExpenseInstance`) |
| **Tipo** | `isStatementRemainder?: boolean` (ausente = `false`) |
| **Copia** | Se **copia a la instancia al generarla**, igual que `recurringGroupId` (`docs/data-model.md` §9) — la instancia es la que pertenece al grupo ese mes |
| **Invariante** | A lo sumo **un** miembro activo por grupo (RN-PAN-D12). Firestore no puede imponerlo → validar en la capa de store/lib con prueba unitaria; al mover/sacar de grupo, desmarcar |
| **Requiere grupo** | `true` solo si `recurringGroupId != null` |
| **Moneda** | El monto del resto se guarda **en moneda por defecto** (RN-PAN-B12) |
| **Uso** | Solo en la hoja de pago de un grupo (`05-panel.md` §10, modo grupo) |

## 4. Fin de recurrencia — `recurrenceEnd`

| | |
|---|---|
| **Dónde** | `RecurringExpense` y `RecurringIncome` |
| **Tipo** | `recurrenceEnd?: { lastMonth: Timestamp } \| null` (ausente/`null` = nunca) |
| **Semántica** | Último mes (ciclo) para el que se genera instancia |
| **Generación** | `runRecurringGeneration` no genera instancias posteriores a `lastMonth`; la primera pasada que ya pasó `lastMonth` **archiva la definición** (RN-PAN-E7) usando `archiveTransition` (ya existe), sin borrar historial |
| **"Después de N pagos"** | Es una **comodidad del formulario**: al guardar se convierte a `lastMonth = mes del ciclo actual + N − 1`. Al editar se muestra el N derivado ("Quedan N pagos"). Un mes omitido consume un mes (aceptado por simplicidad) |
| **Texto en filas** | Derivado: "Quedan N pagos" / "Último pago" (N = meses desde el ciclo actual hasta `lastMonth`, incluyéndolo) |
| **Por qué así y no un contador** | Un contador exige decrementar en cada generación/pago y decidir qué pasa con omitidos y reintentos. Una fecha límite es idempotente y sobrevive a la regeneración |
| **Pregunta abierta (pregúntamela, no la decidas)** | ¿Los meses omitidos deben "extender" el fin? Propuesta: no — confírmalo conmigo antes de implementar la generación |

## 5. Pago con dos montos — derivar la tasa (ajuste a FR-16)

Hoy `setExpensePaid(id, true, amount)` recalcula
`amountInDefaultCurrency = amount × exchangeRateToDefault` con la tasa **ya guardada en
el registro**, sin permitir cambiarla (`src/store/expenses.ts` — confirma que sigue así
antes de modificarlo).

**Cambio propuesto:** al pagar en moneda extranjera se aceptan **ambos montos**:

```
payExpense(id, { amount, amountInDefaultCurrency })   // amount nativo; Q realmente cobrado
  exchangeRateToDefault = amountInDefaultCurrency / amount
  rateSource            = 'manual'
  paid = true, paidDate = ahora, skipped = false
```

- **FR-16 se matiza, no se viola:** la tasa sigue fijándose **una vez** y no se
  recalcula retroactivamente. Cambia el *momento*: para una instancia recurrente, la
  tasa "de entrada" es la del pago real; hasta entonces es una **estimación**
  (RN-PAN-B5).
- Para moneda por defecto: `exchangeRateToDefault = 1`, `amountInDefaultCurrency =
  amount`.
- Equivalente para ingresos (`payIncome`/`setIncomeReceived`).
- Editar una instancia **pagada** (corrección) con dos montos recalcula la tasa con la
  misma fórmula.
- **Conserva el camino antiguo** (`amount` solo, sin `amountInDefaultCurrency`) para
  compatibilidad hasta que Panel/Gastos/Ingresos migren todos sus llamadores — no
  rompas ningún call site existente en esta fase; esta fase solo agrega la firma nueva.
- El **umbral del aviso de tasa (15 %)** es una constante de UI/lib
  (`src/lib/payment-confirmation.ts`, construido en `05-panel.md`), no un dato de
  Firestore.

## 6. Operaciones nuevas del store (sin campos nuevos de Firestore)

| Operación | Efecto | Notas |
|---|---|---|
| `clearGroupForMonth(instanceIds)` | `recurringGroupId = null` en las instancias de este mes | **Batch atómico** (`FirestoreClient` ya expone batch). Base de "Desarmar este mes" (RN-PAN-D8) |
| `assignGroupThisMonthAndDefault(instanceId, definitionId, groupId)` | Instancia + `definition.recurringGroupId` | Base de "Mantener en los próximos" (RN-PAN-D7); también en batch |
| `applyDefinitionChangeToCurrentInstances(definitionId, patch)` | Copia `amount`/día/grupo a instancias **sin pagar ni omitir** del ciclo | Base de "Aplicar también al mes actual" (RN-PAN-A4). **Nunca toca pagadas** (RN-PAN-A6) |
| `stopDefinition(definitionId, { removeCurrent })` | Archiva/elimina la definición; opcionalmente quita la instancia sin pagar de este mes | RN-PAN-E3/E4; usa `archiveTransition`/`trashTransition` (ya existen) |

`setExpenseSkipped`/equivalente de ingresos ya existen, sin cambios.

## 7. Cambios que **no** hacen falta (verificado contra `1334d21`)

- Grupos: `recurringGroups` ya existe con ciclo de vida completo; sin cambios de
  esquema.
- Omitir: `skipped`/`skippedAt` ya existen en ambos records de expense/income.
- Recordatorios por definición: `remindersEnabled`/`reminderLeadDays` ya existen en
  `RecurringExpense` (verifica si `RecurringIncome` los necesita — hoy no los tiene y
  el diseño de Ingresos, `07-ingresos.md`, confirma que no le hacen falta).
- Recomendación de presupuesto: `BudgetRecommendation` ya trae
  `suggestedBudgetedAmount`, `status`, `dismissedAt` — el chip la **consume**, no la
  reimplementa.
- Ingresos: `RecurringIncomeFrequency`, `dayOfMonth`, `anchorDate` ya cubren
  mensual/quincenal/semanal.

## 8. Dato calculado nuevo: racha de "monto sin cambios" (RN-PAN-B9)

Para ofrecer "Es fijo" hace falta saber si los **últimos 3 pagos** de la definición
coincidieron con el presupuestado. No requiere campo: se calcula desde las últimas
instancias pagadas (el motor de recomendación ya consulta las últimas 6 — reutilizar
esa consulta). Función pura `sameAmountStreak(paidInstances) → number`, con prueba
unitaria, en `src/lib/payment-confirmation.ts`.

## 9. Reglas de seguridad e índices

- **`firestore.rules`:** permitir los tres campos nuevos (`fixedAmount`,
  `isStatementRemainder`, `recurrenceEnd`) con validación de tipo. **Tocar reglas
  requiere aprobación explícita** y pruebas con el emulador.
- **Índices:** ninguno nuevo previsto — confírmalo en tu plan revisando las consultas
  reales que tocarás (`recomputeBudgetRecommendation` ya tiene su índice; esta fase no
  agrega consultas nuevas por sí misma).
- **`docs/data-model.md`:** nueva entrada de changelog y actualización de §5, §6, §9.
- **`docs/SRS-presupuesto-app.md`:** nuevos FR para las reglas RN-PAN-B1…B13, RN-PAN-C2,
  RN-PAN-D6…D14, RN-PAN-E1…E8 (definidas en `05-panel.md` §5) y nota en FR-16.

---

## 10. Decisiones que necesito aprobadas antes de escribir código

| # | Decisión | Propuesta |
|---|---|---|
| 1 | Nombre y semántica de `fixedAmount` | Opcional, ausente = pide confirmar; se lee de la definición |
| 2 | `isStatementRemainder` en definición e instancia | Sí, copiado al generar; un solo miembro por grupo |
| 3 | Representación del fin | `recurrenceEnd.lastMonth`; "N pagos" solo en el formulario |
| 4 | FR-16: tasa derivada al pagar | Sí, `rateSource = 'manual'` |
| 5 | Umbral de aviso de tasa | 15 % (constante) |
| 6 | Umbral de la sugerencia "Es fijo" | 3 pagos consecutivos idénticos |
| 7 | Total del grupo excluye omitidos | Sí (RN-PAN-C2/D3) |
| 8 | Reglas de seguridad | Permitir los campos nuevos (con emulador) |
| 9 | Meses omitidos, ¿extienden `recurrenceEnd`? | Propuesta: no — **pregúntame explícitamente antes de implementar** |

**No escribas código de esta fase sin que yo responda estas 9 decisiones primero** —
preséntalas en tu plan tal como están aquí (puedes proponer ajustes, pero no asumas la
aprobación).

---

## 11. Plantilla de reporte

```
Etapa A (datos) — fase N: <nombre>
Rama: <rama> · Commit: <hash> · Árbol limpio: sí
Origen: develop @ <hash>
tsc --noEmit: <ok> · npm run lint: <ok> · npm test: <n>/<n>
Archivos tocados: <lista>
Cambios de esquema desplegados (firestore.rules, docs/data-model.md): <lista>
Desviaciones del plan aprobado: <lista o "ninguna">
Dudas abiertas: <lista o "ninguna">
```
