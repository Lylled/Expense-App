import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { Spacing } from '@/constants/theme';
import type { ChartSpec } from '@/lib/chat-assistant';

const CHART_HEIGHT = 180;
// Same blue as the Koosteet budget bars for the primary series; the rest
// only matter for a pie chart's multiple slices.
const CHART_PALETTE = ['#208AEF', '#D64545', '#2FAE60', '#E0A52E', '#8E5AC8', '#2E9BA6'];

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
  const labelAreaHeight = 20;
  const plotHeight = CHART_HEIGHT - labelAreaHeight;
  const maxValue = Math.max(...spec.values.map((v) => Math.abs(v)), 1);
  const slotWidth = width / spec.values.length;

  const points = spec.values.map((value, i) => ({
    x: slotWidth * i + slotWidth / 2,
    y: plotHeight - (Math.abs(value) / maxValue) * (plotHeight - 10),
  }));

  return (
    <Svg width={width} height={CHART_HEIGHT} viewBox={`0 0 ${width} ${CHART_HEIGHT}`}>
      <Line x1={0} y1={plotHeight} x2={width} y2={plotHeight} stroke={secondaryTextColor} strokeOpacity={0.3} />

      {spec.type === 'bar' &&
        spec.values.map((value, i) => {
          const barWidth = slotWidth * 0.6;
          const barHeight = (Math.abs(value) / maxValue) * (plotHeight - 10);
          return (
            <Rect
              key={i}
              x={slotWidth * i + (slotWidth - barWidth) / 2}
              y={plotHeight - barHeight}
              width={barWidth}
              height={Math.max(barHeight, 1)}
              rx={4}
              fill={CHART_PALETTE[0]}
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
            stroke={CHART_PALETTE[0]}
            strokeWidth={2}
          />
        ))}
      {spec.type === 'line' &&
        points.map((point, i) => <Circle key={i} cx={point.x} cy={point.y} r={3} fill={CHART_PALETTE[0]} />)}

      {spec.labels.map((label, i) => (
        <SvgText
          key={label + i}
          x={slotWidth * i + slotWidth / 2}
          y={CHART_HEIGHT - 4}
          fontSize={11}
          fill={secondaryTextColor}
          textAnchor="middle">
          {label.length > 8 ? `${label.slice(0, 7)}…` : label}
        </SvgText>
      ))}
    </Svg>
  );
}

function PieChart({ spec, width, textColor }: { spec: ChartSpec; width: number; textColor: string }) {
  const size = Math.min(width, CHART_HEIGHT);
  const radius = size / 2 - 4;
  const cx = size / 2;
  const cy = size / 2;
  const total = spec.values.reduce((sum, v) => sum + Math.abs(v), 0) || 1;

  // Each slice's start angle is the previous slice's end angle - built as an
  // array up front (rather than mutating a running total while mapping) so
  // nothing here reassigns a render-scope variable.
  const sliceAngles = spec.values.reduce<{ start: number; end: number }[]>((angles, value) => {
    const start = angles.length ? angles[angles.length - 1].end : -Math.PI / 2;
    const end = start + (Math.abs(value) / total) * Math.PI * 2;
    return [...angles, { start, end }];
  }, []);
  const slices = spec.values.map((value, i) => ({
    path: describeArcPath(cx, cy, radius, sliceAngles[i].start, sliceAngles[i].end),
    color: CHART_PALETTE[i % CHART_PALETTE.length],
  }));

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
            <View style={[styles.pieLegendDot, { backgroundColor: CHART_PALETTE[i % CHART_PALETTE.length] }]} />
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
  title: { fontWeight: '600', fontSize: 15 },
  pieRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  pieLegend: { flex: 1, gap: Spacing.one },
  pieLegendRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  pieLegendDot: { width: 10, height: 10, borderRadius: 5 },
  pieLegendLabel: { flexShrink: 1 },
});
