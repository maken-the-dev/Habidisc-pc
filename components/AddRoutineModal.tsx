import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../contexts/ThemeContext';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import { RoutineCategory, RoutineDraft, RoutineEvent, RoutineGroupId } from '../types/routine';
import {
  CATEGORY_META,
  EVENT_COLORS,
  GROUP_META,
  WEEKDAY_LABELS,
  formatMinutes,
  minutesToDate,
} from '../utils/routineHelpers';

interface AddRoutineModalProps {
  visible: boolean;
  mode: 'create' | 'edit';
  draft: RoutineDraft | null;
  onClose: () => void;
  onSave: (draft: RoutineDraft) => void;
  onDelete?: () => void;
}

const CATEGORIES = Object.keys(CATEGORY_META) as RoutineCategory[];
const GROUPS: Array<RoutineGroupId | null> = [null, 'A', 'B', 'C'];

export function AddRoutineModal({
  visible,
  mode,
  draft,
  onClose,
  onSave,
  onDelete,
}: AddRoutineModalProps) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { sheetMaxHeight, height } = useDeviceLayout();
  const [form, setForm] = useState<RoutineDraft | null>(draft);
  const [picker, setPicker] = useState<'start' | 'end' | null>(null);

  useEffect(() => {
    if (visible) setForm(draft);
  }, [visible, draft]);

  if (!form) return null;

  const chrome = theme.colors.primary;
  const fieldStyle = {
    borderColor: theme.colors.dialogBorder,
    backgroundColor: theme.colors.surface,
    color: theme.colors.dialogInk,
  };

  const setField = <K extends keyof RoutineDraft>(key: K, value: RoutineDraft[K]) => {
    setForm(prev => (prev ? { ...prev, [key]: value } : prev));
  };

  const handleTimeChange = (which: 'start' | 'end', date?: Date) => {
    if (Platform.OS !== 'ios') setPicker(null);
    if (!date) return;
    const minutes = date.getHours() * 60 + date.getMinutes();
    if (which === 'start') {
      const end = Math.max(form.endMinutes, minutes + 30);
      setForm(prev => (prev ? { ...prev, startMinutes: minutes, endMinutes: end } : prev));
    } else {
      setForm(prev => (prev ? { ...prev, endMinutes: Math.max(minutes, prev.startMinutes + 15) } : prev));
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.colors.dialogBg,
              paddingBottom: Math.max(insets.bottom, 16),
              borderColor: theme.colors.dialogBorder,
              maxHeight: sheetMaxHeight,
            },
          ]}
        >
          <View style={[styles.header, { borderBottomColor: theme.colors.dialogBorder }]}>
            <Text style={[styles.title, { color: theme.colors.dialogInk }]}>
              {mode === 'edit' ? 'Edit Routine' : 'Add Routine'}
            </Text>
            <TouchableOpacity onPress={onClose} hitSlop={12}>
              <Ionicons name="close" size={22} color={theme.colors.dialogInk} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={[styles.body, { maxHeight: Math.round(height * 0.68) }]}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={[styles.label, { color: theme.colors.dialogInk }]}>Title</Text>
            <TextInput
              value={form.title}
              onChangeText={value => setField('title', value)}
              placeholder="Play Football"
              placeholderTextColor={theme.colors.dialogMuted}
              style={[styles.input, fieldStyle]}
            />

            <Text style={[styles.label, { color: theme.colors.dialogInk }]}>Category</Text>
            <View style={styles.wrapRow}>
              {CATEGORIES.map(category => {
                const meta = CATEGORY_META[category];
                const selected = form.category === category;
                return (
                  <TouchableOpacity
                    key={category}
                    onPress={() => {
                      setField('category', category);
                      setField('color', meta.color);
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected ? meta.bg : theme.colors.surface,
                        borderColor: selected ? meta.color : theme.colors.dialogBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: selected ? meta.color : theme.colors.dialogMuted }]}>
                      {meta.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, { color: theme.colors.dialogInk }]}>Day</Text>
            <View style={styles.wrapRow}>
              {WEEKDAY_LABELS.map((label, index) => {
                const selected = form.weekday === index;
                return (
                  <TouchableOpacity
                    key={label}
                    onPress={() => setField('weekday', index as RoutineDraft['weekday'])}
                    style={[
                      styles.dayChip,
                      {
                        backgroundColor: selected ? theme.colors.primarySoft : theme.colors.surface,
                        borderColor: selected ? chrome : theme.colors.dialogBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: selected ? chrome : theme.colors.dialogMuted }]}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.timeRow}>
              <View style={styles.timeHalf}>
                <Text style={[styles.label, { color: theme.colors.dialogInk }]}>Start</Text>
                <TouchableOpacity
                  style={[styles.timeButton, fieldStyle]}
                  onPress={() => setPicker('start')}
                >
                  <Ionicons name="time-outline" size={16} color={chrome} />
                  <Text style={[styles.timeText, { color: theme.colors.dialogInk }]}>
                    {formatMinutes(form.startMinutes)}
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={styles.timeHalf}>
                <Text style={[styles.label, { color: theme.colors.dialogInk }]}>End</Text>
                <TouchableOpacity
                  style={[styles.timeButton, fieldStyle]}
                  onPress={() => setPicker('end')}
                >
                  <Ionicons name="time-outline" size={16} color={chrome} />
                  <Text style={[styles.timeText, { color: theme.colors.dialogInk }]}>
                    {formatMinutes(form.endMinutes)}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {picker && (
              <DateTimePicker
                value={minutesToDate(picker === 'start' ? form.startMinutes : form.endMinutes)}
                mode="time"
                is24Hour
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={(_, date) => handleTimeChange(picker, date)}
              />
            )}

            <Text style={[styles.label, { color: theme.colors.dialogInk }]}>Group</Text>
            <View style={styles.wrapRow}>
              {GROUPS.map(group => {
                const selected = form.group === group;
                const color = group ? GROUP_META[group].color : theme.colors.dialogMuted;
                const label = group ? GROUP_META[group].label : 'None';
                return (
                  <TouchableOpacity
                    key={label}
                    onPress={() => setField('group', group)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected && group ? `${color}18` : theme.colors.surface,
                        borderColor: selected ? color : theme.colors.dialogBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: selected ? color : theme.colors.dialogMuted }]}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, { color: theme.colors.dialogInk }]}>Location</Text>
            <TextInput
              value={form.location}
              onChangeText={value => setField('location', value)}
              placeholder="University Ground"
              placeholderTextColor={theme.colors.dialogMuted}
              style={[styles.input, fieldStyle]}
            />

            <Text style={[styles.label, { color: theme.colors.dialogInk }]}>Color</Text>
            <View style={styles.wrapRow}>
              {EVENT_COLORS.map(color => (
                <TouchableOpacity
                  key={color}
                  onPress={() => setField('color', color)}
                  style={[
                    styles.swatch,
                    { backgroundColor: color, borderColor: form.color === color ? theme.colors.dialogInk : 'transparent' },
                  ]}
                />
              ))}
            </View>

            <Text style={[styles.label, { color: theme.colors.dialogInk }]}>Notes</Text>
            <TextInput
              value={form.notes}
              onChangeText={value => setField('notes', value)}
              placeholder="Optional notes"
              placeholderTextColor={theme.colors.dialogMuted}
              style={[styles.input, styles.notes, fieldStyle]}
              multiline
            />

            <Text style={[styles.label, { color: theme.colors.dialogInk }]}>Repeat</Text>
            <View style={styles.wrapRow}>
              {(['weekly', 'none'] as const).map(repeat => {
                const selected = form.repeat === repeat;
                return (
                  <TouchableOpacity
                    key={repeat}
                    onPress={() => setField('repeat', repeat)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected ? theme.colors.primarySoft : theme.colors.surface,
                        borderColor: selected ? chrome : theme.colors.dialogBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: selected ? chrome : theme.colors.dialogMuted }]}>
                      {repeat === 'weekly' ? 'Every week' : 'This week only'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            {mode === 'edit' && onDelete ? (
              <TouchableOpacity style={[styles.footerBtn, styles.deleteBtn]} onPress={onDelete}>
                <Text style={styles.deleteText}>Delete</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.footerBtn, { borderColor: theme.colors.dialogBorder }]}
                onPress={onClose}
              >
                <Text style={[styles.cancelText, { color: theme.colors.dialogMuted }]}>Cancel</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.footerBtn, styles.saveBtn, { backgroundColor: chrome }]}
              onPress={() => onSave(form)}
            >
              <Text style={styles.saveText}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function eventToDraft(event: RoutineEvent): RoutineDraft {
  return {
    title: event.title,
    category: event.category,
    weekday: event.weekday,
    startMinutes: event.startMinutes,
    endMinutes: event.endMinutes,
    group: event.group,
    location: event.location,
    color: event.color,
    notes: event.notes,
    repeat: event.repeat,
  };
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  sheet: {
    maxHeight: '92%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  body: {
    maxHeight: 520,
  },
  bodyContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
    marginTop: 12,
    letterSpacing: 0.3,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  notes: {
    minHeight: 64,
    textAlignVertical: 'top',
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  dayChip: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 6,
    minWidth: 40,
    alignItems: 'center',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  timeRow: {
    flexDirection: 'row',
    gap: 12,
  },
  timeHalf: {
    flex: 1,
  },
  timeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  timeText: {
    fontSize: 15,
    fontWeight: '600',
  },
  swatch: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  footerBtn: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  saveBtn: {
    borderWidth: 0,
  },
  deleteBtn: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FECACA',
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '600',
  },
  saveText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  deleteText: {
    color: '#B91C1C',
    fontSize: 15,
    fontWeight: '700',
  },
});
