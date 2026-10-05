import { getLastExpenseInstanceDate, setExpenseInstanceAt } from './expenses';
import { getLastIncomeInstanceDate, setIncomeInstanceAt } from './incomes';
import { getDefaultCurrency } from './default-currency';
import { archiveRecurringExpense, useRecurringExpensesStore } from './recurring-expenses';
import { archiveRecurringIncome, useRecurringIncomesStore } from './recurring-incomes';
import {
  computeExpenseOccurrenceDates,
  computeIncomeOccurrenceDates,
  formatYearMonth,
  formatYearMonthDay,
} from './recurring-schedule';
import {
  applyRecurrenceEnd,
  hasRecurrenceEnded,
  recurrenceEndFromStored,
  type RecurrenceEndDates,
} from '@/lib/recurrence-end';
import { resolveDefinitionAmount } from '@/lib/statement-remainder';
import type { CurrencyCode, RecurringIncomeFrequency } from '@/types/firestore';

// Instance generation per docs/data-model.md §9 — runs client-side (no Cloud
// Functions on the Spark plan), triggered once on app launch
// (see src/app/_layout.tsx) and once immediately after creating a new
// definition (see expenses/new.tsx, income/new.tsx) so a just-added
// recurring bill/income doesn't wait for the next launch to appear.
// Pure date math lives in recurring-schedule.ts (unit-tested there, kept
// free of Firestore imports); this file is the I/O orchestration on top.

// Deliberately narrower than the full RecurringExpense doc shape — only
// what generation actually needs. Letting the "create a new definition"
// screens pass these plain values directly (rather than reading the just-
// created doc back from the store) avoids a race: the store's listener may
// not have the new document yet by the time generation runs immediately
// after addRecurringExpense() resolves.
export type ExpenseDefinitionForGeneration = {
  id: string;
  categoryId: string;
  name: string;
  currency: CurrencyCode;
  exchangeRateToDefault: number;
  amount: number;
  dueDay: number;
  startDate: Date;
  // Stage 18 redo (FR-21, data-model.md §11) — copied verbatim onto every
  // generated instance (see generateExpenseInstancesForDefinition below).
  recurringGroupId: string | null;
  // Gastos redesign — null/omitted = never ends. For a statement remainder
  // `amount` is the derived one, resolved by the caller (the generator has
  // no view of the group's other members).
  recurrenceEnd?: RecurrenceEndDates | null;
};

export type IncomeDefinitionForGeneration = {
  id: string;
  categoryId: string;
  name: string;
  currency: CurrencyCode;
  exchangeRateToDefault: number;
  amount: number;
  frequency: RecurringIncomeFrequency;
  dayOfMonth: number | null;
  anchorDate: Date | null;
  startDate: Date;
  // Ingresos redesign — null/omitted = never ends.
  recurrenceEnd?: RecurrenceEndDates | null;
};

export async function generateExpenseInstancesForDefinition(
  uid: string,
  definition: ExpenseDefinitionForGeneration,
  now: Date,
): Promise<void> {
  const lastGeneratedDate = await getLastExpenseInstanceDate(uid, definition.id);
  // A monthly expense, in the schedule shape the shared end-of-recurrence math
  // takes (it was written for income, which also has weekly/biweekly).
  const schedule = {
    frequency: 'monthly' as const,
    startDate: definition.startDate,
    dayOfMonth: definition.dueDay,
    anchorDate: null,
  };
  const recurrenceEnd = definition.recurrenceEnd ?? null;
  // Never write a payment past the definition's end (last month or Nth
  // payment).
  const occurrenceDates = applyRecurrenceEnd(
    computeExpenseOccurrenceDates(definition.dueDay, definition.startDate, lastGeneratedDate, now),
    schedule,
    recurrenceEnd,
  );

  for (const date of occurrenceDates) {
    const id = `${definition.id}_${formatYearMonth(date)}`;
    await setExpenseInstanceAt(id, {
      recurringExpenseId: definition.id,
      categoryId: definition.categoryId,
      name: definition.name,
      date,
      currency: definition.currency,
      exchangeRateToDefault: definition.exchangeRateToDefault,
      budgetedAmount: definition.amount,
      budgetedCurrency: definition.currency,
      recurringGroupId: definition.recurringGroupId,
    });
  }

  // A finished definition archives itself, keeping every payment it already
  // generated (FR-4d). Checked after generating so the last payment is
  // written first.
  if (hasRecurrenceEnded(schedule, recurrenceEnd, now)) {
    await archiveRecurringExpense(definition.id);
  }
}

export async function generateIncomeInstancesForDefinition(
  uid: string,
  definition: IncomeDefinitionForGeneration,
  now: Date,
): Promise<void> {
  const lastGeneratedDate = await getLastIncomeInstanceDate(uid, definition.id);
  const schedule = {
    frequency: definition.frequency,
    startDate: definition.startDate,
    dayOfMonth: definition.dayOfMonth,
    anchorDate: definition.anchorDate,
  };
  const recurrenceEnd = definition.recurrenceEnd ?? null;
  // Never write a payment past the definition's end (last month or Nth
  // payment).
  const occurrenceDates = applyRecurrenceEnd(
    computeIncomeOccurrenceDates(schedule, lastGeneratedDate, now),
    schedule,
    recurrenceEnd,
  );

  for (const date of occurrenceDates) {
    const id = `${definition.id}_${formatYearMonthDay(date)}`;
    await setIncomeInstanceAt(id, {
      recurringIncomeId: definition.id,
      categoryId: definition.categoryId,
      name: definition.name,
      date,
      currency: definition.currency,
      exchangeRateToDefault: definition.exchangeRateToDefault,
      amount: definition.amount,
    });
  }

  // A finished definition archives itself, keeping every payment it already
  // generated (FR-4d). Checked after generating so the last payment is
  // written first.
  if (hasRecurrenceEnded(schedule, recurrenceEnd, now)) {
    await archiveRecurringIncome(definition.id);
  }
}

let generationInFlight = false;

async function generateIsolated(definitionId: string, generate: () => Promise<void>) {
  try {
    await generate();
  } catch (error) {
    console.warn(`[recurring-generation] definition ${definitionId} failed:`, error);
  }
}

// Launch-time catch-up scan across every active definition. Guarded against
// overlapping calls (e.g. React effect double-invoke in dev) — a redundant
// scan is harmless (see the setAt idempotency note in expenses.ts/
// incomes.ts) but there's no reason to double the Firestore round-trips.
export async function runRecurringGeneration(uid: string): Promise<void> {
  if (generationInFlight) return;
  generationInFlight = true;
  try {
    const now = new Date();
    const activeExpenseDefs = useRecurringExpensesStore
      .getState()
      .items.filter((definition) => definition.lifecycleState === 'active');
    const activeIncomeDefs = useRecurringIncomesStore
      .getState()
      .items.filter((definition) => definition.lifecycleState === 'active');

    // Each definition is caught on its own: a single bad definition used to
    // throw out of the whole scan, so every definition after it (in store
    // order, i.e. effectively random) silently got no instance that month.
    for (const definition of activeExpenseDefs) {
      await generateIsolated(definition.id, () =>
        generateExpenseInstancesForDefinition(
          uid,
          {
            id: definition.id,
            categoryId: definition.categoryId,
            name: definition.name,
            currency: definition.currency,
            exchangeRateToDefault: definition.exchangeRateToDefault,
            // A remainder's amount is derived from its group's other members.
            amount: resolveDefinitionAmount(definition, activeExpenseDefs, getDefaultCurrency())
              .amount,
            dueDay: definition.dueDay,
            startDate: definition.startDate.toDate(),
            // Definitions created before Stage 18 have no recurringGroupId field
            // at all (undefined, not null), and setDoc() rejects undefined
            // values — this is what stopped October 2026's generation.
            recurringGroupId: definition.recurringGroupId ?? null,
            // Absent on definitions from before the Gastos redesign.
            recurrenceEnd: recurrenceEndFromStored(definition.recurrenceEnd),
          },
          now,
        ),
      );
    }
    for (const definition of activeIncomeDefs) {
      await generateIsolated(definition.id, () =>
        generateIncomeInstancesForDefinition(
          uid,
          {
            id: definition.id,
            categoryId: definition.categoryId,
            name: definition.name,
            currency: definition.currency,
            exchangeRateToDefault: definition.exchangeRateToDefault,
            amount: definition.amount,
            frequency: definition.frequency,
            dayOfMonth: definition.dayOfMonth,
            anchorDate: definition.anchorDate ? definition.anchorDate.toDate() : null,
            startDate: definition.startDate.toDate(),
            // Absent on definitions from before the Ingresos redesign.
            recurrenceEnd: recurrenceEndFromStored(definition.recurrenceEnd),
          },
          now,
        ),
      );
    }
  } catch (error) {
    // This is a fire-and-forget background scan (_layout.tsx never awaits
    // or .catch()es its call), so an unhandled rejection here would
    // otherwise crash/surface as an uncaught promise error rather than a
    // normal one. Reported live: signing out mid-scan lets an in-flight
    // getDocs() call (inside getLastExpenseInstanceDate/
    // getLastIncomeInstanceDate) reject with permission-denied once the
    // uid it was querying for stops being valid. Harmless either way — the
    // next app launch's catch-up scan picks up whatever this run didn't
    // finish, per the existing offline-hang Known Issue on this same
    // generation path.
    console.warn('[recurring-generation] catch-up scan failed:', error);
  } finally {
    generationInFlight = false;
  }
}
