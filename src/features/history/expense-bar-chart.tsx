import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';
import { G, Line, Rect, Svg, Text as SvgText } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { formatCurrency } from '@/lib/format-currency';
import { formatMonthAbbreviation } from '@/lib/format-date';
import type { MonthlyPoint } from '@/lib/history-chart';

export type ExpenseBarChartProps = {
  series: MonthlyPoint[];
  // Sum of today's category budgets; 0 hides the line (nothing budgeted).
  budget: number;
  defaultCurrency: string;
};

// Drawing box from historial-v2's chart(). The SVG scales to the card's
// width through viewBox — text included — so it looks the same as the
// prototype at any width without measuring the layout.
const WIDTH = 340;
const HEIGHT = 128;
const LEFT = 34;
const RIGHT = 6;
const TOP = 6;
const BOTTOM = 20;
const INNER_WIDTH = WIDTH - LEFT - RIGHT;
const INNER_HEIGHT = HEIGHT - TOP - BOTTOM;
const MAX_BAR_WIDTH = 28;

// On web an SVG <text> doesn't inherit the app font and falls back to the
// browser's serif; an SVG font-family attribute can't read global.css's
// --font-display variable either, so its stack is repeated here. Native
// SVG text already uses the system font.
const LABEL_FONT = Platform.select({
  web: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
});

// "9k" / "450" — y-axis ticks only; exact amounts are in the info sheet.
function formatTick(value: number): string {
  return value >= 1000 ? `${Math.round(value / 1000)}k` : String(Math.round(value));
}

// History chart (FR-7, Historial redesign §4): one bar per month of expenses
// paid, plus a dashed budget line. Replaces the Stage 5 LineChart, which
// only ever drew sample data. An SVG isn't readable by screen readers, so
// the whole chart is one image with a text summary as its label, and the
// info sheet carries the same numbers as a real table.
export function ExpenseBarChart({ series, budget, defaultCurrency }: ExpenseBarChartProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();

  const top = Math.max(...series.map((point) => point.expenseTotal), budget, 1) * 1.1;
  const toY = (value: number) => TOP + (INNER_HEIGHT * (top - value)) / top;
  const step = INNER_WIDTH / series.length;
  const barWidth = Math.min(MAX_BAR_WIDTH, step * 0.5);

  const monthLabel = (point: MonthlyPoint) =>
    `${formatMonthAbbreviation(point.monthStart, i18n.language)}${point.isCurrent ? '*' : ''}`;

  const summary = [
    t('history.chart.a11ySeries', {
      values: series
        .map(
          (point) => `${monthLabel(point)} ${formatCurrency(point.expenseTotal, defaultCurrency)}`,
        )
        .join('; '),
    }),
    budget > 0
      ? t('history.chart.a11yBudget', { amount: formatCurrency(budget, defaultCurrency) })
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <View>
      <View style={styles.canvas} accessible accessibilityRole="image" accessibilityLabel={summary}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
          {[0, top / 2].map((value) => (
            <G key={value}>
              <Line
                x1={LEFT}
                x2={WIDTH - RIGHT}
                y1={toY(value)}
                y2={toY(value)}
                stroke={theme.border}
                strokeWidth={1}
              />
              <SvgText
                x={LEFT - 4}
                y={toY(value) + 3}
                fontSize={10}
                fontFamily={LABEL_FONT}
                fill={theme.textSecondary}
                textAnchor="end"
              >
                {formatTick(value)}
              </SvgText>
            </G>
          ))}

          {series.map((point, index) => {
            const x = LEFT + step * index + (step - barWidth) / 2;
            const y = toY(point.expenseTotal);
            return (
              <G key={point.monthStart.getTime()}>
                <Rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={Math.max(toY(0) - y, 1)}
                  rx={3}
                  fill={theme.tint}
                  // The current month is still in progress — drawn lighter
                  // so it doesn't read as a finished, "low" month.
                  opacity={point.isCurrent ? 0.5 : 1}
                />
                <SvgText
                  x={x + barWidth / 2}
                  y={HEIGHT - 6}
                  fontSize={10}
                  fontFamily={LABEL_FONT}
                  fill={theme.textSecondary}
                  textAnchor="middle"
                >
                  {monthLabel(point)}
                </SvgText>
              </G>
            );
          })}

          {budget > 0 && (
            <Line
              x1={LEFT}
              x2={WIDTH - RIGHT}
              y1={toY(budget)}
              y2={toY(budget)}
              stroke={theme.warning}
              strokeWidth={2}
              strokeDasharray="6 4"
            />
          )}
        </Svg>
      </View>
      <ThemedText type="caption" style={styles.caption}>
        {t(budget > 0 ? 'history.chart.caption' : 'history.chart.captionNoBudget')}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: {
    width: '100%',
    aspectRatio: WIDTH / HEIGHT,
  },
  caption: {
    fontSize: 12,
    marginTop: 2,
  },
});
