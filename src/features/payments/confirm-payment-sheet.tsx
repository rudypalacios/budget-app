import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionSheet } from '@/components/ui/action-sheet';
import { Checkbox } from '@/components/ui/checkbox';
import { SheetButtons } from '@/components/ui/sheet-buttons';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { parseAmountInput, sanitizeAmountInput } from '@/lib/currency-input';
import { formatCurrency } from '@/lib/format-currency';
import {
  buildRemainderSettlement,
  buildSettlement,
  deriveRate,
  estimateCharged,
  FX_DEVIATION_LIMIT,
  fxDeviation,
  isAmountEditable,
  paymentButton,
  residualAmount,
  type PaymentDefinitionInfo,
  type Settlement,
} from '@/lib/payment-confirmation';
import type { PaymentRow } from '@/lib/payments-dashboard';

export type PaymentTarget = {
  row: PaymentRow;
  definition: PaymentDefinitionInfo | undefined;
  // The definition's 6-month average in the default currency, when it has one.
  average: number | null;
  // "It's fixed, don't ask again" is on offer for this row (RN-PAN-B9).
  offerFixed: boolean;
};

export type PaymentResult = { row: PaymentRow; settlement: Settlement; markFixed: boolean };

export type ConfirmPaymentSheetProps = {
  // One entry for a single payment, several for a group (RN-PAN-B11).
  targets: PaymentTarget[];
  // Set when paying a group: the sheet is titled with its name and works out
  // the statement remainder, if one of the targets is.
  groupName?: string;
  // Every member of the group is still pending: the typed total is the whole
  // statement rather than what is left of it (RN-PAN-B13).
  allMembersPending: boolean;
  // "Pagar otro monto…": the amount is editable even when it is fixed.
  force: boolean;
  defaultCurrency: string;
  onConfirm: (results: PaymentResult[]) => void;
  onClose: () => void;
};

type TargetFields = { native: string; charged: string; chargedTouched: boolean; fixed: boolean };

// Panel redesign (fase 3a, panel-v4 §10) — confirms what a payment really
// cost: the amount, and for a foreign currency the amount charged in the
// default one, from which the payment's own exchange rate is derived. All the
// arithmetic is in src/lib/payment-confirmation.ts; this only reads the
// fields and shows the outcome. Mount it per payment (key it), so each one
// starts from its own initial values.
export function ConfirmPaymentSheet({
  targets,
  groupName,
  allMembersPending,
  force,
  defaultCurrency,
  onConfirm,
  onClose,
}: ConfirmPaymentSheetProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const isGroup = groupName !== undefined;
  const remainderTarget = targets.find((target) => target.definition?.isStatementRemainder);

  const [fields, setFields] = useState<Record<string, TargetFields>>(() =>
    Object.fromEntries(
      targets.map(({ row }) => [
        row.id,
        {
          native: String(row.amount),
          charged: String(row.amountInDefaultCurrency),
          chargedTouched: false,
          fixed: false,
        },
      ]),
    ),
  );
  const [total, setTotal] = useState(() =>
    String(targets.reduce((sum, { row }) => sum + row.amountInDefaultCurrency, 0)),
  );
  const [isWarningShown, setIsWarningShown] = useState(false);
  const [showError, setShowError] = useState(false);

  function update(id: string, patch: Partial<TargetFields>) {
    setFields((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
    // Any edit starts the check over (RN-PAN-B7).
    setIsWarningShown(false);
    setShowError(false);
  }

  function onNativeChange(target: PaymentTarget, text: string) {
    const native = sanitizeAmountInput(text);
    const { row } = target;
    const foreign = row.currency !== defaultCurrency;
    // RN-PAN-B6: until the user types the charged amount themselves, it
    // follows the native one at the estimated rate.
    if (foreign && !fields[row.id].chargedTouched) {
      const amount = parseAmountInput(native);
      const rate = row.amount > 0 ? row.amountInDefaultCurrency / row.amount : 0;
      update(row.id, {
        native,
        ...(amount > 0 && rate > 0
          ? { charged: String(estimateCharged(amount, rate, defaultCurrency)) }
          : {}),
      });
      return;
    }
    update(row.id, { native });
  }

  // Everything worked out from the current fields.
  const others = targets.filter((target) => target !== remainderTarget);
  const worked = others.map((target) => {
    const { row, definition } = target;
    const foreign = row.currency !== defaultCurrency;
    const editable = isAmountEditable(row, definition, defaultCurrency, force);
    const native = editable ? parseAmountInput(fields[row.id].native) : row.amount;
    const charged = foreign ? parseAmountInput(fields[row.id].charged) : native;
    const estimatedRate = row.amount > 0 ? row.amountInDefaultCurrency / row.amount : 0;
    const rate = foreign ? deriveRate(native, charged) : null;
    return {
      target,
      foreign,
      editable,
      native,
      charged,
      rate,
      estimatedRate,
      settlement: buildSettlement({
        nativeAmount: native,
        chargedAmount: charged,
        currency: row.currency,
        defaultCurrency,
      }),
    };
  });
  const othersCharged = worked.reduce(
    (sum, item) => (item.settlement ? sum + item.settlement.amountInDefaultCurrency : sum),
    0,
  );
  const residual = remainderTarget
    ? residualAmount(parseAmountInput(total), othersCharged, defaultCurrency)
    : null;
  const remainderSettlement =
    residual?.isValid === true ? buildRemainderSettlement(residual.amount, defaultCurrency) : null;

  const isValid =
    worked.every((item) => item.settlement !== null) &&
    (!remainderTarget || remainderSettlement !== null);
  const deviating = worked.find(
    (item) => (fxDeviation(item.rate, item.estimatedRate) ?? 0) > FX_DEVIATION_LIMIT,
  );

  const first = worked[0];
  const button = paymentButton({
    isGroup,
    isValid,
    isWarningShown,
    native: first?.native ?? 0,
    chargedAmount: first?.charged ?? 0,
    currency: first?.target.row.currency ?? defaultCurrency,
    defaultCurrency,
  });
  const buttonLabel = {
    invalid: t('payments.confirm.payPlain'),
    group: t('payments.confirm.group'),
    saveAnyway: t('payments.confirm.saveAnyway'),
    pay: t('payments.confirm.pay', {
      charged: formatCurrency(button.kind === 'pay' ? button.charged : 0, defaultCurrency),
    }),
    payForeign: t('payments.confirm.payForeign', {
      native: button.kind === 'payForeign' ? formatCurrency(button.native, button.currency) : '',
      charged: formatCurrency(button.kind === 'payForeign' ? button.charged : 0, defaultCurrency),
    }),
  }[button.kind];

  function handleConfirm() {
    if (!isValid) {
      setShowError(true);
      return;
    }
    // RN-PAN-B7: a rate far from the configured one asks once more.
    if (deviating && !isWarningShown) {
      setIsWarningShown(true);
      return;
    }
    const results: PaymentResult[] = worked.flatMap((item) =>
      item.settlement
        ? [
            {
              row: item.target.row,
              settlement: item.settlement,
              markFixed: fields[item.target.row.id].fixed,
            },
          ]
        : [],
    );
    if (remainderTarget && remainderSettlement) {
      results.push({ row: remainderTarget.row, settlement: remainderSettlement, markFixed: false });
    }
    onConfirm(results);
  }

  const title = isGroup
    ? t('payments.confirm.groupTitle', { name: groupName })
    : t('payments.confirm.title');
  const errorText =
    remainderTarget && residual && !residual.isValid && worked.every((item) => item.settlement)
      ? t('payments.confirm.residualTooSmall')
      : t('payments.confirm.invalid');

  return (
    <ActionSheet isOpen onClose={onClose} title={title}>
      {!isGroup && <ThemedText type="caption">{targets[0]?.row.name}</ThemedText>}

      {remainderTarget && (
        <TextField
          label={t(
            allMembersPending
              ? 'payments.confirm.statementTotal'
              : 'payments.confirm.remainingTotal',
            { currency: defaultCurrency },
          )}
          value={total}
          onChangeText={(text) => {
            setTotal(sanitizeAmountInput(text));
            setIsWarningShown(false);
            setShowError(false);
          }}
          keyboardType="decimal-pad"
          inputMode="decimal"
        />
      )}

      {worked.map((item) => {
        const { row } = item.target;
        const isIncome = row.direction === 'income';
        return (
          <View key={row.id} style={[styles.block, { borderColor: theme.border }]}>
            {isGroup && <ThemedText type="smallBold">{row.name}</ThemedText>}
            {item.editable ? (
              <TextField
                label={t('common.amountWithCurrency', { currency: row.currency })}
                value={fields[row.id].native}
                onChangeText={(text) => onNativeChange(item.target, text)}
                keyboardType="decimal-pad"
                inputMode="decimal"
              />
            ) : (
              <ThemedText type="caption">
                {t('payments.confirm.fixedNote', {
                  amount: formatCurrency(row.amount, row.currency),
                })}
              </ThemedText>
            )}
            {item.foreign && (
              <>
                <TextField
                  label={t(isIncome ? 'payments.confirm.received' : 'payments.confirm.charged', {
                    currency: defaultCurrency,
                  })}
                  value={fields[row.id].charged}
                  onChangeText={(text) =>
                    update(row.id, { charged: sanitizeAmountInput(text), chargedTouched: true })
                  }
                  keyboardType="decimal-pad"
                  inputMode="decimal"
                />
                {item.rate !== null && (
                  <ThemedText type="caption">
                    {t('payments.confirm.rate', { rate: item.rate.toFixed(4) })}
                  </ThemedText>
                )}
              </>
            )}
            {item.editable && item.target.average !== null && (
              <ThemedText type="caption">
                {t('payments.confirm.average', {
                  amount: formatCurrency(item.target.average, defaultCurrency),
                })}
              </ThemedText>
            )}
            {item.target.offerFixed && (
              <View style={styles.fixedRow}>
                <ThemedText type="small" style={styles.fixedLabel}>
                  {t('payments.confirm.markFixed')}
                </ThemedText>
                <Checkbox
                  checked={fields[row.id].fixed}
                  onValueChange={(fixed) => update(row.id, { fixed })}
                  accessibilityLabel={t('payments.confirm.markFixed')}
                />
              </View>
            )}
          </View>
        );
      })}

      {remainderTarget && (
        <View style={[styles.block, { borderColor: theme.border }]}>
          <ThemedText type="smallBold">{remainderTarget.row.name}</ThemedText>
          <ThemedText type="caption">
            {t('payments.confirm.calculated', {
              amount: formatCurrency(Math.max(residual?.amount ?? 0, 0), defaultCurrency),
            })}
          </ThemedText>
        </View>
      )}

      {isWarningShown && deviating && (
        <ThemedText type="small" themeColor="warning" accessibilityRole="alert">
          {t('payments.confirm.rateWarning', {
            derived: (deviating.rate ?? 0).toFixed(2),
            estimated: deviating.estimatedRate.toFixed(2),
          })}
        </ThemedText>
      )}
      {showError && (
        <ThemedText type="small" themeColor="danger" accessibilityRole="alert">
          {errorText}
        </ThemedText>
      )}

      <SheetButtons onCancel={onClose} confirmLabel={buttonLabel} onConfirm={handleConfirm} />
    </ActionSheet>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: Spacing.one,
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  fixedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  fixedLabel: {
    flex: 1,
  },
});
