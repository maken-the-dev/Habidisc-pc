import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import type { Habit } from '../types/habit';
import { formatHabitTimeRange } from '../utils/habitHelpers';
import type { HabitOverlap } from '../utils/habitOverlaps';

export function OverlapReview({
  overlaps,
  onKeep,
  onMove,
  onDone,
}: {
  overlaps: HabitOverlap[];
  onKeep: (pair: HabitOverlap) => void;
  onMove: (habit: Habit) => void;
  onDone: () => void;
}) {
  const { theme } = useAppTheme();
  if (!overlaps.length) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onDone}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text style={[styles.title, { color: theme.colors.text }]}>Overlapping times</Text>
          <Text style={[styles.lead, { color: theme.colors.textMuted }]}>
            These habits share a time after linking. Keep both, or move one.
          </Text>
          <ScrollView style={styles.list} contentContainerStyle={{ gap: 12 }}>
            {overlaps.map((pair) => (
              <View key={`${pair.first.id}-${pair.second.id}`} style={[styles.row, { borderColor: theme.colors.border }]}>
                <Text style={[styles.names, { color: theme.colors.text }]}>
                  {pair.first.name}  ·  {formatHabitTimeRange(pair.first)}
                </Text>
                <Text style={[styles.names, { color: theme.colors.text }]}>
                  {pair.second.name}  ·  {formatHabitTimeRange(pair.second)}
                </Text>
                <View style={styles.actions}>
                  <TouchableOpacity onPress={() => onKeep(pair)} activeOpacity={0.7}>
                    <Text style={[styles.action, { color: theme.colors.textMuted }]}>Keep both</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => onMove(pair.second)} activeOpacity={0.7}>
                    <Text style={[styles.action, { color: theme.colors.primary }]}>Move {pair.second.name}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </ScrollView>
          <TouchableOpacity onPress={onDone} style={[styles.done, { backgroundColor: theme.colors.primary }]} activeOpacity={0.8}>
            <Text style={styles.doneText}>Done</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(27, 67, 50, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    borderWidth: 1,
    padding: 22,
    maxHeight: '80%',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
  },
  lead: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
  },
  list: {
    marginTop: 16,
  },
  row: {
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  names: {
    fontSize: 14,
    fontWeight: '600',
  },
  actions: {
    marginTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  action: {
    fontSize: 14,
    fontWeight: '700',
  },
  done: {
    marginTop: 16,
    alignItems: 'center',
    paddingVertical: 12,
  },
  doneText: {
    color: '#ffffff',
    fontWeight: '700',
  },
});
