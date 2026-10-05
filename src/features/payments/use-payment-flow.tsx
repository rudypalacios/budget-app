import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import {
  ConfirmPaymentSheet,
  type PaymentResult,
  type PaymentTarget,
} from '@/features/payments/confirm-payment-sheet';
import {
  canOfferFixed,
  consecutiveAtBudget,
  needsConfirmation,
  type PaymentDefinitionInfo,
} from '@/lib/payment-confirmation';
import type { PaymentRow } from '@/lib/payments-dashboard';
import {
  settleExpense,
  setExpensePaid,
  setExpenseSkipped,
  useExpensesStore,
} from '@/store/expenses';
import {
  settleIncome,
  setIncomeReceived,
  setIncomeSkipped,
  useIncomesStore,
} from '@/store/incomes';
import { updateRecurringExpense, useRecurringExpensesStore } from '@/store/recurring-expenses';
import { updateRecurringIncome, useRecurringIncomesStore } from '@/store/recurring-incomes';
import { showToast } from '@/store/toast';

// What an entry is for the "moved to Completed" message: a loose row on its
// own, or a group and all of its members (whose state decides whether the
// group as a whole moved).
export type Entry = { name: string; members: PaymentRow[] };

type PayRequest = { rows: PaymentRow[]; entry: Entry; force: boolean };

function isPending(row: PaymentRow): boolean {
  return !row.paid && !row.skipped;
}

// Panel redesign (fase 3a) — marking rows paid/received: straight away when
// nothing about the amount is in question, otherwise through the
// ConfirmPaymentSheet (RN-PAN-B1). Owns what it takes to decide that — each
// row's recurring definition, its 6-month average and its "paid exactly the
// budget" streak — so the screen only says *which* rows to pay.
export function usePaymentFlow({
  defaultCurrency,
  onPaid,
}: {
  defaultCurrency: string;
  // Called once the payment is stored, for the screen's message line.
  onPaid: (entry: Entry, rows: PaymentRow[]) => void;
}) {
  const { t } = useTranslation();
  const expenses = useExpensesStore((state) => state.items);
  const incomes = useIncomesStore((state) => state.items);
  const expenseDefinitions = useRecurringExpensesStore((state) => state.items);
  const incomeDefinitions = useRecurringIncomesStore((state) => state.items);
  const [request, setRequest] = useState<PayRequest | null>(null);

  const expenseDefinitionsById = useMemo(
    () => new Map(expenseDefinitions.map((definition) => [definition.id, definition])),
    [expenseDefinitions],
  );
  const incomeDefinitionsById = useMemo(
    () => new Map(incomeDefinitions.map((definition) => [definition.id, definition])),
    [incomeDefinitions],
  );

  function infoFor(row: PaymentRow): PaymentDefinitionInfo | undefined {
    if (row.definitionId === null) return undefined;
    return row.direction === 'expense'
      ? expenseDefinitionsById.get(row.definitionId)
      : incomeDefinitionsById.get(row.definitionId);
  }

  function isRemainder(row: PaymentRow): boolean {
    return infoFor(row)?.isStatementRemainder === true;
  }

  // The menu's "Pagar otro monto…": a fixed recurring paid in the default
  // currency, which would otherwise be paid with a single tap (RN-PAN-B10).
  function canPayOther(row: PaymentRow): boolean {
    return (
      isPending(row) &&
      row.kind === 'recurringInstance' &&
      row.currency === defaultCurrency &&
      infoFor(row)?.fixedAmount === true &&
      !isRemainder(row)
    );
  }

  // RN-PAN-B9: payments in a row confirmed at exactly the budgeted amount.
  function streakFor(row: PaymentRow): number {
    const definitionId = row.definitionId;
    if (definitionId === null) return 0;
    if (row.direction === 'expense') {
      const history = expenses
        .filter(
          (item) =>
            item.kind === 'recurringInstance' &&
            item.recurringExpenseId === definitionId &&
            item.paid &&
            item.lifecycleState === 'active',
        )
        .sort((a, b) => b.date.toMillis() - a.date.toMillis())
        .map((item) => ({ amount: item.amount, expectedAmount: item.budgetedAmount }));
      return consecutiveAtBudget(history);
    }
    // An income instance keeps no budget snapshot, so it is compared with the
    // definition's current amount.
    const expectedAmount = incomeDefinitionsById.get(definitionId)?.amount ?? null;
    const history = incomes
      .filter(
        (item) =>
          item.kind === 'recurringInstance' &&
          item.recurringIncomeId === definitionId &&
          item.paid &&
          item.lifecycleState === 'active',
      )
      .sort((a, b) => b.date.toMillis() - a.date.toMillis())
      .map((item) => ({ amount: item.amount, expectedAmount }));
    return consecutiveAtBudget(history);
  }

  function targetFor(row: PaymentRow): PaymentTarget {
    const definition = infoFor(row);
    const definitionRecord =
      row.definitionId !== null && row.direction === 'expense'
        ? expenseDefinitionsById.get(row.definitionId)
        : undefined;
    return {
      row,
      definition,
      // Only a variable recurring has an average worth showing, and only
      // once it has one.
      average:
        definition?.fixedAmount === true
          ? null
          : (definitionRecord?.budgetRecommendation.rollingAverageAmount ?? null),
      offerFixed:
        row.kind === 'recurringInstance' &&
        definition !== undefined &&
        definition.fixedAmount !== true &&
        definition.isStatementRemainder !== true &&
        canOfferFixed(streakFor(row)),
    };
  }

  // Paying also clears any skipped state — an occurrence you just paid is, by
  // definition, no longer one you're choosing not to pay this period
  // (data-model.md §12).
  function payDirect(row: PaymentRow) {
    if (row.direction === 'expense') {
      setExpensePaid(row.id, true);
      if (row.skipped) setExpenseSkipped(row.id, false);
    } else {
      setIncomeReceived(row.id, true);
      if (row.skipped) setIncomeSkipped(row.id, false);
    }
  }

  function requestPayment(rows: PaymentRow[], entry: Entry, force = false) {
    const needsSheet = rows.some((row) =>
      needsConfirmation(row, infoFor(row), defaultCurrency, force),
    );
    if (!needsSheet) {
      rows.forEach(payDirect);
      onPaid(entry, rows);
      return;
    }
    setRequest({ rows, entry, force });
  }

  // One row's own control or button. A statement remainder is derived from the
  // rest of its group, so paying it opens the group's sheet with every member
  // still pending (RN-PAN-B12).
  function startPayment(row: PaymentRow, entry: Entry, force = false) {
    const rows = isRemainder(row) ? entry.members.filter(isPending) : [row];
    requestPayment(rows, entry, force);
  }

  function writeFailed() {
    showToast(t('lifecycle.saveFailed'));
  }

  function confirm(results: PaymentResult[]) {
    if (!request) return;
    for (const { row, settlement, markFixed } of results) {
      const isExpense = row.direction === 'expense';
      (isExpense ? settleExpense(row.id, settlement) : settleIncome(row.id, settlement)).catch(
        writeFailed,
      );
      if (row.skipped) {
        (isExpense ? setExpenseSkipped(row.id, false) : setIncomeSkipped(row.id, false)).catch(
          writeFailed,
        );
      }
      // RN-PAN-B9: "it's fixed" is a property of the recurring, not of this
      // month's instance.
      if (markFixed && row.definitionId !== null) {
        (isExpense
          ? updateRecurringExpense(row.definitionId, { fixedAmount: true })
          : updateRecurringIncome(row.definitionId, { fixedAmount: true })
        ).catch(writeFailed);
      }
    }
    const { entry } = request;
    setRequest(null);
    onPaid(
      entry,
      results.map((result) => result.row),
    );
  }

  let sheet: ReactNode = null;
  if (request) {
    const isGroup = request.rows.length > 1 || request.rows.some(isRemainder);
    sheet = (
      <ConfirmPaymentSheet
        key={request.rows.map((row) => row.id).join('|')}
        targets={request.rows.map(targetFor)}
        groupName={isGroup ? request.entry.name : undefined}
        allMembersPending={request.entry.members.every(isPending)}
        force={request.force}
        defaultCurrency={defaultCurrency}
        onConfirm={confirm}
        onClose={() => setRequest(null)}
      />
    );
  }

  return { infoFor, isRemainder, canPayOther, startPayment, requestPayment, sheet };
}
