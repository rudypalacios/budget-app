import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { G, Line, Path, Rect, Svg, Text as SvgText } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { formatCurrency } from '@/lib/format-currency';
import { formatMonthAbbreviation, formatMonthYear } from '@/lib/format-date';
import type { ChartMonth } from '@/lib/history-chart';

export type IncomeExpenseChartProps = {
  months: ChartMonth[];
  suggested: number | null;
  defaultCurrency: string;
  selectedIndex: number;
  onSelect: (index: number) => void;
};

// Drawing box from the historial-v3 chart mockup. The SVG scales with the
// card's width through viewBox (text included), so it matches the mockup at
// any width without measuring the layout. RIGHT leaves room for the
// suggested line's label; BOTTOM is the band the month buttons sit in.
const WIDTH = 340;
const HEIGHT = 170;
const LEFT = 30;
const RIGHT = 34;
const TOP = 8;
const BOTTOM = 20;
const INNER_WIDTH = WIDTH - LEFT - RIGHT;
const INNER_HEIGHT = HEIGHT - TOP - BOTTOM;
const MAX_BAR_WIDTH = 12;
const BAR_GAP = 2;
const BAR_RADIUS = 3;
// Axis top rounds up to a multiple of this, so ticks read "15k / 30k".
const TICK_STEP = 5000;

// On web an SVG <text> doesn't inherit the app font and falls back to the
// browser's serif; an SVG font-family attribute can't read global.css's
// --font-display variable either, so its stack is repeated here. Native
// SVG text already uses the system font.
const LABEL_FONT = Platform.select({
  web: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
});

// "18k" / "450" — axis ticks and the suggested line's label; exact amounts
// are in the month detail and the info sheet's table.
function formatTick(value: number): string {
  if (value < 1000) return String(Math.round(value));
  const thousands = value / 1000;
  return `${Number.isInteger(thousands) ? thousands : thousands.toFixed(1)}k`;
}

// A bar rounded at the top and square at the baseline.
function barPath(x: number, top: number, bottom: number, width: number): string {
  const height = Math.max(bottom - top, 1);
  const radius = Math.min(BAR_RADIUS, height, width / 2);
  const y = bottom - height;
  return [
    `M${x},${bottom}`,
    `V${y + radius}`,
    `Q${x},${y} ${x + radius},${y}`,
    `H${x + width - radius}`,
    `Q${x + width},${y} ${x + width},${y + radius}`,
    `V${bottom}`,
    'Z',
  ].join(' ');
}

// History chart (FR-7, historial-v3 mockup): per month, income and expense
// bars side by side with a short mark at that month's budget, plus a dotted
// line across at the suggested budget. Each month is also a real button
// (drawn over its column) that selects it for the detail below — the SVG
// itself is a single image whose label summarizes every value.
export function IncomeExpenseChart({
  months,
  suggested,
  defaultCurrency,
  selectedIndex,
  onSelect,
}: IncomeExpenseChartProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();

  const highest = Math.max(
    ...months.flatMap((month) => [month.incomeTotal, month.expenseTotal, month.budget]),
    suggested ?? 0,
    1,
  );
  const top = Math.ceil((highest * 1.08) / TICK_STEP) * TICK_STEP;
  const toY = (value: number) => TOP + INNER_HEIGHT * (1 - value / top);
  const step = INNER_WIDTH / months.length;
  const barWidth = Math.min(MAX_BAR_WIDTH, (step * 0.62 - BAR_GAP) / 2);
  const groupWidth = barWidth * 2 + BAR_GAP;
  const baseline = toY(0);

  const summary = [
    t('history.chart.a11ySummary', {
      months: months
        .map((month) =>
          t('history.chart.a11yMonth', {
            month: formatMonthYear(month.monthStart, i18n.language),
            income: formatCurrency(month.incomeTotal, defaultCurrency),
            expenses: formatCurrency(month.expenseTotal, defaultCurrency),
            budget: formatCurrency(month.budget, defaultCurrency),
          }),
        )
        .join('; '),
    }),
    suggested !== null
      ? t('history.chart.a11ySuggested', { amount: formatCurrency(suggested, defaultCurrency) })
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <View>
      <View style={styles.canvas}>
        <View
          style={StyleSheet.absoluteFill}
          accessible
          accessibilityRole="image"
          accessibilityLabel={summary}
        >
          <Svg width="100%" height="100%" viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
            {/* The selected month's column, behind its bars (the buttons
                on top are transparent so they don't cover them). */}
            <Rect
              x={LEFT + step * selectedIndex + 1}
              y={TOP}
              width={step - 2}
              height={INNER_HEIGHT + BOTTOM}
              rx={6}
              fill={theme.backgroundSelected}
            />
            {[0, top / 2, top].map((value) => (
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

            {months.map((month, index) => {
              const groupX = LEFT + step * index + (step - groupWidth) / 2;
              // The current month is still in progress — drawn lighter so it
              // doesn't read as a finished, "cheap" month.
              const opacity = month.isCurrent ? 0.5 : 1;
              return (
                <G key={month.monthStart.getTime()}>
                  <Path
                    d={barPath(groupX, toY(month.incomeTotal), baseline, barWidth)}
                    fill={theme.chartIncome}
                    opacity={opacity}
                  />
                  <Path
                    d={barPath(
                      groupX + barWidth + BAR_GAP,
                      toY(month.expenseTotal),
                      baseline,
                      barWidth,
                    )}
                    fill={theme.chartExpense}
                    opacity={opacity}
                  />
                  {month.budget > 0 && (
                    <Line
                      x1={groupX - 3}
                      x2={groupX + groupWidth + 3}
                      y1={toY(month.budget)}
                      y2={toY(month.budget)}
                      stroke={theme.warning}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                    />
                  )}
                </G>
              );
            })}

            {suggested !== null && (
              <G>
                <Line
                  x1={LEFT}
                  x2={WIDTH - RIGHT}
                  y1={toY(suggested)}
                  y2={toY(suggested)}
                  stroke={theme.textSecondary}
                  strokeWidth={1.5}
                  strokeDasharray="2 3"
                />
                <SvgText
                  x={WIDTH - RIGHT + 3}
                  y={toY(suggested) + 3}
                  fontSize={9}
                  fontFamily={LABEL_FONT}
                  fill={theme.textSecondary}
                >
                  {formatTick(suggested)}
                </SvgText>
              </G>
            )}
          </Svg>
        </View>

        {/* One button per month over its column; the month's name sits in
            the bottom band, where an axis label would be. */}
        <View style={styles.columns} pointerEvents="box-none">
          {months.map((month, index) => {
            const isSelected = index === selectedIndex;
            const label = `${formatMonthAbbreviation(month.monthStart, i18n.language)}${
              month.isCurrent ? '*' : ''
            }`;
            return (
              <Pressable
                key={month.monthStart.getTime()}
                onPress={() => onSelect(index)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={t('history.chart.monthButton', {
                  month: formatMonthYear(month.monthStart, i18n.language),
                })}
                style={styles.column}
              >
                <ThemedText
                  type="caption"
                  themeColor={isSelected ? 'text' : 'textSecondary'}
                  style={[styles.monthLabel, isSelected && styles.monthLabelSelected]}
                >
                  {label}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.legend}>
        <LegendItem
          swatch={<View style={[styles.square, { backgroundColor: theme.chartIncome }]} />}
        >
          {t('history.chart.legend.income')}
        </LegendItem>
        <LegendItem
          swatch={<View style={[styles.square, { backgroundColor: theme.chartExpense }]} />}
        >
          {t('history.chart.legend.expenses')}
        </LegendItem>
        <LegendItem swatch={<View style={[styles.mark, { backgroundColor: theme.warning }]} />}>
          {t('history.chart.legend.budget')}
        </LegendItem>
        <LegendItem swatch={<View style={[styles.dotted, { borderColor: theme.textSecondary }]} />}>
          {t('history.chart.legend.suggested')}
        </LegendItem>
      </View>
    </View>
  );
}

function LegendItem({ swatch, children }: { swatch: ReactNode; children: string }) {
  return (
    <View style={styles.legendItem}>
      {swatch}
      <ThemedText type="caption" style={styles.legendText}>
        {children}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: {
    width: '100%',
    aspectRatio: WIDTH / HEIGHT,
  },
  // Same horizontal inset as the plot area, as a share of the width, so each
  // button lines up with its bars at any card width.
  columns: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
    paddingLeft: `${(LEFT / WIDTH) * 100}%`,
    paddingRight: `${(RIGHT / WIDTH) * 100}%`,
  },
  column: {
    flex: 1,
    marginHorizontal: 1,
    borderRadius: 6,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingBottom: 2,
  },
  monthLabel: {
    fontSize: 11,
    lineHeight: 16,
  },
  monthLabelSelected: {
    fontWeight: 600,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 14,
    rowGap: 4,
    marginTop: 6,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendText: {
    fontSize: 12,
  },
  square: {
    width: 10,
    height: 10,
    borderRadius: 2,
  },
  mark: {
    width: 14,
    height: 2.5,
    borderRadius: 2,
  },
  dotted: {
    width: 14,
    borderTopWidth: 1.5,
    borderStyle: 'dotted',
  },
});
