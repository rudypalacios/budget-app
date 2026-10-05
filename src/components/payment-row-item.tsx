import IconRepeat from '@tabler/icons-react-native/IconRepeat';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { CategoryIconCircle } from '@/components/category-icon';
import { PaymentRowMenu, type PaymentRowMenuItem } from '@/components/payment-row-menu';
import { ThemedText } from '@/components/themed-text';
import { Checkbox } from '@/components/ui/checkbox';
import { MinTouchTarget, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { categoryDisplayName } from '@/lib/category-display';
import { formatCurrency } from '@/lib/format-currency';
import type { WithId } from '@/lib/firebase/firestore.types';
import { buildPaymentDetail, dueStatusText } from '@/lib/payment-detail';
import { dueStatus, type DueStatus } from '@/lib/payment-summary';
import type { PaymentRow } from '@/lib/payments-dashboard';
import type { Category } from '@/types/firestore';

type PaymentRowItemProps = {
  row: PaymentRow;
  categories: WithId<Category>[];
  defaultCurrency: string;
  // Marks a pending row paid/received, or undoes a settled one (the same
  // callback both ways, as it was with the old Switch).
  onTogglePaid: (row: PaymentRow) => void;
  // Reactivates a skipped row. Only the Dashboard ever shows skipped rows.
  onUnskip?: (row: PaymentRow) => void;
  // The row's actions, shown in its detail sheet (they used to be a ⋮ menu).
  menuItems: PaymentRowMenuItem[];
  // Fired as the detail sheet opens, so the screen can clear its message line.
  onMenuOpen?: () => void;
  // The amount is still only an estimate (a variable recurring, or the
  // statement remainder): shown with a leading "≈" (RN-PAN-F2).
  isEstimate?: boolean;
  // The row's group, named in the detail sheet; null/undefined when loose.
  groupName?: string | null;
  // "Agrupar" mode (fase 4): a checkbox before the row to pick it for the new
  // group. Only passed for the rows that can be grouped.
  selection?: { checked: boolean; onChange: (checked: boolean) => void };
};

// Panel redesign (v6 mockup): one compact row anatomy for a pending row and a
// settled one, shared by the Dashboard and the Expenses tab's "Una vez" rows
// (so they can't drift apart). A round control on the left pays / undoes /
// reactivates; the rest of the row opens a detail sheet with the date,
// category and actions, so the list itself only carries the name, the amount
// and — for a pending row — how late or soon it is. Renders content only: the
// card around it is the caller's.
export function PaymentRowItem({
  row,
  categories,
  defaultCurrency,
  onTogglePaid,
  onUnskip,
  menuItems,
  onMenuOpen,
  isEstimate = false,
  groupName = null,
  selection,
}: PaymentRowItemProps) {
  const { t } = useTranslation();
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  const category = categories.find((candidate) => candidate.id === row.categoryId);
  const categoryName = category ? categoryDisplayName(category) : '';
  const isIncome = row.direction === 'income';
  const isSkipped = row.skipped && !row.paid;
  const isSettled = row.paid || row.skipped;
  const isForeign = row.currency !== defaultCurrency;
  const now = new Date();
  const status = dueStatus(row.date, now);
  const isOverdue = !isSettled && status.kind === 'overdue';

  // A settled row's amount is muted and exact; a pending foreign-currency
  // one shows its equivalent as an estimate (RN-PAN-F1).
  const amountLine = `${isEstimate ? '≈ ' : ''}${isIncome ? '+' : '−'}${formatCurrency(row.amount, row.currency)}`;
  const convertedLine = isForeign
    ? `${isSettled ? '' : '≈ '}${formatCurrency(row.amountInDefaultCurrency, defaultCurrency)}`
    : null;

  const detail = buildPaymentDetail(row, {
    categoryName,
    groupName,
    isEstimate,
    defaultCurrency,
    now,
  });

  const toggleLabel = isSkipped
    ? t('payments.reactivateLabel', { name: row.name })
    : row.paid
      ? t('payments.undoLabel', { name: row.name })
      : `${t(isIncome ? 'payments.markReceived' : 'payments.markPaid')}: ${row.name}`;

  const primary = isSkipped
    ? null
    : {
        label: row.paid
          ? t(isIncome ? 'payments.detail.undoReceived' : 'payments.detail.undoPaid')
          : t(isIncome ? 'payments.markReceived' : 'payments.markPaid'),
        onPress: () => onTogglePaid(row),
      };

  function openSheet() {
    onMenuOpen?.();
    setIsSheetOpen(true);
  }

  return (
    <View style={styles.row}>
      {selection && (
        <Checkbox
          checked={selection.checked}
          onValueChange={selection.onChange}
          accessibilityLabel={t('payments.groupMode.select', { name: row.name })}
        />
      )}

      <StateControl
        state={isSkipped ? 'skipped' : row.paid ? 'paid' : 'open'}
        isOverdue={isOverdue}
        accessibilityLabel={toggleLabel}
        onPress={() => (isSkipped ? onUnskip?.(row) : onTogglePaid(row))}
      />

      {/* The control and the rest of the row are siblings, so paying never
          opens the sheet and opening the sheet never pays. */}
      <Pressable
        onPress={openSheet}
        accessibilityRole="button"
        accessibilityLabel={t('payments.detail.open', { name: row.name })}
        style={styles.content}
      >
        {/* A two-row, two-column grid: name and amount share the first row,
            both pinned to the top so they line up; the second row (how late
            or soon) spans the full width so a long wording can stretch. */}
        <View style={styles.topLine}>
          {/* Long names wrap onto more lines rather than truncating
              (RN-PAN-F9). */}
          <View style={styles.nameRow}>
            <ThemedText
              type="smallBold"
              themeColor={isSettled ? 'textSecondary' : 'text'}
              style={[styles.nameText, isSettled && styles.regularWeight]}
            >
              {row.name}
            </ThemedText>
            {row.kind === 'recurringInstance' && (
              <View
                accessible
                accessibilityRole="image"
                accessibilityLabel={t('payments.recurringChip')}
                style={styles.recurringIcon}
              >
                <RecurringGlyph />
              </View>
            )}
          </View>

          <View style={styles.amount}>
            <ThemedText
              type="smallBold"
              themeColor={isSettled ? 'textSecondary' : isIncome ? 'success' : 'text'}
              style={isSettled && styles.regularWeight}
            >
              {amountLine}
            </ThemedText>
            {convertedLine !== null && <ThemedText type="caption">{convertedLine}</ThemedText>}
          </View>
        </View>

        {isSkipped ? (
          <ThemedText type="caption">{t('payments.status.skipped')}</ThemedText>
        ) : (
          !isSettled && <DueLine status={status} date={row.date} />
        )}
      </Pressable>

      <PaymentRowMenu
        row={row}
        detail={detail}
        amountLine={amountLine}
        leading={
          <CategoryIconCircle
            icon={category?.icon}
            name={categoryName || row.name}
            tone={isOverdue ? 'danger' : isIncome ? 'success' : 'neutral'}
          />
        }
        defaultCurrency={defaultCurrency}
        primary={primary}
        items={menuItems}
        isOpen={isSheetOpen}
        onClose={() => setIsSheetOpen(false)}
      />
    </View>
  );
}

function RecurringGlyph() {
  const theme = useTheme();
  return <IconRepeat size={14} color={theme.textSecondary} strokeWidth={2} />;
}

// The round control on the left of every row (panel-v4 `.chk`/`.dot`): empty
// = pending (tap to pay; red ring when overdue), green ✓ = paid (tap to undo),
// dashed ▶ = skipped (tap to reactivate). The icon, not just the color, tells
// them apart.
const ON_SUCCESS = '#173404';

function StateControl({
  state,
  isOverdue,
  accessibilityLabel,
  onPress,
}: {
  state: 'open' | 'paid' | 'skipped';
  isOverdue: boolean;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={styles.controlHit}
    >
      <View
        style={[
          styles.controlDot,
          { borderColor: isOverdue ? theme.danger : theme.textSecondary },
          state === 'paid' && {
            backgroundColor: theme.successFill,
            borderColor: theme.successFill,
          },
          state === 'skipped' && { borderStyle: 'dashed' },
        ]}
      >
        {state === 'paid' && (
          <SymbolView
            name={{ ios: 'checkmark', android: 'check', web: 'check' }}
            size={16}
            tintColor={ON_SUCCESS}
          />
        )}
        {state === 'skipped' && (
          <SymbolView
            name={{ ios: 'forward.end', android: 'skip_next', web: 'skip_next' }}
            size={14}
            tintColor={theme.textSecondary}
          />
        )}
      </View>
    </Pressable>
  );
}

// "Overdue by 15 days" / "Due today" / "Due: 25-sep-26". The icon and
// the wording carry the state; the color only reinforces it (RN-PAN-F4).
export function DueLine({ status, date }: { status: DueStatus; date: Date }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();

  const text = dueStatusText(status, t, date, i18n.language);
  const color =
    status.kind === 'overdue'
      ? theme.danger
      : status.kind === 'today'
        ? theme.warning
        : theme.textSecondary;

  return (
    <View style={styles.dueLine}>
      {status.kind === 'overdue' && (
        <SymbolView
          name={{ ios: 'exclamationmark.circle', android: 'error', web: 'error' }}
          size={14}
          tintColor={color}
        />
      )}
      {status.kind === 'today' && (
        <SymbolView
          name={{ ios: 'clock', android: 'schedule', web: 'schedule' }}
          size={14}
          tintColor={color}
        />
      )}
      <ThemedText type="caption" style={{ color }}>
        {text}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingVertical: Spacing.one,
  },
  // The row's body: the name/amount line, then the status line under it.
  content: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.half,
    justifyContent: 'center',
    minHeight: MinTouchTarget,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
  },
  // No flexWrap: the name's own Text wraps inside the row, so the ↻ stays
  // beside the name instead of dropping onto a line of its own.
  nameRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.one,
  },
  nameText: {
    flexShrink: 1,
  },
  regularWeight: {
    fontWeight: 400,
  },
  recurringIcon: {
    // Lines up with the first line of the name.
    marginTop: Spacing.half,
  },
  dueLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  amount: {
    alignItems: 'flex-end',
  },
  // 44px target around the 26px dot; the negative margin pulls the dot back
  // to the card's edge so the larger hit area doesn't push the layout.
  controlHit: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    marginLeft: -Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
