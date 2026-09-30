import { type Href, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatCurrency } from '@/lib/format-currency';
import type { EffectiveBudget } from '@/lib/history-chart';

export type SuggestedBudgetTilesProps = {
  suggested: number | null;
  budget: EffectiveBudget;
  defaultCurrency: string;
};

// Within this share of the suggestion, the budget counts as "in line" —
// being a few quetzales off isn't worth a red warning.
const IN_LINE_TOLERANCE = 0.02;

type NoteColor = 'danger' | 'success' | 'textSecondary';

// The chart's answer in two figures (historial-v3): what a month really
// costs (the suggested budget) and the budget — set plus estimated for
// categories without one — with the gap between them. When some categories
// are estimated, a hint below links to Categories to set them.
export function SuggestedBudgetTiles({
  suggested,
  budget,
  defaultCurrency,
}: SuggestedBudgetTilesProps) {
  const { t } = useTranslation();

  const breakdown =
    budget.estimated <= 0
      ? undefined
      : budget.fixed > 0
        ? t('history.chart.budgetBreakdown', {
            fixed: formatCurrency(budget.fixed, defaultCurrency),
            estimated: formatCurrency(budget.estimated, defaultCurrency),
          })
        : t('history.chart.budgetAllEstimated');

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Tile
          label={t('history.chart.suggested')}
          value={suggested === null ? '—' : formatCurrency(suggested, defaultCurrency)}
          notes={[
            {
              text: t(
                suggested === null ? 'history.chart.noSuggestion' : 'history.chart.suggestedHint',
              ),
            },
          ]}
        />
        <Tile
          label={t('history.chart.currentBudget')}
          value={
            budget.total > 0
              ? formatCurrency(budget.total, defaultCurrency)
              : t('history.chart.noBudget')
          }
          notes={[
            ...(breakdown ? [{ text: breakdown }] : []),
            ...gapNote(suggested, budget.total, defaultCurrency, t),
          ]}
        />
      </View>
      {budget.estimatedCategoryCount > 0 && (
        <EstimatedBudgetHint count={budget.estimatedCategoryCount} />
      )}
    </View>
  );
}

function gapNote(
  suggested: number | null,
  budgetTotal: number,
  defaultCurrency: string,
  t: (key: string, options?: Record<string, string>) => string,
): { text: string; color: NoteColor }[] {
  if (suggested === null || budgetTotal <= 0) return [];
  const gap = suggested - budgetTotal;
  if (Math.abs(gap) <= suggested * IN_LINE_TOLERANCE) {
    return [{ text: t('history.chart.gapEven'), color: 'textSecondary' }];
  }
  const amount = formatCurrency(Math.abs(gap), defaultCurrency);
  return gap > 0
    ? [{ text: t('history.chart.gapUnder', { amount }), color: 'danger' }]
    : [{ text: t('history.chart.gapOver', { amount }), color: 'success' }];
}

function Tile({
  label,
  value,
  notes,
}: {
  label: string;
  value: string;
  notes: { text: string; color?: NoteColor }[];
}) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={[label, value, ...notes.map((note) => note.text)].join(', ')}
      style={[styles.tile, { backgroundColor: theme.backgroundSelected }]}
    >
      <ThemedText type="caption" style={styles.small}>
        {label}
      </ThemedText>
      <ThemedText type="smallBold" style={styles.value}>
        {value}
      </ThemedText>
      {notes.map((note) => (
        <ThemedText
          key={note.text}
          type="caption"
          themeColor={note.color ?? 'textSecondary'}
          style={styles.small}
        >
          {note.text}
        </ThemedText>
      ))}
    </View>
  );
}

// Why part of the budget is estimated, and a way to fix that: setting a
// budget turns a category from "compared against its own average" into
// "compared against a goal".
function EstimatedBudgetHint({ count }: { count: number }) {
  const { t } = useTranslation();
  return (
    <View style={styles.hint}>
      <ThemedText type="caption" style={styles.small}>
        {t('history.chart.estimatedHint', { count })}
      </ThemedText>
      <Pressable
        onPress={() => router.push('/categories' as Href)}
        accessibilityRole="link"
        hitSlop={8}
        style={styles.link}
      >
        <ThemedText type="caption" themeColor="tint" style={[styles.small, styles.linkText]}>
          {t('history.chart.seeCategories')}
        </ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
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
  small: {
    fontSize: 12,
  },
  value: {
    fontSize: 18,
    lineHeight: 26,
  },
  hint: {
    paddingHorizontal: 2,
  },
  link: {
    alignSelf: 'flex-start',
    minHeight: MinTouchTarget,
    justifyContent: 'center',
  },
  linkText: {
    textDecorationLine: 'underline',
  },
});
