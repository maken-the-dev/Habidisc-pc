import React, { useState } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { HabitDayCalendarStatus, getHabitProgressColor } from '../utils/habitHelpers';

interface HabitCalendarDayCellProps {
  status: HabitDayCalendarStatus;
  progress: number;
  size?: number;
  fill?: boolean;
  isToday?: boolean;
  completeColor?: string;
  dayNumber?: number;
}

export function HabitCalendarDayCell({
  status,
  progress,
  size = 24,
  fill = false,
  isToday = false,
  completeColor,
  dayNumber,
}: HabitCalendarDayCellProps) {
  const { theme } = useAppTheme();
  const [fillSize, setFillSize] = useState(0);

  const onFillLayout = (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.width;
    if (next > 0) setFillSize(next);
  };

  const resolvedSize = fill ? fillSize || size : size;
  const showNumber = dayNumber != null;
  const numberSize = Math.max(10, Math.min(13, Math.floor(resolvedSize * 0.34)));
  const borderRadius = showNumber ? 4 : fill ? 3 : Math.max(2, size * 0.15);
  const doneColor = completeColor ?? theme.colors.primary;
  const isComplete = status === 'complete';
  const isPartial = status === 'partial';
  const isUndone = status === 'undone';
  const isInactive = status === 'inactive';

  const numberColor = isComplete
    ? '#ffffff'
    : isPartial
      ? theme.colors.text
      : isInactive
        ? theme.colors.textMuted
        : theme.colors.text;

  const baseStyle = [
    styles.day,
    fill ? styles.dayFill : { width: size, height: size },
    { borderRadius, borderColor: theme.colors.border },
    isInactive && { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border },
    isUndone && { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border },
    isPartial && { backgroundColor: getHabitProgressColor(progress), borderColor: 'transparent' },
    isComplete && { backgroundColor: doneColor, borderColor: doneColor },
    isToday && { borderWidth: 1.5, borderColor: theme.colors.text },
  ];

  const content = showNumber ? (
    <Text
      style={[
        styles.dayNumber,
        {
          fontSize: numberSize,
          color: numberColor,
          opacity: isInactive ? 0.55 : 1,
          fontWeight: isToday || isComplete ? '600' : '500',
        },
      ]}
    >
      {dayNumber}
    </Text>
  ) : isComplete ? (
    <View style={[styles.statusDot, { backgroundColor: '#ffffff' }]} />
  ) : isUndone ? (
    <View style={[styles.statusDot, { backgroundColor: theme.colors.textMuted }]} />
  ) : null;

  if (fill) {
    return (
      <View style={styles.fillWrap} onLayout={onFillLayout}>
        <View style={baseStyle}>{content}</View>
      </View>
    );
  }

  return <View style={baseStyle}>{content}</View>;
}

const styles = StyleSheet.create({
  fillWrap: {
    width: '100%',
    height: '100%',
  },
  day: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayFill: {
    width: '100%',
    height: '100%',
  },
  dayNumber: {
    textAlign: 'center',
    includeFontPadding: false,
  },
  statusDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
});
