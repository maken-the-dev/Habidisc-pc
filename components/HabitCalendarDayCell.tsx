import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { HabitDayCalendarStatus, getHabitProgressColor } from '../utils/habitHelpers';

interface HabitCalendarDayCellProps {
  status: HabitDayCalendarStatus;
  progress: number;
  size?: number;
  fill?: boolean;
  isToday?: boolean;
  completeColor?: string;
}

export function HabitCalendarDayCell({
  status,
  progress,
  size = 24,
  fill = false,
  isToday = false,
  completeColor,
}: HabitCalendarDayCellProps) {
  const { theme } = useAppTheme();
  const [fillSize, setFillSize] = useState(0);

  const onFillLayout = (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.width;
    if (next > 0) setFillSize(next);
  };

  const resolvedSize = fill ? fillSize || size : size;
  const iconSize = Math.max(8, Math.floor(resolvedSize * 0.52));
  const borderRadius = fill ? 3 : Math.max(2, size * 0.15);
  const doneColor = completeColor ?? theme.colors.primary;

  const baseStyle = [
    styles.day,
    fill ? styles.dayFill : { width: size, height: size },
    { borderRadius, borderColor: theme.colors.border },
    status === 'inactive' && { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border },
    status === 'undone' && { backgroundColor: theme.colors.border, borderColor: theme.colors.textMuted },
    status === 'partial' && { backgroundColor: getHabitProgressColor(progress) },
    status === 'complete' && { backgroundColor: doneColor, borderColor: doneColor },
    isToday && { borderWidth: 2, borderColor: theme.colors.text },
  ];

  const content = (() => {
    if (status === 'undone') {
      return <Ionicons name="close" size={iconSize} color={theme.colors.textMuted} />;
    }
    if (status === 'complete') {
      return <Ionicons name="checkmark" size={iconSize} color="#ffffff" />;
    }
    return null;
  })();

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
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayFill: {
    width: '100%',
    height: '100%',
  },
});
