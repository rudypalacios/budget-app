import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { formatCurrency } from '@/lib/format-currency';

export type SuggestedBudgetTilesProps = {
  suggested: number | null;
  currentBudget: number;
  defaultCurrency: string;
};

// Within this share of the suggestion, the budget counts as "in line" —
// being a few quetzales off isn't worth a red warning.
const IN_LINE_TOLERANCE = 0.02;

// The chart's answer in two figures (historial-v3): what a month really
// costs (the suggested budget) and the budget set today, with the gap
// between them — a budget below what you spend reads as a warning.
export function SuggestedBudgetTiles({
  suggested,
  currentBudget,
  defaultCurrency,
}: SuggestedBudgetTilesProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.row}>
      <Tile
        label={t('history.chart.suggested')}
        value={suggested === null ? '—' : formatCurrency(suggested, defaultCurrency)}
        note={t(suggested === null ? 'history.chart.noSuggestion' : 'history.chart.suggestedHint')}
      />
      <Tile
        label={t('history.chart.currentBudget')}
        value={
          currentBudget > 0
            ? formatCurrency(currentBudget, defaultCurrency)
            : t('history.chart.noBudget')
        }
        {...gapNote(suggested, currentBudget, defaultCurrency, t)}
      />
    </View>
  );
}

function gapNote(
  suggested: number | null,
  currentBudget: number,
  defaultCurrency: string,
  t: (key: string, options?: Record<string, string>) => string,
): { note?: string; noteColor?: 'danger' | 'success' | 'textSecondary' } {
  if (suggested === null || currentBudget <= 0) return {};
  const gap = suggested - currentBudget;
  if (Math.abs(gap) <= suggested * IN_LINE_TOLERANCE) {
    return { note: t('history.chart.gapEven'), noteColor: 'textSecondary' };
  }
  const amount = formatCurrency(Math.abs(gap), defaultCurrency);
  return gap > 0
    ? { note: t('history.chart.gapUnder', { amount }), noteColor: 'danger' }
    : { note: t('history.chart.gapOver', { amount }), noteColor: 'success' };
}

function Tile({
  label,
  value,
  note,
  noteColor = 'textSecondary',
}: {
  label: string;
  value: string;
  note?: string;
  noteColor?: 'danger' | 'success' | 'textSecondary';
}) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={[label, value, note].filter(Boolean).join(', ')}
      style={[styles.tile, { backgroundColor: theme.backgroundSelected }]}
    >
      <ThemedText type="caption" style={styles.label}>
        {label}
      </ThemedText>
      <ThemedText type="smallBold" style={styles.value}>
        {value}
      </ThemedText>
      {note !== undefined && (
        <ThemedText type="caption" themeColor={noteColor} style={styles.label}>
          {note}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  tile: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  label: {
    fontSize: 12,
  },
  value: {
    fontSize: 18,
    lineHeight: 26,
  },
});
