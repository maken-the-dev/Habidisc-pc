import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { ScrollView as ChipScroll } from 'react-native-gesture-handler';
import Animated, { FadeIn } from 'react-native-reanimated';
import { getDateString, parseLocalDateString } from '../utils/habitHelpers';
import { CustomTimeResult, TodoCustomTime } from './TodoCustomTime';

const COLORS = ['#E2A423', '#54775b', '#4f73c6', '#c9802a', '#cb4940', '#9a52c5', '#3b929f'];

export type TodoDraft = {
  name: string;
  color: string;
  flagged: boolean;
  dueDate?: string;
  time?: string;
  scheduleDays: number[];
  repeat: 'once' | 'weekly';
  reminder: boolean;
  soundAlert: boolean;
  description?: string;
};

function DayMark({ day }: { day: number }) {
  return (
    <View style={styles.dayIcon}>
      <MaterialCommunityIcons name="calendar-blank-outline" size={22} color="#1A1A1A" />
      <Text style={styles.dayNum}>{day}</Text>
    </View>
  );
}

function shiftDate(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return getDateString(date);
}

type When = 'none' | 'today' | 'tomorrow' | 'custom';

function initialWhen(seed: TodoDraft | null | undefined, today: string, tomorrow: string): When {
  if (!seed?.dueDate) return 'none';
  if (seed.repeat === 'weekly' || seed.time) return 'custom';
  if (seed.dueDate === today) return 'today';
  if (seed.dueDate === tomorrow) return 'tomorrow';
  return 'custom';
}

export function TodoComposer({
  seed,
  onClose,
  onDone,
  onLockPager,
}: {
  seed?: TodoDraft | null;
  onClose: () => void;
  onDone: (draft: TodoDraft) => void;
  onLockPager?: (locked: boolean) => void;
}) {
  const today = shiftDate(0);
  const tomorrow = shiftDate(1);
  const todayDay = parseLocalDateString(today).getDate();
  const tomorrowDay = parseLocalDateString(tomorrow).getDate();
  const { width } = useWindowDimensions();
  const tight = width < 390;
  const [name, setName] = useState(seed?.name ?? '');
  const [color, setColor] = useState(seed?.color ?? COLORS[0]);
  const [flagged, setFlagged] = useState(seed?.flagged ?? false);
  const [when, setWhen] = useState<When>(initialWhen(seed, today, tomorrow));
  const [datesOpen, setDatesOpen] = useState(initialWhen(seed, today, tomorrow) !== 'none');
  const [customOpen, setCustomOpen] = useState(false);
  const [custom, setCustom] = useState<CustomTimeResult>({
    dueDate: seed?.dueDate && seed.dueDate !== today && seed.dueDate !== tomorrow ? seed.dueDate : today,
    time: seed?.time || '09:00',
    repeat: seed?.repeat ?? 'once',
    reminder: seed?.reminder ?? true,
    soundAlert: seed?.soundAlert ?? false,
  });

  const dueDate = when === 'today' ? today : when === 'tomorrow' ? tomorrow : when === 'custom' ? custom.dueDate : undefined;
  const weekday = parseLocalDateString(dueDate || today).getDay();
  const ready = name.trim().length > 0;

  const finish = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      onClose();
      return;
    }
    onDone({
      name: trimmed,
      color,
      flagged,
      dueDate,
      time: when === 'custom' ? custom.time : undefined,
      scheduleDays: [weekday],
      repeat: when === 'custom' ? custom.repeat : 'once',
      reminder: when === 'custom' ? custom.reminder : false,
      soundAlert: when === 'custom' ? custom.soundAlert : false,
    });
  };

  return (
    <Animated.View entering={FadeIn.duration(220)} style={[styles.card, tight && styles.cardTight]}>
      <View style={styles.body}>
        <View style={styles.head}>
          <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Cancel">
            <Text style={styles.cancel}>Cancel</Text>
          </Pressable>
          <Pressable
            style={[styles.saveBadge, ready ? styles.saveBadgeOn : styles.saveBadgeOff]}
            onPress={finish}
            disabled={!ready}
            accessibilityRole="button"
            accessibilityLabel="Save"
          >
            <Text style={[styles.saveText, ready ? styles.saveTextOn : styles.saveTextOff]}>Save</Text>
          </Pressable>
        </View>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="To-do name"
          placeholderTextColor="#8A847A"
          style={[styles.input, tight && styles.inputTight]}
          autoFocus
          multiline
          textAlignVertical="top"
          blurOnSubmit={false}
          scrollEnabled
        />
      </View>
      {datesOpen ? (
        <View style={styles.dateRow}>
          <ChipScroll
            horizontal
            nestedScrollEnabled
            directionalLockEnabled
            showsHorizontalScrollIndicator={false}
            style={styles.dateScroll}
            contentContainerStyle={styles.dateBar}
            keyboardShouldPersistTaps="handled"
            onTouchStart={() => onLockPager?.(true)}
            onTouchEnd={() => onLockPager?.(false)}
            onTouchCancel={() => onLockPager?.(false)}
            onScrollEndDrag={() => onLockPager?.(false)}
          >
            <Pressable style={[styles.chip, when === 'today' && styles.chipOn]} onPress={() => setWhen(when === 'today' ? 'none' : 'today')} accessibilityLabel="Due today">
              <DayMark day={todayDay} />
              <Text style={styles.chipText} numberOfLines={1}>Today</Text>
            </Pressable>
            <Pressable style={[styles.chip, when === 'tomorrow' && styles.chipOn]} onPress={() => setWhen(when === 'tomorrow' ? 'none' : 'tomorrow')} accessibilityLabel="Due tomorrow">
              <DayMark day={tomorrowDay} />
              <Text style={styles.chipText} numberOfLines={1}>Tomorrow</Text>
            </Pressable>
            <Pressable style={[styles.chip, when === 'custom' && styles.chipOn]} onPress={() => setCustomOpen(true)} accessibilityLabel="Custom date">
              <Ionicons name="calendar-outline" size={18} color="#1A1A1A" />
              <Text style={styles.chipText} numberOfLines={1}>Custom</Text>
            </Pressable>
          </ChipScroll>
          <Pressable style={styles.chevron} onPress={() => setDatesOpen(false)} accessibilityLabel="Hide dates">
            <Ionicons name="chevron-back" size={16} color="#1A1A1A" />
          </Pressable>
        </View>
      ) : (
      <View style={styles.tools}>
        <Pressable onPress={() => setDatesOpen(true)} hitSlop={8} accessibilityLabel="Choose a date">
          <Ionicons name="calendar-outline" size={22} color={when === 'none' ? '#1A1A1A' : '#C6863A'} />
        </Pressable>
        <Pressable onPress={() => setFlagged((value) => !value)} hitSlop={8} accessibilityLabel={flagged ? 'Remove flag' : 'Flag'}>
          <Ionicons name={flagged ? 'flag' : 'flag-outline'} size={20} color={flagged ? '#D4534E' : '#1A1A1A'} />
        </Pressable>
        <Pressable
          onPress={() => setColor(COLORS[(COLORS.indexOf(color) + 1) % COLORS.length])}
          hitSlop={8}
          accessibilityLabel="Change color"
        >
          <View style={styles.swatchRing}>
            <View style={[styles.swatch, { backgroundColor: color }]} />
          </View>
        </Pressable>
      </View>
      )}
      <Modal visible={customOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setCustomOpen(false)}>
        <TodoCustomTime
          visible
          initial={custom}
          onClose={() => setCustomOpen(false)}
          onDone={(result) => {
            setCustom(result);
            setWhen('custom');
            setCustomOpen(false);
          }}
        />
      </Modal>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: '#FFFEF8',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    justifyContent: 'space-between',
  },
  cardTight: {
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  body: {
    flexGrow: 1,
    minHeight: 0,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 32,
    marginBottom: 12,
  },
  cancel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#5C6B60',
  },
  saveBadge: {
    minWidth: 58,
    height: 28,
    paddingHorizontal: 12,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBadgeOn: {
    backgroundColor: '#2D6A4F',
  },
  saveBadgeOff: {
    backgroundColor: '#E8F2E9',
  },
  saveText: {
    fontSize: 13,
    fontWeight: '700',
  },
  saveTextOn: {
    color: '#FFFEF8',
  },
  saveTextOff: {
    color: '#8A9A8E',
  },
  input: {
    minWidth: 0,
    minHeight: 72,
    maxHeight: 140,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '500',
    color: '#1B4332',
    paddingVertical: 0,
    paddingHorizontal: 0,
    ...(Platform.OS === 'web'
      ? ({
          outlineStyle: 'none',
          outlineWidth: 0,
          resize: 'none',
          userSelect: 'text',
        } as object)
      : { userSelect: 'text' }),
  },
  inputTight: {
    fontSize: 15,
  },
  dateRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateScroll: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  dateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 5,
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 17,
    backgroundColor: '#F7F4EC',
  },
  chipOn: {
    backgroundColor: '#E4E0D6',
  },
  chipText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1A1A1A',
    flexShrink: 0,
  },
  dayIcon: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNum: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 7,
    textAlign: 'center',
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '700',
    color: '#1A1A1A',
  },
  chevron: {
    width: 34,
    height: 34,
    borderRadius: 17,
    flexShrink: 0,
    backgroundColor: '#F7F4EC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 22,
  },
  swatchRing: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: '#7EB6C9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
});
