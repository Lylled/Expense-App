import type { ChartSpec } from '@/lib/chat-assistant';
import { formatNumber } from '@/lib/number-format';

// Helpers for ChartView (the AI assistant's charts) - pure, so they can be
// tested without rendering SVG.

/** The values to draw. Spending is never negative: a negative (or
 * non-numeric) value from the model is drawn as zero rather than as its
 * absolute value, which would show -50 as a 50 bar. */
export function chartValues(values: number[]): number[] {
  return values.map((value) => (Number.isFinite(value) && value > 0 ? value : 0));
}

export type PieSlice = { index: number; start: number; end: number; isFullCircle: boolean };

/** Pie slices for the values, clockwise from 12 o'clock. Zero values get no
 * slice: a lone non-zero one among zeros would otherwise be a 360° arc,
 * whose start and end coincide - and an arc between two equal points draws
 * nothing. A full circle is flagged for drawing as a circle instead. */
export function pieSlices(values: number[]): PieSlice[] {
  const drawn = chartValues(values);
  const total = drawn.reduce((sum, value) => sum + value, 0);
  if (total === 0) return [];
  const nonZero = drawn.map((value, index) => ({ value, index })).filter(({ value }) => value > 0);
  return nonZero.reduce<PieSlice[]>((slices, { value, index }) => {
    const start = slices.length ? slices[slices.length - 1].end : -Math.PI / 2;
    const end = start + (value / total) * Math.PI * 2;
    return [...slices, { index, start, end, isFullCircle: nonZero.length === 1 }];
  }, []);
}

/** What a screen reader says for a chart: its title and every value. */
export function describeChart(spec: ChartSpec): string {
  const values = chartValues(spec.values);
  const points = spec.labels.map((label, i) => `${label} ${formatNumber(values[i] ?? 0, 2)}`).join(', ');
  return `Kuvaaja: ${spec.title}. ${points}.`;
}
