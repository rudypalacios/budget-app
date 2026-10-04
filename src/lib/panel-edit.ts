import { buildSettlement, type Settlement } from '@/lib/payment-confirmation';
import type { PaymentRow } from '@/lib/payments-dashboard';

// Panel redesign (fase 3b, RN-PAN-E1 and decision #2) — what the Panel's edit
// sheet may change on a row, and the write that comes out of it. Pure, so the
// rules are unit tested; the sheet only reads the fields and shows the result.

export type EditableFields = {
  name: boolean;
  category: boolean;
  amount: boolean;
  // The amount charged/received in the default currency: only a foreign row.
  charged: boolean;
  date: boolean;
};

export function editableFields(row: PaymentRow, defaultCurrency: string): EditableFields {
  // A paid row keeps its amount and rate (FR-16, firestore.rules): to correct
  // them the user undoes the payment first. Only the date can still move.
  if (row.paid) {
    return { name: false, category: false, amount: false, charged: false, date: true };
  }
  // A recurring instance is this month's copy of a definition: name and
  // category are the definition's, so they are not edited from here.
  const isOneTime = row.kind === 'oneTime';
  return {
    name: isOneTime,
    category: isOneTime,
    amount: true,
    charged: row.currency !== defaultCurrency,
    date: true,
  };
}

export type EditInput = {
  name: string;
  categoryId: string;
  native: number;
  charged: number;
  date: Date | null;
};

export type RowEdit = {
  name?: string;
  categoryId?: string;
  date: Date;
  // Set only when the amount (or what was charged) really changed, so an
  // untouched foreign row keeps its stored rate instead of re-deriving it.
  settlement?: Settlement;
};

// Null when the input is not valid to save (RN-PAN §9.3): name, amount and
// charged amount present and positive where they are editable, and a real date.
export function buildRowEdit(
  row: PaymentRow,
  input: EditInput,
  defaultCurrency: string,
): RowEdit | null {
  const fields = editableFields(row, defaultCurrency);
  if (input.date === null || Number.isNaN(input.date.getTime())) return null;

  const edit: RowEdit = { date: input.date };

  if (fields.name) {
    const name = input.name.trim();
    if (name === '') return null;
    edit.name = name;
  }
  if (fields.category) {
    if (input.categoryId === '') return null;
    edit.categoryId = input.categoryId;
  }
  if (fields.amount) {
    const settlement = buildSettlement({
      nativeAmount: input.native,
      chargedAmount: fields.charged ? input.charged : input.native,
      currency: row.currency,
      defaultCurrency,
    });
    if (settlement === null) return null;
    const unchanged =
      settlement.amount === row.amount &&
      settlement.amountInDefaultCurrency === row.amountInDefaultCurrency;
    if (!unchanged) edit.settlement = settlement;
  }
  return edit;
}
