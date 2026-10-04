import IconRepeat from '@tabler/icons-react-native/IconRepeat';
import { SymbolView } from 'expo-symbols';
import { useState, type ReactNode } from 'react';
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
import { formatDayMonth } from '@/lib/format-date';
import type { WithId } from '@/lib/firebase/firestore.types';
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
  menuItems: PaymentRowMenuItem[];
  // Fired as the ⋮ menu opens, so the screen can clear its message line.
  onMenuOpen?: () => void;
  // 'member' is a row inside a group's card: a round state control on the left
  // (pay / undo / reactivate) instead of the category icon, and no pay button.
  variant?: 'card' | 'member';
  // The amount is still only an estimate (a variable recurring, or the
  // statement remainder): shown with a leading "≈" (RN-PAN-F2).
  isEstimate?: boolean;
  // "Agrupar" mode (fase 4): a checkbox before the row to pick it for the new
  // group. Only passed for the rows that can be grouped.
  selection?: { checked: boolean; onChange: (checked: boolean) => void };
};

// Panel redesign (fase 1, panel-v4 prototype §9): one row anatomy for a
// pending row and a settled one, shared by the Dashboard and the Expenses
// tab's "Una vez" rows (so they can't drift apart). Renders content only —
// the card around it (border, danger outline, transparent when settled) is
// the caller's, since the Dashboard gives each row its own card while the
// Expenses tab stacks rows inside one.
export function PaymentRowItem({
  row,
  categories,
  defaultCurrency,
  onTogglePaid,
  onUnskip,
  menuItems,
  onMenuOpen,
  variant = 'card',
  isEstimate = false,
  selection,
}: PaymentRowItemProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const category = categories.find((candidate) => candidate.id === row.categoryId);
  const categoryName = category ? categoryDisplayName(category) : '';
  const isIncome = row.direction === 'income';
  const isSkipped = row.skipped && !row.paid;
  const isSettled = row.paid || row.skipped;
  const isForeign = row.currency !== defaultCurrency;
  const status = dueStatus(row.date, new Date());
  const isOverdue = !isSettled && status.kind === 'overdue';

  function openMenu() {
    onMenuOpen?.();
    setIsMenuOpen(true);
  }

  // A settled row's amount is muted and exact; a pending foreign-currency
  // one shows its equivalent as an estimate (RN-PAN-F1).
  const amountLine = `${isEstimate ? '≈ ' : ''}${isIncome ? '+' : '−'}${formatCurrency(row.amount, row.currency)}`;
  const convertedLine = isForeign
    ? `${isSettled ? '' : '≈ '}${formatCurrency(row.amountInDefaultCurrency, defaultCurrency)}`
    : null;

  const statusText = isIncome ? t('payments.status.received') : t('payments.status.paid');
  const settledLine = isSkipped
    ? t('payments.skippedLine', { category: categoryName })
    : row.paidDate
      ? t('payments.doneLine', {
          status: statusText,
          date: formatDayMonth(row.paidDate, i18n.language),
          category: categoryName,
        })
      : t('payments.doneLineNoDate', { status: statusText, category: categoryName });

  const circleTone = isOverdue ? 'danger' : isIncome ? 'success' : 'neutral';

  let leading: ReactNode;
  if (variant === 'member') {
    leading = (
      <MemberControl
        state={isSkipped ? 'skipped' : row.paid ? 'paid' : 'open'}
        accessibilityLabel={
          isSkipped
            ? t('payments.reactivateLabel', { name: row.name })
            : row.paid
              ? t('payments.undoLabel', { name: row.name })
              : `${t(isIncome ? 'payments.markReceived' : 'payments.markPaid')}: ${row.name}`
        }
        onPress={() => (isSkipped ? onUnskip?.(row) : onTogglePaid(row))}
      />
    );
  } else if (isSettled) {
    leading = (
      <Pressable
        onPress={() => (isSkipped ? onUnskip?.(row) : onTogglePaid(row))}
        accessibilityRole="button"
        accessibilityLabel={t(isSkipped ? 'payments.reactivateLabel' : 'payments.undoLabel', {
          name: row.name,
        })}
        style={styles.settledControl}
      >
        <SymbolView
          name={
            isSkipped
              ? { ios: 'forward.end', android: 'skip_next', web: 'skip_next' }
              : { ios: 'checkmark', android: 'check', web: 'check' }
          }
          size={20}
          tintColor={theme.textSecondary}
        />
      </Pressable>
    );
  } else {
    leading = (
      <CategoryIconCircle icon={category?.icon} name={categoryName || row.name} tone={circleTone} />
    );
  }

  return (
    <View>
      <View style={styles.top}>
        {selection && (
          <Checkbox
            checked={selection.checked}
            onValueChange={selection.onChange}
            accessibilityLabel={t('payments.groupMode.select', { name: row.name })}
          />
        )}
        {leading}

        <View style={styles.name}>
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
                <IconRepeat size={14} color={theme.textSecondary} strokeWidth={2} />
              </View>
            )}
          </View>
          {isSettled ? (
            <ThemedText type="caption">{settledLine}</ThemedText>
          ) : (
            <>
              <DueLine date={row.date} status={status} />
              <ThemedText type="caption">{categoryName}</ThemedText>
            </>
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

        <Pressable
          onPress={openMenu}
          accessibilityRole="button"
          accessibilityLabel={t('common.actionsFor', { name: row.name })}
          style={styles.kebab}
        >
          <SymbolView
            name={{ ios: 'ellipsis', android: 'more_vert', web: 'more_vert' }}
            size={20}
            tintColor={theme.textSecondary}
          />
        </Pressable>
      </View>

      {!isSettled && variant === 'card' && (
        <Pressable
          onPress={() => onTogglePaid(row)}
          accessibilityRole="button"
          accessibilityLabel={`${t(isIncome ? 'payments.markReceived' : 'payments.markPaid')}: ${row.name}`}
          style={({ pressed }) => [
            styles.payButton,
            { borderColor: theme.border },
            pressed && { backgroundColor: theme.backgroundSelected },
          ]}
        >
          <SymbolView
            name={{ ios: 'checkmark', android: 'check', web: 'check' }}
            size={16}
            tintColor={theme.text}
          />
          <ThemedText type="small">
            {t(isIncome ? 'payments.markReceived' : 'payments.markPaid')}
          </ThemedText>
        </Pressable>
      )}

      <PaymentRowMenu
        row={row}
        items={menuItems}
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
      />
    </View>
  );
}

// The round control on a group member's row (panel-v4 `.chk`/`.dot`): empty
// = pending (tap to pay), green ✓ = paid (tap to undo), dashed ▶ = skipped
// (tap to reactivate). The icon, not just the color, tells them apart.
const ON_SUCCESS = '#173404';

function MemberControl({
  state,
  accessibilityLabel,
  onPress,
}: {
  state: 'open' | 'paid' | 'skipped';
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={styles.memberHit}
    >
      <View
        style={[
          styles.memberDot,
          { borderColor: theme.textSecondary },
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

// "Overdue by 15 days" / "Due today" / "In 6 days · 25 sep". The icon and
// the wording carry the state; the color only reinforces it (RN-PAN-F4).
export function DueLine({ date, status }: { date: Date; status: DueStatus }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();

  const text =
    status.kind === 'overdue'
      ? t('payments.due.overdue', { count: status.days })
      : status.kind === 'today'
        ? t('payments.due.today')
        : t('payments.due.upcoming', {
            count: status.days,
            date: formatDayMonth(date, i18n.language),
          });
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
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  name: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.half,
  },
  // No flexWrap: the name's own Text wraps inside the row, so the ↻ stays
  // beside the name instead of dropping onto a line of its own.
  nameRow: {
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
  // 44px targets (a11y checklist) — the negative margin pulls the glyph back
  // to the card's edge so the larger hit area doesn't push the layout.
  kebab: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    marginRight: -Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: MinTouchTarget / 2,
  },
  settledControl: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    marginLeft: -Spacing.two,
    marginVertical: -Spacing.one,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: MinTouchTarget / 2,
  },
  memberHit: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    marginLeft: -Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    minHeight: MinTouchTarget,
    marginTop: Spacing.two,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
  },
});
