import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

export type BucketHeaderProps = {
  title: string;
  // The section's pending total, already formatted in the default currency.
  total: string;
  count: number;
  // Overdue reads in the danger color; the rest stay neutral.
  tone?: 'danger' | 'default';
};

// A Panel section's header (v6 mockup): the name small on the left, and on
// the right the amount still to settle in large type with how many entries
// that is — so the figure that matters is the first thing read, ahead of the
// rows under it.
export function BucketHeader({ title, total, count, tone = 'default' }: BucketHeaderProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.row}>
      <ThemedText
        type="smallBold"
        themeColor={tone === 'danger' ? 'danger' : 'textSecondary'}
        style={styles.title}
      >
        {title}
      </ThemedText>
      <View style={styles.figure}>
        <ThemedText type="default" style={styles.total}>
          {total}
        </ThemedText>
        <ThemedText type="caption">{t('payments.summary.pendingCount', { count })}</ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingHorizontal: Spacing.one,
  },
  title: {
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  figure: {
    alignItems: 'flex-end',
  },
  total: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: 500,
    fontVariant: ['tabular-nums'],
  },
});
