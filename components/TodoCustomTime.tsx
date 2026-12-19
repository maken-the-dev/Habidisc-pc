import DateTimePicker from '@react-native-community/datetimepicker';
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDateString, parseLocalDateString } from '../utils/habitHelpers';

export type CustomTimeResult = {
  dueDate: string;
  time?: string;
  repeat: 'once' | 'weekly';
  reminder: boolean;
  soundAlert: boolean;
};

const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function monthLabel(date: Date) {
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function longLabel(dateStr: string) {
  return parseLocalDateString(dateStr).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function clockLabel(time?: string) {
  if (!time) return 'Select time';
  const [hours, minutes] = time.split(':').map(Number);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const hour = hours % 12 || 12;
  return `${hour}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

export function TodoCustomTime({
  visible,
  initial,
  onClose,
  onDone,
}: {
  visible: boolean;
  initial: CustomTimeResult;
  onClose: () => void;
  onDone: (result: CustomTimeResult) => void;
}) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(initial);
  const [cursor, setCursor] = useState(() => parseLocalDateString(initial.dueDate));
  const [showClock, setShowClock] = useState(false);

  const cells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1).getDay();
    const count = new Date(year, month + 1, 0).getDate();
    const days: Array<{ key: string; label: string; date?: string; muted?: boolean }> = [];
    const prevCount = new Date(year, month, 0).getDate();
    for (let index = 0; index < first; index += 1) {
      const day = prevCount - first + index + 1;
      days.push({ key: `p${day}`, label: String(day), muted: true });
    }
    for (let day = 1; day <= count; day += 1) {
      const date = getDateString(new Date(year, month, day));
      days.push({ key: date, label: String(day), date });
    }
    while (days.length % 7 !== 0) {
      const day = days.length - (first + count) + 1;
      days.push({ key: `n${day}`, label: String(day), muted: true });
    }
    return days;
  }, [cursor]);

  const shiftMonth = (amount: number) => {
    setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + amount, 1));
  };

  if (!visible) return null;

  return (
      <View style={[styles.screen, { paddingTop: Math.max(insets.top, 12) }]}>
        <View style={styles.bar}>
          <Pressable onPress={onClose} hitSlop={8}><Text style={styles.link}>Cancel</Text></Pressable>
          <Text style={styles.title}>Custom time</Text>
          <Pressable onPress={() => onDone(draft)} hitSlop={8}><Text style={styles.link}>Done</Text></Pressable>
        </View>

        <View style={styles.card}>
          <View style={styles.startRow}>
            <Text style={styles.rowLabel}>Start</Text>
            <View style={styles.datePill}>
              <Text style={styles.datePillText}>{longLabel(draft.dueDate)}</Text>
            </View>
          </View>
          <View style={styles.monthRow}>
            <Pressable onPress={() => shiftMonth(-1)} hitSlop={8}><Text style={styles.chevron}>‹</Text></Pressable>
            <Text style={styles.month}>{monthLabel(cursor)}</Text>
            <Pressable onPress={() => shiftMonth(1)} hitSlop={8}><Text style={styles.chevron}>›</Text></Pressable>
          </View>
          <View style={styles.week}>
            {WEEK.map((day, index) => (
              <Text key={`${day}${index}`} style={styles.weekDay}>{day}</Text>
            ))}
          </View>
          <View style={styles.grid}>
            {cells.map((cell) => {
              const selected = cell.date === draft.dueDate;
              return (
                <Pressable
                  key={cell.key}
                  style={styles.dayCell}
                  disabled={!cell.date}
                  onPress={() => cell.date && setDraft((current) => ({ ...current, dueDate: cell.date! }))}
                >
                  <View style={[styles.dayBubble, selected && styles.dayBubbleOn]}>
                    <Text style={[styles.dayText, cell.muted && styles.dayMuted, selected && styles.dayTextOn]}>
                      {cell.label}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.card}>
          <Pressable style={styles.line} onPress={() => setShowClock(true)}>
            <Text style={styles.rowLabel}>When</Text>
            <Text style={styles.value}>{clockLabel(draft.time)}</Text>
          </Pressable>
          <View style={styles.hairline} />
          <View style={styles.line}>
            <Text style={styles.rowLabel}>Repeat</Text>
            <View style={styles.repeat}>
              {(['once', 'weekly'] as const).map((option) => (
                <Pressable key={option} onPress={() => setDraft((current) => ({ ...current, repeat: option }))}>
                  <Text style={[styles.value, draft.repeat === option && styles.valueOn]}>
                    {option === 'once' ? 'Once' : 'Weekly'}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <Pressable style={styles.line} onPress={() => setDraft((current) => ({ ...current, reminder: !current.reminder }))}>
            <Text style={styles.rowLabel}>Reminder</Text>
            <Text style={styles.value}>{draft.reminder ? `On day of to-do (${clockLabel(draft.time || '09:00')})` : 'Off'}</Text>
          </Pressable>
          <View style={styles.hairline} />
          <View style={styles.line}>
            <Text style={styles.rowLabel}>Sound alert</Text>
            <Switch
              value={draft.soundAlert}
              onValueChange={(soundAlert) => setDraft((current) => ({ ...current, soundAlert, reminder: soundAlert || current.reminder }))}
            />
          </View>
        </View>

        {showClock && (
          <DateTimePicker
            value={(() => {
              const next = new Date();
              const [hours, minutes] = (draft.time || '09:00').split(':').map(Number);
              next.setHours(hours, minutes, 0, 0);
              return next;
            })()}
            mode="time"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={(_event, date) => {
              if (Platform.OS !== 'ios') setShowClock(false);
              if (!date) return;
              const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
              setDraft((current) => ({ ...current, time, reminder: true }));
            }}
          />
        )}
      </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F4F1EA',
    paddingHorizontal: 16,
    gap: 12,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1A1A1A',
  },
  link: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2F6FED',
  },
  card: {
    backgroundColor: '#FFFEF8',
    borderRadius: 16,
    padding: 14,
  },
  startRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  datePill: {
    backgroundColor: '#2F6FED',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  datePillText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  monthRow: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  month: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1A1A1A',
  },
  chevron: {
    fontSize: 22,
    color: '#1A1A1A',
    paddingHorizontal: 8,
  },
  week: {
    flexDirection: 'row',
    marginTop: 12,
  },
  weekDay: {
    flex: 1,
    textAlign: 'center',
    color: '#8A8478',
    fontSize: 12,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 6,
  },
  dayCell: {
    width: `${100 / 7}%`,
    alignItems: 'center',
    paddingVertical: 4,
  },
  dayBubble: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayBubbleOn: {
    backgroundColor: '#2F6FED',
  },
  dayText: {
    fontSize: 14,
    color: '#1A1A1A',
    fontWeight: '500',
  },
  dayMuted: {
    color: '#C4BFB6',
  },
  dayTextOn: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  line: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1A1A1A',
  },
  value: {
    fontSize: 15,
    color: '#8A8478',
    fontWeight: '500',
  },
  valueOn: {
    color: '#2F6FED',
    fontWeight: '700',
  },
  repeat: {
    flexDirection: 'row',
    gap: 14,
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E6E0D4',
  },
});
