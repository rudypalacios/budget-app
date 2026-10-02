# Ingresos — instrucciones de implementación

> **Destinatario:** Claude Code, trabajando en el repo `rudypalacios/budget-app`.
> **Ubicación de estos archivos:** `.claude/design/pages/07-ingresos.md` (este
> documento).
> **Prototipo de referencia:** `.claude/design/prototypes/ingresos-v1.html`.
> **Depende de:** `04-etapa-a-datos.md` y `05-panel.md` §5 (reglas compartidas). Es la
> **misma estructura que Gastos** (`06-gastos.md`) — este documento solo lista lo que
> **cambia**. Todo lo no mencionado aquí se comporta igual que en Gastos (formulario en
> pantalla propia, casilla "Aplicar también al mes actual", hoja de descarte, aviso
> Deshacer de 8 s, hojas, accesibilidad).
>
> Verificado contra `develop` en el commit `1334d21`.

---

## 0. Reglas de trabajo

Idénticas a `05-panel.md` §0. Commits: `feat(income): … (Ingresos redesign, fase N)`.

---

## 1. Estado actual verificado — IMPORTANTE: Ingresos está mucho menos construido que Gastos

A diferencia de `expenses.tsx` (que ya tiene agrupación completa, `PaymentRowItem`,
`RecurringDefinitionRowItem`, `GroupPickerDialog`), `src/app/(tabs)/income.tsx` (252
líneas) usa **su propia anatomía de fila inline**, sin compartir componentes con Gastos:

| Elemento | Estado actual |
|---|---|
| Fila de recurrente | `View` inline con `ThemedText`, `OverflowMenu` propio — no usa `RecurringDefinitionRowItem` |
| Fila de único | `View` inline, `Chip label="Esperado" tone="warning"` + `Switch` para marcar recibido — **no** usa `PaymentRowItem` ni el patrón de botón de ancho completo del Panel |
| Agrupación | **No existe** — correcto, por diseño (RN-PAN-D2, income no se agrupa) |
| Recomendación de presupuesto | No existe — correcto, Ingresos nunca la tuvo |

**Esto es una reconstrucción real de la anatomía de fila, no solo un ajuste cosmético
puntual** — a diferencia de Gastos, donde la mecánica ya existe y solo cambia el
reskin/campos. Dilo explícitamente en tu plan de fase 1: la fila de único debe migrar
del patrón `Chip + Switch` al patrón de botón de ancho completo + estado atenuado que ya
usa el Panel (ver `05-panel.md` §9), y la fila de recurrente debe pasar a un componente
compartido en vez de JSX inline — evalúa si conviene una versión sin grupos de
`RecurringDefinitionRowItem`/`PaymentRowItem` (props opcionales) o un componente
propio; pregúntame antes de decidir cuál, ya que ambos son razonables y afecta a Gastos
si tocas los componentes compartidos.

---

## 2. Qué es distinto de Gastos

| Tema | Gastos | Ingresos |
|---|---|---|
| **Grupos** | Sí | **No** (RN-PAN-D2). Sin tarjetas de grupo, sin "Grupo…", sin resto del estado de cuenta |
| **Frecuencia** | Solo mensual (`dueDay`) | **Mensual / Cada 2 semanas / Semanal** (`RecurringIncomeFrequency`, ya existe en el esquema) |
| **Recordatorios** | Sí | **No** (el modelo no los tiene) |
| **Recomendación de presupuesto** | Sí | **No** |
| **Vocabulario** | Pendiente / Pagado / Monto presupuestado | **Esperado / Recibido / Monto esperado** (ya usado: `payments.status.expected`) |
| **Color de montos** | Neutro | **Verde con "+"** (ya así hoy) |
| **Total de sección** | "Q x al mes" | **"≈ Q x al mes"** (ingreso mensual estimado, RN-PAN-F8) |
| **Título del formulario** | "Nuevo gasto"/"Editar recurrente/gasto" | "Nuevo ingreso"/"Editar recurrente/ingreso" |
| **Menú ⋮** | Editar / Grupo… / Archivar / Eliminar | **Editar / Archivar / Eliminar** (ya así hoy, sin Grupo…) |
| **Monto fijo / Termina** | Etapa A, aplican igual | Etapa A, aplican igual (RN-A4/G del catálogo compartido) |

---

## 3. Lista

### 3.1 Secciones

| Sección | Encabezado (`trailingText`) | Vacío |
|---|---|---|
| **Recurrentes** | `N · [≈ ]Q x al mes` | "Todavía no tienes ingresos recurrentes." |
| **Únicos** | `N` | "No tienes ingresos únicos." |

**Ingreso mensual estimado** = Σ de `equivalente en Q × factor`: mensual **1**,
quincenal **26/12**, semanal **52/12**. Antepón **"≈ "** si hay algún recurrente
variable **o** no mensual. Orden: recurrentes por día del mes/fecha ancla; únicos por
fecha.

### 3.2 Fila de recurrente (reconstruir según §1)

```
Fin de mes                                     +Q 6,755.48     [⋮]
Cada mes, el día 30 · Monto fijo
Salario
```

| Línea | Regla |
|---|---|
| 1 | Nombre |
| 2 | Frecuencia + ` · ` + ("Monto fijo" \| "Monto variable"). Mensual → `Cada mes, el día D`; quincenal → `Cada 2 semanas, los {día}`; semanal → `Cada semana, los {día}` |
| 3 | `Categoría` + ` · Quedan N cobros` / ` · Último cobro` si tiene fin |
| Monto | Verde, `+`; `≈` si variable; extranjera: nativo arriba, `≈ Q` debajo |

Día de la semana sale de la **fecha ancla** (`anchorDate`). Usa
`src/lib/format-date.ts` para el plural en español (`lunes`…`viernes` invariables,
`sábados`/`domingos`).

### 3.3 Fila de único (reconstruir según §1 — migrar de `Chip+Switch` al patrón del Panel)

`Recibido|Esperado · {día mes}`; monto verde con `+`, sin `≈`. Botón de ancho completo
"Marcar como recibido" en vez del `Switch` actual (mismo patrón que `05-panel.md` §9),
consistente con cómo ya se ve una fila de gasto único en el Panel/Gastos tras su propia
migración a `PaymentRowItem`.

---

## 4. Formulario

Mismo orden que Gastos (`06-gastos.md` §6), con estas diferencias:

1. *(creación)* Tipo: Recurrente/Único.
2. Nombre · Categoría · **Monto esperado** (rec.)/Monto (único) + Moneda (+ línea ≈ Q).
3. **Recurrente — Frecuencia** (segmentado de 3): Mensual · Cada 2 semanas · Semanal.
   - Mensual: "Día del mes" (1–31).
   - Quincenal/Semanal: **"Fecha de un cobro"** (fecha) + pista "Sirve de referencia:
     de ahí sale qué día de la semana cae cada cobro."
   - Cambiar de frecuencia conserva lo escrito de ambos campos hasta guardar.
   - Único: "Fecha".
4. **Monto fijo** (interruptor, Etapa A). Ayuda: "Se recibe con un toque, sin confirmar
   el monto. Apágalo si cambia cada vez (comisiones, horas…)." / extranjera: "...aun así
   se confirma lo recibido en Q."
5. **Termina** (Nunca/N **cobros**/fecha, Etapa A) → mismos campos que Gastos con
   vocabulario de cobro.
6. *(creación)* Empieza: Este mes/El próximo mes.
7. *(edición)* Casilla **"Aplicar también al mes actual"** ("Monto y día o fecha. Sin
   marcar, el cambio empieza el próximo mes.") o notas: pagada → "Lo de este mes ya se
   recibió y no cambia."; omitida → "Este mes está omitido; los cambios empiezan el
   próximo mes."

**No hay:** Grupo, "Es lo que sobra del total", Recordatorio.

### 4.1 Validación

1. Nombre vacío → "Escribe un nombre."
2. Categoría vacía → "Escribe una categoría."
3. Monto ≤ 0 → "Escribe un monto mayor que 0."
4. (mensual) día fuera de 1–31 → "El día del mes debe estar entre 1 y 31."
5. (quincenal/semanal) fecha ancla inválida → mensaje de fecha inválida.
6. "N cobros" con N < 1 → "Escribe cuántos cobros faltan (1 o más)."
7. fecha de fin inválida → mensaje de fecha inválida.
8. (único) fecha inválida → mensaje de fecha inválida.

### 4.2 Guardar

- Detección de cambio para el aviso (RN-PAN-A8): monto, moneda, **frecuencia**, día o
  ancla. Mensajes iguales a Gastos.
- RN-PAN-A7: frecuencia semanal/quincenal + "este mes" afecta a **todas** las instancias
  de este mes aún no recibidas.
- Guardar `dayOfMonth` solo si mensual, `anchorDate` solo si no (el otro `null`),
  como ya hace el modelo actual.

---

## 5. Archivar / Eliminar

Igual que Gastos (`06-gastos.md` §5.4), con vocabulario de cobro: hoja *"{nombre} ya
tiene su cobro de este mes sin recibir. ¿Qué hacemos con él?"* — "Mantener el de este
mes" (*"Lo sigues viendo y recibiendo en el Panel."*) / "Quitar también el de este mes".

---

## 6. Integración con el Panel

"Editar recurrente…" desde una fila de ingreso recurrente del Panel abre el formulario
en Ingresos y regresa al Panel al guardar/cancelar (mismo patrón que Gastos §7).

---

## 7. Preguntas que debes hacerme **antes** de la fase 1

**P1.** Ver §1 — decide y confírmame: ¿reconstruimos la fila de único/recurrente de
Ingresos reutilizando `PaymentRowItem`/`RecurringDefinitionRowItem` con props que hagan
opcional lo específico de gastos (grupo, recomendación), o construimos componentes
propios de Ingresos? Explica el trade-off en tu plan antes de elegir — no lo decidas
sin decírmelo, porque toca componentes que Gastos también usa.

**P2.** Confirma si `src/lib/format-date.ts` ya tiene un helper de "día de la semana en
plural" reutilizable, o si hay que escribirlo — repórtalo como hallazgo.

---

## 8. Plantilla de reporte de cada fase

```
Ingresos redesign — fase N: <nombre>
Rama: <rama> · Commit: <hash> · Árbol limpio: sí
Origen: develop @ <hash>
tsc --noEmit: <ok> · npm run lint: <ok> · npm test: <n>/<n>
Archivos tocados: <lista>
Desviaciones del plan aprobado: <lista o "ninguna">
Claves i18n añadidas/cambiadas/retiradas: <lista>
Verificación manual (claro/oscuro, 150 %): <checklist>
Dudas abiertas: <lista o "ninguna">
```

## 9. Simplificaciones del prototipo (no replicar)

Fecha ancla y de fin acotadas a sep–oct 2026 en el HTML; en la app, cualquier fecha
futura válida. El total mensual del prototipo usa factores fijos 52/12 y 26/12 — en la
app, prefiere el cálculo real de ocurrencias del ciclo si `recurring-schedule.ts` ya lo
expone, en vez de aproximar con el factor.

---

## 10. Decisiones del dueño durante la implementación (fases 1–4)

Mandan sobre lo anterior donde difieran.

| Tema | Decisión |
|---|---|
| Validación | Recurrente: nombre, categoría, monto esperado y frecuencia obligatorios (más día del mes si es mensual, o fecha de un cobro si no). Único: nombre, categoría, monto y fecha |
| Categoría | Campo desplegable con búsqueda, filtrado por tipo (ingreso o ambos). Si lo escrito no existe: "Crear '…'" abre el formulario de categorías de Ajustes (mismo `CategoryForm`) en una hoja y deja la nueva seleccionada |
| Selector de categoría | Un solo campo editable con la lista pegada debajo (maqueta aprobada: `prototypes/ingresos-selector-categoria-v1.html`). Filtra al escribir y resalta la coincidencia; "Crear" + etiqueta verde con lo escrito si no existe; salir sin elegir vuelve a la anterior; Enter elige la única coincidencia o abre Crear. En web la lista flota sobre lo de abajo; en iOS/Android va en el flujo (Android no entrega toques a una vista fuera de los límites de su padre) |
| Ingreso único | Mismo diseño que el recurrente: tarjetas (nombre, categoría y monto; fecha; "Recibido"), mensajes de validación al guardar y los botones compartidos con la hoja de descarte. La categoría ya no se preselecciona (es obligatoria). Se conserva el interruptor "Recibido" aunque el prototipo no lo muestra, para poder registrar un ingreso que ya llegó |
| Monedas | Solo las configuradas en la base de datos, más la moneda por defecto (las `stale` siguen fuera) |
| Avisos con Deshacer | Se apilan, con X; cada uno se cierra a los 15 s por su cuenta y al cambiar de página. Los informativos no cambian (uno a la vez, 2.5 s) |
| Total de la lista | Con las **ocurrencias reales del mes** (un semanal cuenta 4 o 5), no con 26/12 ni 52/12. Dice "este mes", no "al mes". Lleva `≈` si algún recurrente es de monto variable |
| Fin por "N cobros" | N es un entero ≥ 2 (con 1 sería un ingreso único). No se convierte a fecha: se guarda `count` + `from` y los cobros que quedan se **calculan del calendario de pagos** (`paymentsLeft`), no con un contador que cada dispositivo tendría que bajar. Con "Aplicar también al mes actual", el cobro abierto de este mes cuenta dentro de N; sin marcar, la cuenta empieza el mes siguiente |
| Monto fijo | Solo se guarda y se muestra. El Panel no lo usa todavía (el dueño sigue con el Panel) |
| Empieza | "Este mes" / "El próximo mes". "Este mes" genera el cobro del mes aunque su día ya haya pasado (como el resto de la app) |

### Límites de "Aplicar también al mes actual"

Una instancia ya escrita no puede cambiar de moneda ni de tasa (FR-16, `firestore.rules`), así que:

- El **monto** se copia solo si la moneda no cambió.
- El **día** se copia solo en mensuales y solo si la frecuencia no cambió.
- Un cambio de **moneda o de frecuencia** siempre empieza con el siguiente cobro generado. Esto difiere de RN-PAN-A7, que pedía que la frecuencia afectara a todas las instancias pendientes del mes.

### Fuera de esta página

El botón "Marcar como recibido" de la fila de único (§3.3) sigue siendo el `Switch` actual: ese patrón es del rediseño del Panel.
