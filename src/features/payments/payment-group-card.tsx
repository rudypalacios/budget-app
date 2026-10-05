import IconFolder from '@tabler/icons-react-native/IconFolder';
import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ExpandChevron } from '@/components/category-budget-card';
import { DueLine } from '@/components/payment-row-item';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { Divider } from '@/components/ui/divider';
import { MinTouchTarget, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatCurrency } from '@/lib/format-currency';
import { summarizeGroup, type GroupSummary } from '@/lib/payment-summary';
import type { PaymentRow } from '@/lib/payments-dashboard';
import type { GroupSection } from '@/lib/recurring-groups';

export type PaymentGroupCardProps = {
  section: GroupSection<PaymentRow>;
  expanded: boolean;
  onToggle: (groupId: string) => void;
  onOpenMenu: (groupId: string) => void;
  // Pays every member still pending (RN-PAN-B11).
  onPayAll: () => void;
  defaultCurrency: string;
  renderMember: (row: PaymentRow) => ReactNode;
};

// Panel redesign (fase 2, panel-v4 §9.1): a group's card — its total, how
// many members are paid, what is still due and when, and its members when
// open. A group holds no state of its own, so every figure comes from
// summarizeGroup over its members.
export function PaymentGroupCard({
  section,
  expanded,
  onToggle,
  onOpenMenu,
  onPayAll,
  defaultCurrency,
  renderMember,
}: PaymentGroupCardProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const summary = summarizeGroup(section.members, new Date());
  const { isCompleted, isOverdue } = summary;

  // Earliest first, so what is due soonest (or already late) leads.
  const members = [...section.members].sort((a, b) => a.date.getTime() - b.date.getTime());

  const circle = isCompleted
    ? { background: 'transparent', glyph: theme.textSecondary }
    : isOverdue
      ? { background: theme.dangerSurface, glyph: theme.danger }
      : { background: theme.tintSurface, glyph: theme.tint };

  return (
    <Card style={[styles.card, isCompleted && styles.completed]}>
      <View style={styles.headerRow}>
        {/* The expand button and the ⋮ are siblings, so tapping ⋮ never
            toggles the group. */}
        <Pressable
          onPress={() => onToggle(section.groupId)}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={t(expanded ? 'payments.hideGroup' : 'payments.showGroup', {
            name: section.name,
          })}
          style={styles.header}
        >
          <View style={[styles.circle, { backgroundColor: circle.background }]}>
            {isCompleted ? (
              <SymbolView
                name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                size={20}
                tintColor={circle.glyph}
              />
            ) : (
              <IconFolder size={18} color={circle.glyph} strokeWidth={2} />
            )}
          </View>

          {/* Same two-row grid as a payment row: name, total and chevron on the
              first row, pinned to the top so they line up; the status line
              under them spans the full width. */}
          <View style={styles.body}>
            <View style={styles.topLine}>
              <ThemedText
                type="smallBold"
                themeColor={isCompleted ? 'textSecondary' : 'text'}
                style={[styles.nameText, isCompleted && styles.regularWeight]}
              >
                {section.name}
              </ThemedText>
              <ThemedText
                type="smallBold"
                themeColor={isCompleted ? 'textSecondary' : 'text'}
                style={isCompleted && styles.regularWeight}
              >
                {`−${formatCurrency(summary.total, defaultCurrency)}`}
              </ThemedText>
              <ExpandChevron expanded={expanded} color={theme.textSecondary} />
            </View>
            {!isCompleted && <GroupStatusLine summary={summary} />}
          </View>
        </Pressable>

        <Pressable
          onPress={() => onOpenMenu(section.groupId)}
          accessibilityRole="button"
          accessibilityLabel={t('payments.groupActions', { name: section.name })}
          style={styles.kebab}
        >
          <SymbolView
            name={{ ios: 'ellipsis', android: 'more_vert', web: 'more_vert' }}
            size={20}
            tintColor={theme.textSecondary}
          />
        </Pressable>
      </View>

      {summary.progressPercent !== null && (
        <View
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: summary.progressPercent }}
          style={[styles.track, { backgroundColor: theme.backgroundSelected }]}
        >
          <View
            style={[
              styles.fill,
              { width: `${summary.progressPercent}%`, backgroundColor: theme.successFill },
            ]}
          />
        </View>
      )}
      <ProgressText
        summary={summary}
        left={
          summary.progressPercent !== null
            ? t('payments.groupLeft', { amount: formatCurrency(summary.pending, defaultCurrency) })
            : null
        }
      />

      {expanded &&
        members.map((member) => (
          <View key={member.id}>
            <Divider style={styles.divider} />
            {renderMember(member)}
          </View>
        ))}

      {/* A text link at the foot, not a wide button above the members: paying
          the rest is occasional, reading the members is the point. */}
      {expanded && summary.openCount > 0 && (
        <>
          <Divider style={styles.divider} />
          <Pressable
            onPress={onPayAll}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.payAll,
              pressed && { backgroundColor: theme.backgroundSelected },
            ]}
          >
            <SymbolView
              name={{ ios: 'checkmark.circle', android: 'done_all', web: 'done_all' }}
              size={16}
              tintColor={theme.tint}
            />
            <ThemedText type="smallBold" themeColor="tint">
              {summary.openCount === summary.countedMembers
                ? t('payments.groupPayAll')
                : summary.openCount === 1
                  ? t('payments.groupPayRest')
                  : t('payments.groupPayN', { count: summary.openCount })}
            </ThemedText>
          </Pressable>
        </>
      )}
    </Card>
  );
}

// "3 of 4 paid · 1 skipped · 1,000 left" — M leaves out the skipped ones,
// which are counted on their own.
function ProgressText({ summary, left }: { summary: GroupSummary; left: string | null }) {
  const { t } = useTranslation();
  const paid = t('payments.groupProgress', {
    paid: summary.paidCount,
    total: summary.countedMembers,
  });
  const parts = [
    paid,
    ...(summary.skippedCount > 0
      ? [t('payments.groupSkipped', { count: summary.skippedCount })]
      : []),
    ...(left !== null ? [left] : []),
  ];
  return <ThemedText type="caption">{parts.join(' · ')}</ThemedText>;
}

// RN-PAN-F5: the nearest date worded like a loose row's, or — with several
// dates and something already late or due today — a count per state.
function GroupStatusLine({ summary }: { summary: GroupSummary }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { status } = summary;
  if (status === null) return null;
  if (status.kind === 'nearest') return <DueLine status={status.status} date={status.date} />;

  return (
    <View style={styles.statusLine}>
      {status.overdue > 0 && (
        <View style={styles.statusPart}>
          <SymbolView
            name={{ ios: 'exclamationmark.circle', android: 'error', web: 'error' }}
            size={14}
            tintColor={theme.danger}
          />
          <ThemedText type="caption" style={{ color: theme.danger }}>
            {t('payments.groupOverdueCount', { count: status.overdue })}
          </ThemedText>
        </View>
      )}
      {status.today > 0 && (
        <ThemedText type="caption" style={{ color: theme.warning }}>
          {t('payments.groupTodayCount', { count: status.today })}
        </ThemedText>
      )}
      {status.upcoming > 0 && (
        <ThemedText type="caption">
          {t('payments.groupUpcomingCount', { count: status.upcoming })}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.two,
    paddingVertical: Spacing.three - Spacing.half * 2,
  },
  completed: {
    backgroundColor: 'transparent',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  header: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  circle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.half,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  nameText: {
    flex: 1,
    minWidth: 0,
  },
  regularWeight: {
    fontWeight: 400,
  },
  // 44px target; the negative margin keeps the glyph at the card's edge.
  kebab: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    marginRight: -Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: {
    height: 6,
    borderRadius: 3,
  },
  fill: {
    height: 6,
    borderRadius: 3,
  },
  payAll: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    minHeight: MinTouchTarget,
  },
  divider: {
    marginVertical: Spacing.one,
  },
  statusLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  statusPart: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
});
