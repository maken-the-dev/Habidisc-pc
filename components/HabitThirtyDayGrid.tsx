import React from 'react';
import { StyleSheet, View } from 'react-native';
import { getGridCellSize, useContainerWidth } from '../hooks/useContainerWidth';
import { HabitDayCalendarStatus } from '../utils/habitHelpers';
import { HabitCalendarDayCell } from './HabitCalendarDayCell';

const COLUMNS = 7;
const GRID_GAP = 4;

interface DayEntry {
  status: HabitDayCalendarStatus;
  progress: number;
}

interface HabitThirtyDayGridProps {
  days: DayEntry[];
  completeColor?: string;
}

export function HabitThirtyDayGrid({ days, completeColor }: HabitThirtyDayGridProps) {
  const { width, onLayout } = useContainerWidth();
  const cellSize = getGridCellSize(width, COLUMNS, GRID_GAP);

  return (
    <View style={styles.container} onLayout={onLayout}>
      <View style={[styles.grid, { gap: GRID_GAP }]}>
        {days.map((day, index) => (
          <HabitCalendarDayCell
            key={index}
            status={day.status}
            progress={day.progress}
            size={cellSize > 0 ? cellSize : 20}
            completeColor={completeColor}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignSelf: 'stretch',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: '100%',
  },
});
