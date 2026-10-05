# Gastos — instrucciones de implementación

> **Destinatario:** Claude Code, trabajando en el repo `rudypalacios/budget-app`.
> **Ubicación de estos archivos:** `.claude/design/pages/06-gastos.md` (este documento).
> **Prototipo de referencia:** `.claude/design/prototypes/gastos-v1.html`.
> **Reglas compartidas:** `05-panel.md` §5 (referenciadas por ID, no repetidas).
>
> **Decisiones del dueño (2026-10) — mandan sobre el prototipo y sobre versiones
> anteriores de este documento.** §3 las recoge como reglas; §12 lista lo que se
> descartó del prototipo.
>
> Verificado contra `develop` en el commit `e09b477` (incluye el PR #54).

---

## 0. Reglas de trabajo

Idénticas a `05-panel.md` §0. Commits: `feat(expenses): … (Gastos redesign, fase N)`.
Una rama para todo el trabajo: `claude/budget-app-business-rules-b0al4b`. Cada fase
cierra con `tsc`/lint/tests y **sin merge** (decide el dueño).

**Sin "Etapa A".** `04-etapa-a-datos.md` no se aplica como bloque. Cada campo nuevo se
introduce en la fase que lo necesita, como opcional, y se documenta en
`docs/data-model.md` en esa misma fase. Sin cambios a `firestore.rules` salvo
aprobación explícita.

---

## 1. Propósito y alcance

Gastos (`src/app/(tabs)/expenses.tsx`) es la **casa de las reglas** de los gastos:
define cómo se comporta un recurrente **de aquí en adelante** y administra los gastos
únicos y los grupos como contenedores.

**Dentro:** `src/app/(tabs)/expenses.tsx`, `src/components/recurring-definition-row-item.tsx`,
`src/components/expense-form.tsx`, `src/components/recurring-expense-form.tsx`,
`src/components/recurring-group-field.tsx`, `src/components/ui/group-picker-dialog.tsx`,
`src/components/ui/group-name-dialog.tsx`, `src/components/category-combobox.tsx`
(fase 6), `src/lib/money.ts` (nuevo), `src/lib/recurring-groups.ts`, i18n.

**Fuera:** Ingresos (`07-ingresos.md`, salvo la hoja de categorías compartida, fase 6),
Panel (`05-panel.md`, incluido el flujo de pagar un grupo con resto, §3.4).

---

## 2. Estado actual verificado

| Pieza | Estado |
|---|---|
| Agrupación completa en ambas secciones de `expenses.tsx` | Existe. No reconstruir. |
| `RecurringDefinitionRowItem`, `BudgetRecommendationBadge` (look v9) | Existen. Ajustar anatomía, no rehacer. |
| `RecurringGroupField` / `GroupPickerDialog` con "crear grupo nuevo" inline | Existen. Solo se añade la casilla "Aplicar al mes actual". |
| `CategoryCombobox` con "Crear '…'" y `CategoryCreateSheet` | Existen (PR #54). Fase 6 cambia el contenedor. |
| `src/store/toast.ts` (toasts con acción, apilados, 15 s) | Existe. |
| `DiscardChangesSheet` | Solo lo usa el formulario de categorías. |
| `fixedAmount`, `recurrenceEnd` | Existen solo en `RecurringIncome`. En gastos: nuevos. |
| `statementTotal`, redondeo (`money.ts`) | No existen. Nuevos. |

---

## 3. Reglas de negocio (fuente de verdad)

### 3.1 Tipos
- **Recurrente:** definición que genera un gasto por mes.
- **Único:** nombre, categoría, monto, moneda, fecha, grupo, pagado/pendiente.
- El tipo solo se elige al crear.

### 3.2 Moneda y redondeo
- La moneda se elige entre las **configuradas** (default + secundarias, Ajustes →
  Monedas). Nada hardcodeado.
- Si la moneda no es la default, se muestra el equivalente **en la moneda por defecto**
  (`≈ {símbolo} x`), no atado a Q.
- Tasa: default → 1; misma moneda ya configurada en el registro → se conserva la del
  registro; moneda nueva → tasa configurada en Ajustes.
- **Redondeo** (`src/lib/money.ts`, con tests):
  - `roundMoney(valor, moneda)`: redondea a los decimales de la moneda (2 por defecto,
    0 en CLP; campo `decimals` en `SUPPORTED_CURRENCIES`), mitades hacia fuera de cero.
    **No** usar `toFixed` para valores guardados (devuelve string y redondea mal
    empates como 1.005).
  - La tasa se guarda **completa**, sin redondear: no hay `roundRate` (YAGNI).
  - Los inputs de monto se escriben libres (`7.231567489`) y se redondean **al guardar**
    (queda `7.23`).
  - Los derivados (`amountInDefaultCurrency = monto × tasa`) se calculan con la tasa
    completa y se redondean **una sola vez, al final** de la operación.
  - Mostrar dinero siempre con los decimales de la moneda (`formatCurrency`).
  - Esta fase lo aplica solo a Gastos; la estandarización global es posterior.

### 3.3 Monto fijo, variable y resto
| Tipo | Etiqueta | Monto en lista | Pago |
|---|---|---|---|
| Fijo (`fixedAmount`) | "Monto fijo" | exacto | un toque, sin confirmar el monto |
| Variable | "Monto variable" | `≈` | se confirma el monto |
| **Resto** (`isStatementRemainder`) | "Resto del estado de cuenta" | `≈`, derivado | se calcula al pagar el grupo |

- Fijo con moneda extranjera: se paga con un toque, pero se confirma lo cobrado en la
  moneda por defecto.
- Un gasto único nunca es fijo ni resto.

### 3.4 Resto del estado de cuenta (`statementTotal`)
Ejemplo: tarjeta que cobra Q 7,000; Netflix 150 + Disney+ 50 se validan aparte; todo lo
demás es el resto.

- El resto solo existe si el gasto tiene grupo. **Solo uno por grupo.** Si otro
  miembro ya lo es, el interruptor queda deshabilitado con nota ("Ya lo es «X»").
- **Lo que el usuario escribe es el total esperado del estado de cuenta**
  (`statementTotal`), no el monto del resto. En el formulario, el campo de monto del
  resto se rotula "Total del estado de cuenta".
- **El monto del resto es derivado:** `resto = statementTotal − suma de los demás
  miembros activos del grupo`, todo en moneda por defecto (`amountInDefaultCurrency`),
  redondeado una vez al final. Si cambia un miembro, el resto se ajusta solo.
- **Nunca negativo:** si los demás superan el total, el resto es 0 y se muestra el aviso
  "Los gastos del grupo superan el total esperado". No bloquea guardar (puede ocurrir
  por editar otro miembro).
- **Lista:** la fila del resto muestra `≈ monto derivado`. La cabecera del grupo muestra
  el **total esperado** (`statementTotal`), no la suma de las filas, y se rotula como
  estimado (`≈`).
- **Instancia mensual:** nace con el monto derivado (no con 0), para que "left to pay"
  de su categoría cuente bien antes de pagar.
- **Al pagar el grupo (Panel, fuera de esta pantalla):** el total del estado de cuenta se
  rellena con `statementTotal`; el usuario lo corrige con el real; resto real =
  `real − suma de los demás`. Si el real es menor que la suma de los demás, se avisa
  en ese campo y no se deja guardar.
- El resto queda **excluido** de la recomendación de promedio de 6 meses (su monto es
  derivado).
- Si un gasto que era resto pasa a "sin grupo", o a un grupo que ya tiene resto, deja
  de serlo: " Dejó de ser lo que sobra del total." (RN-PAN-D12).
- No se persiste un `amount` escrito para el resto; el campo `amount` de la definición
  se trata como derivado al leer.

### 3.5 Vencimiento
- Recurrente: día del mes, entero 1–31; si el mes no tiene ese día, el último.
- Único: fecha **libre** (sin rango).

### 3.6 Fin de recurrencia (`recurrenceEnd`)
- Nunca / Después de N pagos (N ≥ 1, entero) / En una fecha (último mes, cualquier mes
  futuro).
- Lista, línea 3: `Quedan N pagos` / `Último pago` (N = 1) / `Termina el {fecha}`;
  derivado del calendario, igual que en Ingresos (`src/lib/recurrence-end.ts`).
- Al terminar se archiva solo y conserva el historial.

### 3.7 Recordatorio (solo recurrentes)
Usar el ajuste general (`null`) / Sí / No. Con Sí: "Días antes", entero 1–14. Campos
base `remindersEnabled`/`reminderLeadDays` ya existen.

### 3.8 Inicio (solo al crear)
"Este mes" genera la instancia ahora ("ya aparece este mes"); "El próximo mes" no
("aparecerá el próximo mes").

### 3.9 Editar un recurrente: ¿aplica a este mes? (feature nueva)
- Instancia del mes sin pagar ni omitir → casilla **"Aplicar también al mes actual"**,
  desmarcada. Cubre monto, día y grupo. Sin marcar, el cambio empieza el próximo mes.
- Instancia pagada → sin casilla; nota "El pago de este mes ya está hecho y no cambia."
- Instancia omitida → sin casilla; nota "Este mes está omitido; los cambios empiezan el
  próximo mes."
- Un cambio de moneda o frecuencia siempre empieza con el próximo pago (igual que
  Ingresos).
- Mensajes de guardado:
  - Cambió monto, moneda, día o grupo → `; también este mes.` / `; el cambio empieza
    el próximo mes.`
  - No cambió ninguno → solo `.`

### 3.10 Archivar y eliminar un gasto (feature nueva)
- Archivar: deja de generarse y conserva el historial. Eliminar: igual, pero va a la
  papelera y se puede restaurar. **Nunca se borra el historial de pagos.**
- Único, o recurrente sin instancia abierta → directo, con toast con acción.
- Recurrente con instancia del mes sin pagar ni omitir → hoja "{nombre} ya tiene su
  gasto de este mes sin pagar. ¿Qué hacemos con él?":
  - "Mantener el de este mes" (por defecto): se sigue viendo y pagando en el Panel.
  - "Quitar también el de este mes": desaparece del Panel.

### 3.11 Grupos
- Contenedor sin monto propio; acepta recurrentes y únicos.
- Cada sección: primero las filas sin grupo; luego una tarjeta por grupo con miembros en
  esa sección. Grupos vacíos no se muestran. Orden de filas: por día/fecha.
- Cabecera: nombre, "N gasto(s)", total en moneda por defecto, expandir/colapsar, ⋮.
  Con resto, el total es el esperado (§3.4).
- **Asignar grupo** ("Grupo…"): "Sin grupo" + grupos activos (✓ en el actual) + campo
  "Nuevo grupo" con "Crear y usar" (ya existe). Elegir aplica de inmediato. En
  recurrentes con instancia abierta, casilla "Aplicar también al mes actual".
- **Renombrar:** nombre obligatorio; cambia en todos lados.
- **Eliminar vs. archivar** (D-AJU-6):
  - Grupo **con miembros en cualquier estado** (activo, archivado, en papelera sin
    purgar) → **no se puede eliminar, solo archivar**. En el menú, "Eliminar grupo"
    aparece **deshabilitado con una nota** que explica por qué ("Tiene gastos; para no
    dejar pagos huérfanos, solo se puede archivar"). "Archivar" disponible.
  - Grupo **sin ningún miembro** → se puede eliminar.
  - Los grupos nunca pasan por la papelera. Misma regla que `canDeleteCategory`.
  - El prototipo (eliminar → papelera con miembros sueltos) **se descarta**.

### 3.12 Recomendación de presupuesto (solo recurrentes, no resto)
- Aparece con promedio de 6 meses cuando `|promedio − presupuestado| / presupuestado >
  10 %` **y** `|promedio − presupuestado| > 20` (moneda por defecto). Valores y tests
  de `budget-recommendation.ts` (`ROLLING_AVERAGE_DRIFT_*`); no reimplementar.
- "Actualizar presupuesto": el monto pasa al promedio (redondeo con `roundMoney`) y rige
  desde el próximo mes. "Mantener actual": descarta (`dismissBudgetRecommendation`).

### 3.13 Avisos y salir con cambios
- Toda acción reversible se avisa con **toast con acción** (`src/store/toast.ts`):
  Deshacer y cerrar, apilados, 15 s cada uno, se cierran al cambiar de página. Esto
  reemplaza los 8 s del prototipo.
- Salir de un formulario con cambios sin guardar → `DiscardChangesSheet` (feature
  nueva en los formularios de gasto).

### 3.14 Categoría
Hoja con buscador arriba y lista debajo que sube con el teclado (el teclado no tapa las
opciones), con "Crear '…'" inline (`CategoryCreateSheet`). Estándar compartido con
Ingresos (fase 6). Android sin verificar → Known Issues.

---

## 4. Lista

### 4.1 Encabezado
Título "Gastos" + FAB existente para "+ Nuevo".

### 4.2 Secciones
| Sección | Encabezado (`trailingText`) | Vacío |
|---|---|---|
| **Recurrentes** | `N · {default} x al mes` (Σ equivalente en moneda por defecto de definiciones activas) | "Todavía no tienes gastos recurrentes." |
| **Únicos** | `N` | "No tienes gastos únicos." |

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
| 2 | `Vence el día D · ` + **"Resto del estado de cuenta"** / **"Monto fijo"** / **"Monto variable"** |
| 3 | `Categoría` + ` · Quedan N pagos` / ` · Último pago` / ` · Termina el {fecha}` |
| Monto | `≈` si es variable o resto; moneda del registro; si es extranjera, debajo `≈ {equivalente en moneda por defecto}` |

La fila del resto muestra el monto derivado (§3.4).

### 4.4 Fila de gasto único
```
Orange Host                                    $ 13.88        [⋮]
Pendiente · vence 4 sep                        ≈ Q 107.85
Programación
```
Línea 2: `Pagado|Pendiente · vence {día mes}`. Sin `≈` en línea 1.

### 4.5 Tarjeta de grupo
Cabecera con ícono, nombre, "N gasto(s)", total (§3.11), chevron y ⋮ del grupo
(hermano del botón de expandir). Miembros por día/fecha.

### 4.6 Chip de recomendación
```
Promedio 6 meses {monto} vs presupuestado {monto}
[ Actualizar presupuesto ]  [ Mantener actual ]
```

---

## 5. Menús ⋮

### 5.1 De una fila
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
| **Archivar** | "Lo oculta y conserva sus gastos y su historial" |
| *(separador)* | |
| **Eliminar grupo** (peligro) | Solo si no tiene miembros. Con miembros: deshabilitado, con nota (§3.11) |

Verificar antes si `src/app/recurring-groups/index.tsx` ya cubre el flujo y solo falta
enlazarlo desde el ⋮ de la tarjeta.

### 5.3 Hoja "Grupo…"
Ver §3.11. Mensaje: `«X» ahora está en «G»` / `«X» quedó sin grupo` + (recurrentes)
`, también este mes.` / `; el cambio empieza el próximo mes.` + (si dejó de ser resto)
` Dejó de ser lo que sobra del total.`

### 5.4 Archivar / Eliminar un gasto
Ver §3.10.

### 5.5 Archivar un grupo
Hoja: "Sus N gasto(s) conservan su historial. El grupo se oculta de la lista." Efecto:
grupo a archivado; toast con Deshacer. Los miembros conservan su `recurringGroupId`
(al restaurar el grupo, vuelven a verse agrupados).

---

## 6. Formulario (crear / editar)

Pantalla propia (no hoja), con "Volver" y barra fija inferior (Cancelar / Crear o
Guardar cambios).

### 6.1 Campos y visibilidad
| Orden | Campo | Recurrente | Único | Detalle |
|:-:|---|:-:|:-:|---|
| 0 | Tipo | solo creación | | |
| 1 | Nombre | ✓ | ✓ | Obligatorio |
| 2 | Categoría | ✓ | ✓ | Obligatoria (§3.14) |
| 3 | Monto presupuestado / Monto + Moneda | ✓ | ✓ | > 0; monedas configuradas; equivalente en moneda por defecto. **Con "resto" activo el campo pasa a "Total del estado de cuenta"** |
| 4a | Vence el día del mes | ✓ | – | 1–31 |
| 4b | Vence (fecha) | – | ✓ | Libre |
| 5 | **Monto fijo** (`fixedAmount`) | ✓ | – | No aplica si es resto |
| 6 | **Grupo** | ✓ | ✓ | Muestra nombre o "Sin grupo" |
| 7 | **Es lo que sobra del total** (`isStatementRemainder`) | ✓ | – | Solo con grupo; deshabilitado si otro miembro ya lo es |
| 8 | **Termina** (`recurrenceEnd`) | ✓ | – | |
| 9 | Recordatorio | ✓ | – | |
| 10 | Empieza | solo creación | – | |
| 11 | **Aplicar también al mes actual** | solo edición, si aplica | – | Nota si pagada/omitida |

### 6.2 Validación (orden; se muestra un solo error)
1. Nombre vacío → "Escribe un nombre."
2. Categoría vacía → "Escribe una categoría."
3. Monto ≤ 0 → "Escribe un monto mayor que 0." (con resto: "Escribe el total del
   estado de cuenta.")
4. (rec.) día fuera de 1–31 → "El día de vencimiento debe estar entre 1 y 31."
5. (rec.) "N pagos" con N < 1 → "Escribe cuántos pagos faltan (1 o más)."
6. (rec.) fecha de fin inválida → mensaje de fecha inválida.
7. (rec.) recordatorio "Sí" con días fuera de 1–14 → "Los días de aviso van de 1 a 14."
8. (rec.) resto sin grupo → "“Es lo que sobra del total” necesita un grupo."
9. (rec.) resto y otro miembro ya lo es → "«{otro}» ya es lo que sobra en este grupo."
10. (único) fecha inválida → mensaje de fecha inválida.

### 6.3 Guardar
- Montos con `roundMoney` al guardar; tasa completa (§3.2).
- Edición de recurrente con casilla marcada y aplicable → aplicar el cambio a la
  instancia abierta de este mes (operación nueva, fase 3).
- Mensajes: ver §3.9. Creación: `«X» creado` + rec.: `; ya aparece este mes.` /
  `; aparecerá el próximo mes.` Único: `«X» actualizado.` / `«X» creado.`
- Tras guardar: vuelve a la lista, o al **Panel** si se llegó desde "Editar
  recurrente…" (§7).

### 6.4 Salir con cambios
`DiscardChangesSheet` (§3.13).

---

## 7. Integración con el Panel

El Panel abre este formulario con "Editar recurrente…", llevando el id de la definición
y un indicador de origen ("panel"), para regresar al Panel al guardar/cancelar (ver
`05-panel.md` §11/P5; confirmar primero si ya existe un patrón de origen/volver).
El flujo de **pagar un grupo con resto** (§3.4) vive en el Panel.

---

## 8. Plan por fases (aprobado)

1. `src/lib/money.ts` (`roundMoney`) con tests; aplicado a Gastos al guardar.
2. Campos nuevos en `RecurringExpense` (`fixedAmount`, `isStatementRemainder`,
   `statementTotal`, `recurrenceEnd`), todos opcionales; cálculo derivado del resto en
   `src/lib/recurring-groups.ts` con tests; `docs/data-model.md`; formulario recurrente.
3. "Aplicar al mes actual" + hoja de qué hacer con la instancia abierta.
4. Lista y filas (anatomía, moneda por defecto, fila y total del resto) + reglas de
   grupos (archivar vs eliminar).
5. Toasts con acción y `DiscardChangesSheet` en formularios de gasto.
6. Hoja de categorías (Ingresos y Gastos).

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

## 11. Rutas web

Si una fase añade, renombra o quita una pantalla bajo `src/app`, actualizar `WEB_ROUTES`
en `src/test/web-routes.test.ts` (ver CLAUDE.md). Toda salida de pantalla usa
`goBack(fallbackHref)`.

## 12. Simplificaciones del prototipo (no replicar)

- Fechas limitadas a sep–oct 2026 → en la app la fecha es libre.
- Tasa fija 7.75 y monedas solo GTQ/USD → tasa y monedas vienen de Ajustes.
- Categoría como `<input list>` nativo → hoja con buscador (§3.14).
- Eliminar grupo → papelera con miembros sueltos → se archiva si tiene miembros (§3.11).
- Avisos de 8 s → toasts con acción de 15 s (§3.13).
- "Resto" como monto escrito del propio gasto → total esperado + monto derivado (§3.4).
- Estado en memoria y sin FAB ni barra de pestañas en el HTML.
