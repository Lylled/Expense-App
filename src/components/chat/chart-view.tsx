import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { ChartPalette, FontFamily, Spacing } from '@/constants/theme';
import { useThemePreference } from '@/hooks/use-theme-preference';
import type { ChartSpec } from '@/lib/chat-assistant';

const CHART_HEIGHT = 180;

type ChartViewProps = {
  spec: ChartSpec;
  textColor: string;
  secondaryTextColor: string;
};

/** Renders a bar/line/pie chart from a Claude-proposed spec (the
 * render_chart tool in the chat-assistant edge function). Measures its own
 * width on layout so the SVG can use real pixel coordinates 1:1 instead of
 * a scaled viewBox - simpler, and avoids text-size distortion. */
export function ChartView({ spec, textColor, secondaryTextColor }: ChartViewProps) {
  const [width, setWidth] = useState(0);
  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);

  return (
    <View style={styles.container}>
      <Text style={[styles.title, { color: textColor }]}>{spec.title}</Text>
      <View onLayout={onLayout} style={{ height: CHART_HEIGHT }}>
        {width > 0 &&
          (spec.type === 'pie' ? (
            <PieChart spec={spec} width={width} textColor={textColor} />
          ) : (
            <AxisChart spec={spec} width={width} secondaryTextColor={secondaryTextColor} />
          ))}
      </View>
    </View>
  );
}

/** Bar or line chart - both share the same x-axis-with-labels layout, only
 * the plotted shape differs. */
function AxisChart({
  spec,
  width,
  secondaryTextColor,
}: {
  spec: ChartSpec;
  width: number;
  secondaryTextColor: string;
}) {
  // The first series color is the theme's primary, same as Koosteet's bars.
  const palette = ChartPalette[useThemePreference().colorScheme];
  const labelAreaHeight = 20;
  const plotHeight = CHART_HEIGHT - labelAreaHeight;
  const maxValue = Math.max(...spec.values.map((v) => Math.abs(v)), 1);
  const slotWidth = width / spec.values.length;

  // Each value's plotted point - its y here doubles as a bar's top edge
  // (bar height is simply plotHeight - y) and as a line point, so both
  // chart types read off the same numbers instead of each re-deriving them.
  const points = spec.values.map((value, i) => ({
    x: slotWidth * i + slotWidth / 2,
    y: plotHeight - (Math.abs(value) / maxValue) * (plotHeight - 10),
  }));

  return (
    <Svg width={width} height={CHART_HEIGHT} viewBox={`0 0 ${width} ${CHART_HEIGHT}`}>
      <Line x1={0} y1={plotHeight} x2={width} y2={plotHeight} stroke={secondaryTextColor} strokeOpacity={0.3} />

      {spec.type === 'bar' &&
        points.map((point, i) => {
          const barWidth = slotWidth * 0.6;
          return (
            <Rect
              key={i}
              x={point.x - barWidth / 2}
              y={point.y}
              width={barWidth}
              height={Math.max(plotHeight - point.y, 1)}
              rx={4}
              fill={palette[0]}
            />
          );
        })}

      {spec.type === 'line' &&
        points.slice(1).map((point, i) => (
          <Line
            key={i}
            x1={points[i].x}
            y1={points[i].y}
            x2={point.x}
            y2={point.y}
            stroke={palette[0]}
            strokeWidth={2}
          />
        ))}
      {spec.type === 'line' &&
        points.map((point, i) => <Circle key={i} cx={point.x} cy={point.y} r={3} fill={palette[0]} />)}

      {points.map((point, i) => (
        <SvgText
          key={spec.labels[i] + i}
          x={point.x}
          y={CHART_HEIGHT - 4}
          fontSize={11}
          fontFamily={FontFamily.regular}
          fill={secondaryTextColor}
          textAnchor="middle">
          {spec.labels[i].length > 8 ? `${spec.labels[i].slice(0, 7)}…` : spec.labels[i]}
        </SvgText>
      ))}
    </Svg>
  );
}

function PieChart({ spec, width, textColor }: { spec: ChartSpec; width: number; textColor: string }) {
  const palette = ChartPalette[useThemePreference().colorScheme];
  const size = Math.min(width, CHART_HEIGHT);
  const radius = size / 2 - 4;
  const cx = size / 2;
  const cy = size / 2;
  const total = spec.values.reduce((sum, v) => sum + Math.abs(v), 0) || 1;

  // Each slice's start angle is the previous slice's end angle - built up
  // in one pass (rather than mutating a running total while mapping) so
  // nothing here reassigns a render-scope variable.
  const slices = spec.values.reduce<{ path: string; color: string; end: number }[]>((acc, value, i) => {
    const start = acc.length ? acc[acc.length - 1].end : -Math.PI / 2;
    const end = start + (Math.abs(value) / total) * Math.PI * 2;
    const path = describeArcPath(cx, cy, radius, start, end);
    return [...acc, { path, color: palette[i % palette.length], end }];
  }, []);

  return (
    <View style={styles.pieRow}>
      <Svg width={size} height={size}>
        {/* A single 360° slice collapses to a start===end point, which an
         * arc path can't draw - a plain circle is the correct shape for it
         * anyway. */}
        {slices.length === 1 ? (
          <Circle cx={cx} cy={cy} r={radius} fill={slices[0].color} />
        ) : (
          slices.map((slice, i) => <Path key={i} d={slice.path} fill={slice.color} />)
        )}
      </Svg>
      <View style={styles.pieLegend}>
        {spec.labels.map((label, i) => (
          <View key={label + i} style={styles.pieLegendRow}>
            <View style={[styles.pieLegendDot, { backgroundColor: palette[i % palette.length] }]} />
            <Text style={[styles.pieLegendLabel, { color: textColor }]} numberOfLines={1}>
              {label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function describeArcPath(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const start = { x: cx + r * Math.cos(startAngle), y: cy + r * Math.sin(startAngle) };
  const end = { x: cx + r * Math.cos(endAngle), y: cy + r * Math.sin(endAngle) };
  const largeArcFlag = endAngle - startAngle > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 1 ${end.x} ${end.y} Z`;
}

const styles = StyleSheet.create({
  container: { gap: Spacing.two },
  title: { fontFamily: FontFamily.semibold, fontSize: 15 },
  pieRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  pieLegend: { flex: 1, gap: Spacing.one },
  pieLegendRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  pieLegendDot: { width: 10, height: 10, borderRadius: 5 },
  pieLegendLabel: { flexShrink: 1, fontFamily: FontFamily.regular },
});
