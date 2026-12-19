import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import React, { useEffect, useMemo, useState } from 'react';
import {
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    Vibration,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import Svg, { Defs, Rect, Stop, LinearGradient as SvgLinearGradient } from 'react-native-svg';
import { DayOfWeekPicker } from './DayOfWeekPicker';
import { HabitColorPicker } from './HabitColorPicker';
import { ALL_WEEK_DAYS, getHabitScheduleDays, habitTimesOverlap } from '../utils/habitHelpers';
import { Habit } from '../types/habit';
import { AudioService } from '../utils/audioService';
import { useAppTheme } from '../contexts/ThemeContext';

interface SubTask {
  id: string;
  title: string;
}

interface CounterConfig {
  enabled: boolean;
  target: number;
  unit: string;
}

interface TimerConfig {
  enabled: boolean;
  duration: number;
  soundEnabled: boolean;
}

interface NotificationConfig {
  mode: 'alarm' | 'notification' | 'silent';
}

interface AddHabitDialogProps {
  visible: boolean;
  onClose: () => void;
  onAddHabit: (habit: {
    name: string;
    icon: keyof typeof Ionicons.glyphMap;
    color: string;
    time: string;
    endTime: string;
    location: string;
    frequency: string;
    scheduleDays: number[];
    description?: string;
    hasSubTasks: boolean;
    subTasks?: SubTask[];
    requireAllSubTasks: boolean;
    counterConfig?: CounterConfig;
    timerConfig?: TimerConfig;
    notificationConfig?: NotificationConfig;
    attachToHabitId?: string;
  }) => void;
  initialStartMinutes?: number;
  initialEndMinutes?: number;
  initialScheduleDays?: number[];
  existingHabits?: Habit[];
  editingHabit?: Habit | null;
}

type HabitIconName = keyof typeof Ionicons.glyphMap;

/** Each icon rises when the habit name matches one of its words. */
const HABIT_ICONS: { icon: HabitIconName; words: string[] }[] = [
  { icon: 'book', words: ['book', 'read', 'reading', 'novel', 'study', 'library', 'chapter', 'kindle'] },
  { icon: 'barbell', words: ['gym', 'workout', 'exercise', 'lift', 'lifting', 'weights', 'strength', 'barbell'] },
  { icon: 'water', words: ['water', 'drink', 'hydrate', 'hydration', 'sip'] },
  { icon: 'walk', words: ['walk', 'walking', 'steps', 'stroll', 'hike', 'hiking'] },
  { icon: 'leaf', words: ['meditate', 'meditation', 'mindful', 'mindfulness', 'plant', 'plants', 'garden', 'nature', 'yoga'] },
  { icon: 'paw', words: ['dog', 'dogs', 'cat', 'cats', 'pet', 'pets', 'puppy', 'kitten', 'walk dog', 'feed'] },
  { icon: 'fish', words: ['fish', 'fishing', 'aquarium', 'tank'] },
  { icon: 'restaurant', words: ['cook', 'cooking', 'eat', 'meal', 'meals', 'dinner', 'lunch', 'breakfast', 'food', 'recipe'] },
  { icon: 'bed', words: ['sleep', 'nap', 'rest', 'bed', 'bedtime'] },
  { icon: 'heart', words: ['love', 'gratitude', 'grateful', 'pray', 'prayer', 'health', 'self care', 'selfcare'] },
  { icon: 'journal', words: ['journal', 'diary', 'gratitude', 'reflect', 'reflection', 'notes'] },
  { icon: 'medkit', words: ['medicine', 'medication', 'vitamin', 'vitamins', 'pill', 'pills', 'doctor', 'health'] },
  { icon: 'fitness', words: ['fitness', 'exercise', 'workout', 'train', 'training', 'cardio'] },
  { icon: 'footsteps', words: ['run', 'running', 'jog', 'jogging', 'steps', 'sprint'] },
  { icon: 'bicycle', words: ['bike', 'biking', 'bicycle', 'cycle', 'cycling', 'ride'] },
  { icon: 'flower', words: ['flower', 'flowers', 'garden', 'plant', 'bloom'] },
  { icon: 'rose', words: ['rose', 'pray', 'prayer', 'romance'] },
  { icon: 'nutrition', words: ['nutrition', 'diet', 'healthy eating', 'calories', 'protein', 'vitamin', 'fruit', 'salad'] },
  { icon: 'cafe', words: ['coffee', 'cafe', 'tea', 'espresso', 'latte'] },
  { icon: 'pizza', words: ['pizza', 'fast food', 'cheat meal'] },
  { icon: 'egg', words: ['egg', 'eggs', 'breakfast', 'protein'] },
  { icon: 'ice-cream', words: ['dessert', 'ice cream', 'sweet', 'treat'] },
  { icon: 'bandage', words: ['bandage', 'injury', 'wound', 'first aid', 'recover', 'recovery'] },
  { icon: 'pulse', words: ['pulse', 'heart rate', 'cardio', 'blood pressure', 'health check'] },
  { icon: 'flask', words: ['lab', 'laboratory', 'science', 'chemistry', 'experiment', 'bio', 'biology'] },
  { icon: 'moon', words: ['sleep', 'night', 'moon', 'wind down', 'no screen'] },
  { icon: 'sunny', words: ['wake', 'wakeup', 'wake up', 'morning', 'sunrise', 'sun'] },
  { icon: 'alarm', words: ['wake', 'wakeup', 'wake up', 'alarm', 'morning'] },
  { icon: 'body', words: ['yoga', 'stretch', 'stretching', 'posture', 'pilates'] },
  { icon: 'glasses', words: ['read', 'reading', 'study', 'glasses'] },
  { icon: 'shirt', words: ['laundry', 'clothes', 'outfit', 'iron', 'wardrobe'] },
  { icon: 'brush', words: ['draw', 'drawing', 'paint', 'painting', 'art', 'sketch', 'skincare', 'brush teeth', 'teeth'] },
  { icon: 'musical-notes', words: ['music', 'guitar', 'piano', 'sing', 'singing', 'song', 'practice instrument', 'instrument'] },
  { icon: 'school', words: ['study', 'school', 'class', 'homework', 'learn', 'learning', 'lecture', 'college', 'university'] },
  { icon: 'pencil', words: ['write', 'writing', 'draw', 'sketch', 'homework', 'notes'] },
  { icon: 'reader', words: ['read', 'reading', 'study', 'article', 'paper'] },
  { icon: 'people', words: ['family', 'friends', 'call', 'social', 'meet', 'meeting', 'mom', 'dad'] },
  { icon: 'home', words: ['home', 'house', 'chores', 'clean', 'cleaning', 'tidy', 'laundry'] },
  { icon: 'sparkles', words: ['clean', 'cleaning', 'tidy', 'skincare', 'shower', 'brush teeth'] },
  { icon: 'flame', words: ['streak', 'focus', 'deep work', 'habit'] },
  { icon: 'cash', words: ['money', 'budget', 'save', 'saving', 'finance', 'cash', 'income'] },
  { icon: 'wallet', words: ['budget', 'wallet', 'spend', 'spending', 'expense', 'money', 'finance'] },
  { icon: 'cart', words: ['shop', 'shopping', 'groceries', 'grocery', 'errand', 'errands'] },
  { icon: 'happy', words: ['mood', 'happy', 'smile', 'gratitude', 'journal'] },
  { icon: 'bonfire', words: ['camp', 'camping', 'outside', 'outdoors'] },
  { icon: 'rainy', words: ['weather', 'rain', 'umbrella'] },
  { icon: 'boat', words: ['boat', 'sail', 'sailing', 'row', 'rowing'] },
  { icon: 'american-football', words: ['american football', 'nfl', 'touchdown'] },
  { icon: 'basketball', words: ['basketball', 'hoops', 'sport'] },
  { icon: 'football', words: ['soccer', 'football', 'sport'] },
  { icon: 'tennisball', words: ['tennis', 'sport'] },
  { icon: 'golf', words: ['golf', 'sport'] },
  { icon: 'code-slash', words: ['code', 'coding', 'program', 'programming', 'oop', 'software', 'debug', 'developer'] },
  { icon: 'create', words: ['write', 'writing', 'journal', 'blog', 'create', 'draft'] },
  { icon: 'camera', words: ['photo', 'photos', 'camera', 'picture', 'photography'] },
  { icon: 'game-controller', words: ['game', 'games', 'gaming', 'play'] },
  { icon: 'timer', words: ['timer', 'pomodoro', 'focus', 'deep work'] },
  { icon: 'stopwatch', words: ['stopwatch', 'timed', 'interval', 'sprint'] },
  { icon: 'calendar', words: ['plan', 'planning', 'schedule', 'calendar', 'review'] },
  { icon: 'trophy', words: ['goal', 'goals', 'win', 'achieve', 'achievement'] },
  { icon: 'star', words: ['important', 'priority', 'favorite', 'star'] },
  { icon: 'color-palette', words: ['art', 'paint', 'painting', 'design', 'draw', 'color'] },
];

const wordForms = (word: string): string[] => {
  const forms = new Set<string>([word]);
  const add = (value: string) => {
    if (value.length >= 2) forms.add(value);
  };
  if (word.endsWith('ies') && word.length > 4) add(`${word.slice(0, -3)}y`);
  if (word.endsWith('es') && word.length > 3) add(word.slice(0, -2));
  if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3) add(word.slice(0, -1));
  if (word.endsWith('ing') && word.length > 5) {
    const stem = word.slice(0, -3);
    add(stem);
    add(`${stem}e`);
    if (stem.length > 2 && stem[stem.length - 1] === stem[stem.length - 2]) add(stem.slice(0, -1));
  }
  if (word.endsWith('ed') && word.length > 4) {
    const stem = word.slice(0, -2);
    add(stem);
    add(`${stem}e`);
  }
  return [...forms];
};

const rankHabitIcons = (habitName: string) => {
  const normalized = habitName.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const forms = new Set<string>();
  normalized.split(' ').filter((word) => word.length >= 2).forEach((word) => {
    wordForms(word).forEach((form) => forms.add(form));
  });

  return HABIT_ICONS
    .map((entry, index) => {
      let score = 0;
      if (normalized) {
        for (const raw of entry.words) {
          const keyword = raw.toLowerCase();
          if (keyword.includes(' ')) {
            if (normalized.includes(keyword)) score += 80;
            continue;
          }
          if (forms.has(keyword)) {
            score += 100 + keyword.length;
            continue;
          }
          const close = (longer: string, shorter: string) => {
            if (shorter.length < 4 || !longer.startsWith(shorter) || longer.length === shorter.length) return false;
            return ['e', 's', 'es', 'ed', 'ing', 'er', 'ion', 'ment', 'al', 'y'].includes(longer.slice(shorter.length));
          };
          for (const form of forms) {
            if (close(keyword, form) || close(form, keyword)) {
              score += 60;
              break;
            }
          }
        }
      }
      return { icon: entry.icon, score, index };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index);
};

const HABIT_COLORS = [
  { name: 'Forest', value: '#54775b' },
  { name: 'Leaf', value: '#61926f' },
  { name: 'Green', value: '#41ad7d' },
  { name: 'Lime', value: '#7a9e2f' },
  { name: 'Teal', value: '#408071' },
  { name: 'Cyan', value: '#3b929f' },
  { name: 'Sky', value: '#3789ad' },
  { name: 'Blue', value: '#4f73c6' },
  { name: 'Navy', value: '#4a5784' },
  { name: 'Indigo', value: '#6b5fc1' },
  { name: 'Violet', value: '#8a57c7' },
  { name: 'Purple', value: '#9a52c5' },
  { name: 'Fuchsia', value: '#b849b5' },
  { name: 'Pink', value: '#cb4a77' },
  { name: 'Rose', value: '#cf4357' },
  { name: 'Red', value: '#cb4940' },
  { name: 'Coral', value: '#e3786f' },
  { name: 'Orange', value: '#d56b2e' },
  { name: 'Amber', value: '#c9802a' },
  { name: 'Gold', value: '#bf8d28' },
  { name: 'Brown', value: '#995b2f' },
  { name: 'Stone', value: '#71685b' },
  { name: 'Slate', value: '#66696d' },
  { name: 'Ink', value: '#4b4b4b' },
];
const DEFAULT_HABIT_COLOR = HABIT_COLORS[0].value;
const COLLAPSED_COLOR_COUNT = 8;
const COLLAPSED_ICON_COUNT = 12;

const clockToDate = (clock: string | undefined, fallback: Date) => {
  if (!clock || !clock.includes(':')) return new Date(fallback);
  const [hours, minutes] = clock.split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return new Date(fallback);
  const next = new Date();
  next.setHours(hours, minutes, 0, 0);
  return next;
};

export function AddHabitDialogRN({ visible, onClose, onAddHabit, initialStartMinutes, initialEndMinutes, initialScheduleDays, existingHabits = [], editingHabit = null }: AddHabitDialogProps) {
  const { theme } = useAppTheme();
  const { sheetMaxHeight, compact, width: windowWidth } = useDeviceLayout();
  const insets = useSafeAreaInsets();
  const webPopup = Platform.OS === 'web';
  const popupWidth = Math.min(360, Math.max(280, windowWidth - 24));
  const [name, setName] = useState('');
  const [linkedHabitId, setLinkedHabitId] = useState<string | null>(null);
  const [selectedIcon, setSelectedIcon] = useState<keyof typeof Ionicons.glyphMap>('star');
  const [selectedColor, setSelectedColor] = useState(DEFAULT_HABIT_COLOR);
  const [time, setTime] = useState(new Date());
  const [endTime, setEndTime] = useState(() => {
    const next = new Date();
    next.setMinutes(next.getMinutes() + 30);
    return next;
  });
  const [showTimePicker, setShowTimePicker] = useState<'start' | 'end' | null>(null);
  const [timeError, setTimeError] = useState('');
  const [location, setLocation] = useState('');
  const [frequency, setFrequency] = useState('weekly');
  const [scheduleDays, setScheduleDays] = useState<number[]>(() => [new Date().getDay()]);
  const [description, setDescription] = useState('');
  
  // Notification mode: 3 states cycling alarm -> notification -> silent -> alarm
  const [notificationMode, setNotificationMode] = useState<'alarm' | 'notification' | 'silent'>('notification');
  
  const [iconPicked, setIconPicked] = useState(false);
  const [showAllIcons, setShowAllIcons] = useState(false);
  const [colorsExpanded, setColorsExpanded] = useState(false);
  const [showCustomColor, setShowCustomColor] = useState(false);
  
  // Sub-task related states
  const [subTasks, setSubTasks] = useState<SubTask[]>([]);
  const [requireAllSubTasks, setRequireAllSubTasks] = useState(true);
  const [newSubTaskTitle, setNewSubTaskTitle] = useState('');
  
  // Counter related states
  const [hasCounter, setHasCounter] = useState(false);
  const [counterTarget, setCounterTarget] = useState(1);
  const [counterUnit, setCounterUnit] = useState('');
  
  // Timer related states
  const [hasTimer, setHasTimer] = useState(false);
  const [timerDuration, setTimerDuration] = useState(30);
  const [timerSoundEnabled, setTimerSoundEnabled] = useState(true);

  const chrome = theme.colors.primary;
  const fieldStyle = {
    borderColor: theme.colors.dialogBorder,
    backgroundColor: theme.colors.surface,
    color: theme.colors.dialogInk,
  };
  const chipStyle = {
    borderColor: theme.colors.dialogBorder,
    backgroundColor: theme.colors.surface,
  };

  useEffect(() => {
    if (!visible) return;
    if (editingHabit) {
      setName(editingHabit.name);
      setSelectedIcon((editingHabit.icon || 'star') as keyof typeof Ionicons.glyphMap);
      setSelectedColor(editingHabit.color || DEFAULT_HABIT_COLOR);
      const start = clockToDate(editingHabit.time, new Date());
      const fallbackEnd = new Date(start);
      fallbackEnd.setMinutes(fallbackEnd.getMinutes() + 30);
      const end = clockToDate(editingHabit.endTime, fallbackEnd);
      if (end.getHours() * 60 + end.getMinutes() <= start.getHours() * 60 + start.getMinutes()) {
        end.setTime(start.getTime());
        end.setMinutes(end.getMinutes() + 30);
      }
      setTime(start);
      setEndTime(end);
      setLocation(editingHabit.location || '');
      setDescription(editingHabit.description || '');
      const days = getHabitScheduleDays(editingHabit);
      setScheduleDays(days);
      setFrequency(days.length === 7 ? 'daily' : days.length === 1 ? 'weekly' : 'custom');
      setNotificationMode(editingHabit.notificationConfig?.mode || 'notification');
      setSubTasks(editingHabit.subTasks?.map(task => ({ id: task.id, title: task.title })) ?? []);
      setRequireAllSubTasks(editingHabit.requireAllSubTasks ?? true);
      setNewSubTaskTitle('');
      setHasCounter(!!editingHabit.counterConfig?.enabled);
      setCounterTarget(editingHabit.counterConfig?.target ?? 1);
      setCounterUnit(editingHabit.counterConfig?.unit ?? '');
      setHasTimer(!!editingHabit.timerConfig?.enabled);
      setTimerDuration(editingHabit.timerConfig?.duration ?? 30);
      setTimerSoundEnabled(editingHabit.timerConfig?.soundEnabled ?? true);
      setIconPicked(true);
      setShowAllIcons(false);
      setShowCustomColor(false);
      setShowTimePicker(null);
      setTimeError('');
      return;
    }
    setName('');
    setLinkedHabitId(null);
    setSelectedIcon('star');
    setIconPicked(false);
    setSelectedColor(DEFAULT_HABIT_COLOR);
    setLocation('');
    setDescription('');
    setSubTasks([]);
    setRequireAllSubTasks(true);
    setNewSubTaskTitle('');
    setHasCounter(false);
    setCounterTarget(1);
    setCounterUnit('');
    setHasTimer(false);
    setTimerDuration(30);
    setTimerSoundEnabled(true);
    setNotificationMode('notification');
    setShowAllIcons(false);
    setShowTimePicker(null);
    if (initialScheduleDays && initialScheduleDays.length > 0) {
      setScheduleDays(initialScheduleDays);
      setFrequency(initialScheduleDays.length === 1 ? 'weekly' : initialScheduleDays.length === 7 ? 'daily' : 'custom');
    } else {
      const today = new Date().getDay();
      setScheduleDays([today]);
      setFrequency('weekly');
    }
    if (
      initialStartMinutes != null &&
      initialEndMinutes != null &&
      initialEndMinutes > initialStartMinutes
    ) {
      const start = new Date();
      start.setHours(Math.floor(initialStartMinutes / 60), initialStartMinutes % 60, 0, 0);
      const end = new Date();
      end.setHours(Math.floor(initialEndMinutes / 60), initialEndMinutes % 60, 0, 0);
      setTime(start);
      setEndTime(end);
      setTimeError('');
      return;
    }
    const now = new Date();
    const end = new Date(now);
    end.setMinutes(end.getMinutes() + 30);
    setTime(now);
    setEndTime(end);
    setTimeError('');
  }, [visible, editingHabit, initialStartMinutes, initialEndMinutes, initialScheduleDays?.join(',')]);

  useEffect(() => {
    if (!visible) return;
    const selected = selectedColor.toLowerCase();
    const inCollapsed = HABIT_COLORS.slice(0, COLLAPSED_COLOR_COUNT).some(color => color.value.toLowerCase() === selected);
    const inAll = HABIT_COLORS.some(color => color.value.toLowerCase() === selected);
    setColorsExpanded(inAll && !inCollapsed);
  }, [visible, selectedColor]);

  const nameQuery = name.trim().toLowerCase();
  const habitSuggestions = useMemo(() => {
    if (editingHabit || !nameQuery) return [];
    const byName = new Map<string, Habit>();
    for (const habit of existingHabits) {
      const key = habit.name.trim().toLowerCase();
      if (!key.startsWith(nameQuery)) continue;
      const current = byName.get(key);
      if (!current || habit.createdAt < current.createdAt) byName.set(key, habit);
    }
    return [...byName.values()].filter((habit) => habit.id !== linkedHabitId).slice(0, 4);
  }, [editingHabit, existingHabits, linkedHabitId, nameQuery]);
  const linkedHabit = existingHabits.find((habit) => habit.id === linkedHabitId) ?? null;
  const usedColors = useMemo(() => {
    const used = new Set<string>();
    for (const habit of existingHabits) {
      if (editingHabit && habit.id === editingHabit.id) continue;
      if (habit.color) used.add(habit.color.trim().toLowerCase());
    }
    return used;
  }, [existingHabits, editingHabit]);

  const rankedIcons = useMemo(() => rankHabitIcons(name), [name]);
  const iconChoices = useMemo(() => {
    const ranked = rankedIcons.map((entry) => entry.icon);
    const visible = showAllIcons ? ranked : ranked.slice(0, COLLAPSED_ICON_COUNT);
    if (visible.includes(selectedIcon)) return visible;
    const withSelection = [selectedIcon, ...visible.filter((icon) => icon !== selectedIcon)];
    return showAllIcons ? withSelection : withSelection.slice(0, COLLAPSED_ICON_COUNT);
  }, [rankedIcons, showAllIcons, selectedIcon]);

  useEffect(() => {
    if (!visible || editingHabit || iconPicked) return;
    const best = rankedIcons[0];
    setSelectedIcon(best && best.score > 0 ? best.icon : 'star');
  }, [visible, editingHabit, iconPicked, rankedIcons]);

  // Sub-task helper functions
  const addSubTask = () => {
    if (newSubTaskTitle.trim()) {
      const newSubTask: SubTask = {
        id: Date.now().toString(),
        title: newSubTaskTitle.trim(),
      };
      setSubTasks([...subTasks, newSubTask]);
      setNewSubTaskTitle('');
    }
  };

  const removeSubTask = (id: string) => {
    setSubTasks(subTasks.filter(task => task.id !== id));
  };

  const handleFrequencyChange = (freq: string) => {
    setFrequency(freq);
    if (freq === 'daily') {
      setScheduleDays([...ALL_WEEK_DAYS]);
    } else if (freq === 'weekly') {
      setScheduleDays([]);
    } else {
      setScheduleDays([]);
    }
  };

  const handleSubmit = () => {
    if (!name.trim()) return;

    if (frequency === 'weekly' && scheduleDays.length !== 1) {
      return;
    }
    if (frequency === 'custom' && scheduleDays.length === 0) {
      return;
    }

    if (name.trim()) {
      const hours = time.getHours().toString().padStart(2, '0');
      const minutes = time.getMinutes().toString().padStart(2, '0');
      let end = endTime;
      if (end.getHours() * 60 + end.getMinutes() <= time.getHours() * 60 + time.getMinutes()) {
        end = new Date(time);
        end.setMinutes(end.getMinutes() + 30);
      }
      const endHours = end.getHours().toString().padStart(2, '0');
      const endMinutes = end.getMinutes().toString().padStart(2, '0');
      const startMinutes = time.getHours() * 60 + time.getMinutes();
      const finishMinutes = end.getHours() * 60 + end.getMinutes();
      const days = frequency === 'daily' ? [...ALL_WEEK_DAYS] : scheduleDays;
      const others = existingHabits.filter(habit => habit.id !== editingHabit?.id && habit.id !== linkedHabitId);
      if (habitTimesOverlap(startMinutes, finishMinutes, days, others)) {
        setTimeError('That time overlaps another habit.');
        return;
      }
      setTimeError('');

      // Include any sub-task typed but not yet added with +
      const finalSubTasks = [...subTasks];
      if (newSubTaskTitle.trim()) {
        finalSubTasks.push({
          id: Date.now().toString(),
          title: newSubTaskTitle.trim(),
        });
      }
      const savingSubTasks = finalSubTasks.length > 0;
      
      onAddHabit({
        name: name.trim(),
        icon: selectedIcon,
        color: selectedColor,
        time: `${hours}:${minutes}`,
        endTime: `${endHours}:${endMinutes}`,
        location: location.trim(),
        frequency,
        scheduleDays: frequency === 'daily' ? [...ALL_WEEK_DAYS] : scheduleDays,
        description: description.trim(),
        hasSubTasks: savingSubTasks,
        subTasks: finalSubTasks.length > 0 ? finalSubTasks : undefined,
        requireAllSubTasks,
        counterConfig: hasCounter ? {
          enabled: true,
          target: counterTarget,
          unit: counterUnit.trim()
        } : undefined,
        timerConfig: hasTimer ? {
          enabled: true,
          duration: timerDuration,
          soundEnabled: timerSoundEnabled
        } : undefined,
        notificationConfig: {
          mode: notificationMode
        },
        attachToHabitId: linkedHabit ? linkedHabit.id : undefined,
      });
      
      // Reset form
      setName('');
      setLinkedHabitId(null);
      setSelectedIcon('star');
      setIconPicked(false);
      setSelectedColor(DEFAULT_HABIT_COLOR);
      setTime(new Date());
      const resetEnd = new Date();
      resetEnd.setMinutes(resetEnd.getMinutes() + 30);
      setEndTime(resetEnd);
      setShowTimePicker(null);
      setLocation('');
      setFrequency('daily');
      setScheduleDays([...ALL_WEEK_DAYS]);
      setDescription('');
      setSubTasks([]);
      setRequireAllSubTasks(true);
      setNewSubTaskTitle('');
      setHasCounter(false);
      setCounterTarget(1);
      setCounterUnit('');
      setHasTimer(false);
      setTimerDuration(30);
      setTimerSoundEnabled(true);
      setNotificationMode('alarm');
      setShowAllIcons(false);
      setShowCustomColor(false);
      onClose();
    }
  };

  const applyStartTime = (next: Date) => {
    const duration = Math.max(30, Math.round((endTime.getTime() - time.getTime()) / 60000));
    setTime(next);
    const nextEnd = new Date(next);
    nextEnd.setMinutes(nextEnd.getMinutes() + duration);
    if (nextEnd.getDate() !== next.getDate()) {
      nextEnd.setHours(23, 59, 0, 0);
    }
    setEndTime(nextEnd);
  };

  const handleTimeChange = (_event: any, selectedDate?: Date) => {
    if (Platform.OS !== 'ios') setShowTimePicker(null);
    if (!selectedDate) return;
    applyPickedTime(showTimePicker === 'end' ? 'end' : 'start', selectedDate);
  };

  const formatTime = (date: Date) => {
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    return `${hours}:${minutes}`;
  };

  const applyPickedTime = (which: 'start' | 'end', selectedDate: Date) => {
    if (which === 'end') {
      const startMin = time.getHours() * 60 + time.getMinutes();
      const endMin = selectedDate.getHours() * 60 + selectedDate.getMinutes();
      if (endMin <= startMin) {
        const bumped = new Date(time);
        bumped.setMinutes(bumped.getMinutes() + 30);
        setEndTime(bumped);
        return;
      }
      setEndTime(selectedDate);
      return;
    }
    applyStartTime(selectedDate);
  };

  const renderTimeSelector = (which: 'start' | 'end') => {
    const value = which === 'end' ? endTime : time;
    if (Platform.OS === 'web') {
      return (
        <View style={[styles.statementTimeButton, chipStyle, styles.webTimeField]}>
          <Ionicons name="time-outline" size={18} color={chrome} />
          <Text style={[styles.statementTimeText, { color: theme.colors.dialogInk }]}>{formatTime(value)}</Text>
          {React.createElement('input', {
            type: 'time',
            value: formatTime(value),
            'aria-label': which === 'end' ? 'Until time' : 'Start time',
            onChange: (event: { target: { value: string } }) => {
              const raw = event.target.value;
              if (!raw) return;
              const [hours, minutes] = raw.split(':').map(Number);
              const next = new Date(value);
              next.setHours(Number.isFinite(hours) ? hours : 0, Number.isFinite(minutes) ? minutes : 0, 0, 0);
              applyPickedTime(which, next);
            },
            onClick: (event: { currentTarget: { showPicker?: () => void } }) => {
              event.currentTarget.showPicker?.();
            },
            style: {
              position: 'absolute',
              left: 0,
              top: 0,
              right: 0,
              bottom: 0,
              width: '100%',
              height: '100%',
              opacity: 0,
              cursor: 'pointer',
              border: 'none',
              background: 'transparent',
            },
          })}
        </View>
      );
    }

    return (
      <TouchableOpacity
        style={[styles.statementTimeButton, chipStyle]}
        onPress={() => setShowTimePicker(which)}
      >
        <Ionicons name="time-outline" size={18} color={chrome} />
        <Text style={[styles.statementTimeText, { color: theme.colors.dialogInk }]}>{formatTime(value)}</Text>
      </TouchableOpacity>
    );
  };

  const canSubmit =
    name.trim().length > 0 &&
    (frequency === 'daily' ||
      (frequency === 'weekly' && scheduleDays.length === 1) ||
      (frequency === 'custom' && scheduleDays.length > 0));

  return (
    <>
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={[styles.modalOverlay, webPopup && styles.modalOverlayWeb]}>
        <View style={[
          styles.modalContent,
          webPopup && styles.modalContentWeb,
          {
            backgroundColor: theme.colors.dialogBg,
            maxHeight: sheetMaxHeight,
            width: webPopup ? popupWidth : undefined,
          },
        ]}>
          {/* Premium Gradient Background */}
          <View style={styles.gradientBackground}>
            <Svg height="100%" width="100%" style={styles.gradientSvg}>
              <Defs>
                <SvgLinearGradient id={`habitDialogGradient-${theme.id}`} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={theme.colors.dialogGradient[0]} stopOpacity="0.15" />
                  <Stop offset="0.3" stopColor={theme.colors.dialogGradient[1]} stopOpacity="0.1" />
                  <Stop offset="0.6" stopColor={theme.colors.dialogGradient[2]} stopOpacity="0.08" />
                  <Stop offset="1" stopColor={theme.colors.dialogGradient[3]} stopOpacity="0.05" />
                </SvgLinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" fill={`url(#habitDialogGradient-${theme.id})`} />
            </Svg>
          </View>

          {/* Header */}
          <View style={[styles.modalHeader, { borderBottomColor: theme.colors.dialogBorder, padding: webPopup || compact ? 14 : 20 }]}>
            <Text style={[styles.modalTitle, { color: theme.colors.dialogInk }]}>{editingHabit ? 'Edit Habit' : 'Create Habit'}</Text>
            <TouchableOpacity style={styles.closeButton} onPress={onClose}>
              <Ionicons name="close" size={24} color={theme.colors.dialogInk} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={[styles.modalBody, webPopup && styles.modalBodyWeb]}
            contentContainerStyle={webPopup ? styles.modalBodyContentWeb : undefined}
            showsVerticalScrollIndicator={webPopup}
            keyboardShouldPersistTaps="handled"
          >
            {/* Atomic Habits Implementation Intent */}
            <View style={[styles.intentSection, { backgroundColor: theme.colors.dialogFill, borderColor: theme.colors.dialogBorder }]}>
              <Text style={[styles.intentTitle, { color: theme.colors.dialogInk }]}>Implementation Intention</Text>
              <Text style={[styles.intentSubtitle, { color: theme.colors.dialogMuted }]}>
                Research shows habits stick when you make them specific
              </Text>
              
              {/* "I will" Statement */}
              <View style={styles.statementContainer}>
                <View style={[styles.statementRow, styles.nameRow]}>
                  <Text style={[styles.statementLabel, styles.nameLabel, { color: theme.colors.dialogInk }]}>I will</Text>
                  <View style={styles.nameColumn}>
                    <TextInput
                      style={[styles.statementInput, fieldStyle]}
                      value={name}
                      onChangeText={(text) => {
                        setName(text);
                        setLinkedHabitId((current) => {
                          if (!current) return current;
                          const linked = existingHabits.find((habit) => habit.id === current);
                          if (!linked || linked.name.trim().toLowerCase() !== text.trim().toLowerCase()) return null;
                          return current;
                        });
                      }}
                      placeholder="perform this habit"
                      placeholderTextColor={theme.colors.dialogMuted}
                    />
                    {habitSuggestions.length > 0 && (
                      <View style={styles.suggestionList}>
                        {habitSuggestions.map((habit) => (
                          <TouchableOpacity
                            key={habit.id}
                            style={[styles.suggestionChip, fieldStyle, { borderColor: habit.color }]}
                            onPress={() => {
                              setLinkedHabitId(habit.id);
                              setName(habit.name);
                              setSelectedIcon((habit.icon || 'star') as HabitIconName);
                              setSelectedColor(habit.color || DEFAULT_HABIT_COLOR);
                              setLocation(habit.location || '');
                              setDescription(habit.description || '');
                              setSubTasks(habit.subTasks?.map(task => ({ id: task.id, title: task.title })) ?? []);
                              setRequireAllSubTasks(habit.requireAllSubTasks ?? true);
                              setNewSubTaskTitle('');
                              setHasCounter(!!habit.counterConfig?.enabled);
                              setCounterTarget(habit.counterConfig?.target ?? 1);
                              setCounterUnit(habit.counterConfig?.unit ?? '');
                              setHasTimer(!!habit.timerConfig?.enabled);
                              setTimerDuration(habit.timerConfig?.duration ?? 30);
                              setTimerSoundEnabled(habit.timerConfig?.soundEnabled ?? true);
                              setNotificationMode(habit.notificationConfig?.mode || 'notification');
                              setIconPicked(true);
                              setShowCustomColor(false);
                            }}
                            activeOpacity={0.8}
                          >
                            <Ionicons name={(habit.icon || 'star') as HabitIconName} size={18} color={habit.color} />
                            <Text style={[styles.suggestionName, { color: theme.colors.dialogInk }]} numberOfLines={1}>
                              {habit.name}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                    {linkedHabit && (
                      <Text style={[styles.suggestionMeta, { color: theme.colors.dialogMuted }]}>
                        Icon, color, name, and location stay with this habit. Set the day and time.
                      </Text>
                    )}
                  </View>
                </View>
                
                <View style={styles.timeRowWithBell}>
                  <View style={styles.timeRow}>
                    <Text style={[styles.statementLabel, { color: theme.colors.dialogInk }]}>at</Text>
                    {renderTimeSelector('start')}
                  </View>
                  
                  {/* Notification Mode Toggle: alarm -> notification -> silent -> alarm */}
                  <TouchableOpacity
                    style={[
                      styles.bellButton,
                      { borderColor: selectedColor + '40', backgroundColor: selectedColor + '15' }
                    ]}
                    onPress={() => {
                      let nextMode: 'alarm' | 'notification' | 'silent';
                      if (notificationMode === 'alarm') {
                        nextMode = 'notification';
                        Vibration.vibrate(50);
                      } else if (notificationMode === 'notification') {
                        nextMode = 'silent';
                      } else {
                        nextMode = 'alarm';
                        AudioService.playAlarmToggle();
                      }
                      setNotificationMode(nextMode);
                    }}
                  >
                    <Ionicons
                      name={
                        notificationMode === 'alarm' ? 'alarm' :
                        notificationMode === 'notification' ? 'notifications' :
                        'notifications-outline'
                      }
                      size={20}
                      color={selectedColor}
                    />
                  </TouchableOpacity>
                </View>

                <View style={styles.statementRow}>
                  <Text style={[styles.statementLabel, { color: theme.colors.dialogInk }]}>until</Text>
                  {renderTimeSelector('end')}
                </View>
                {!!timeError && (
                  <Text style={styles.timeError}>{timeError}</Text>
                )}
                
                <View style={styles.statementRow}>
                  <Text style={[styles.statementLabel, { color: theme.colors.dialogInk }]}>at</Text>
                  <TextInput
                    style={[styles.statementInput, fieldStyle]}
                    value={location}
                    onChangeText={setLocation}
                    placeholder="this location"
                    placeholderTextColor={theme.colors.dialogMuted}
                  />
                </View>
              </View>
              
              {showTimePicker && Platform.OS !== 'web' && (
                <DateTimePicker
                  value={showTimePicker === 'end' ? endTime : time}
                  mode="time"
                  is24Hour={true}
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  onChange={handleTimeChange}
                />
              )}
            </View>

            {/* Days */}
            <View style={styles.inputGroup}>
              <View style={styles.daysHeader}>
                <Text style={[styles.label, styles.daysLabel, { color: theme.colors.dialogInk }]}>Days</Text>
                <TouchableOpacity
                  onPress={() => {
                    if (scheduleDays.length === ALL_WEEK_DAYS.length) {
                      setScheduleDays([new Date().getDay()]);
                      setFrequency('weekly');
                    } else {
                      handleFrequencyChange('daily');
                    }
                  }}
                  style={[
                    styles.everyDayChip,
                    chipStyle,
                    scheduleDays.length === ALL_WEEK_DAYS.length && { backgroundColor: chrome, borderColor: chrome },
                  ]}
                >
                  <Text
                    style={[
                      styles.everyDayText,
                      { color: scheduleDays.length === ALL_WEEK_DAYS.length ? '#ffffff' : theme.colors.dialogInk },
                    ]}
                  >
                    Every day
                  </Text>
                </TouchableOpacity>
              </View>
              <DayOfWeekPicker
                selectedDays={scheduleDays}
                onChange={days => {
                  setScheduleDays(days);
                  setFrequency(
                    days.length === ALL_WEEK_DAYS.length ? 'daily' : days.length === 1 ? 'weekly' : 'custom'
                  );
                }}
                mode="multi"
                accentColor={chrome}
              />
              <Text style={[styles.dayPickerHint, { color: theme.colors.dialogMuted }]}>
                {linkedHabit ? 'These days are added. The habit’s other days stay.' : 'Tap the days this routine repeats'}
              </Text>
            </View>

            {/* Icon Selection */}
            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: theme.colors.dialogInk }]}>
                {name.trim() ? 'Suggested Icons' : 'Choose an Icon'}
              </Text>
              <View style={styles.iconGrid}>
                {iconChoices.map((icon) => (
                  <TouchableOpacity
                    key={icon}
                    style={[
                      styles.iconButton,
                      chipStyle,
                      selectedIcon === icon && {
                        ...styles.iconButtonSelected,
                        backgroundColor: selectedColor + '20',
                        borderColor: selectedColor,
                      }
                    ]}
                    onPress={() => {
                      setIconPicked(true);
                      setSelectedIcon(icon);
                    }}
                  >
                    <Ionicons name={icon} size={24} color={selectedIcon === icon ? selectedColor : theme.colors.textMuted} />
                  </TouchableOpacity>
                ))}
              </View>
              <TouchableOpacity
                style={styles.showMoreButton}
                onPress={() => setShowAllIcons(!showAllIcons)}
              >
                <Text style={[styles.showMoreText, { color: theme.colors.primary }]}>
                  {showAllIcons ? 'Show Less' : 'Show All Icons'}
                </Text>
                <Ionicons name={showAllIcons ? 'chevron-up' : 'chevron-down'} size={16} color={theme.colors.primary} />
              </TouchableOpacity>
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: theme.colors.dialogInk }]}>Choose a Color</Text>
              <View style={styles.colorGrid}>
                {(colorsExpanded ? HABIT_COLORS : HABIT_COLORS.slice(0, COLLAPSED_COLOR_COUNT)).map((color) => {
                  const taken = usedColors.has(color.value.toLowerCase());
                  const selected = selectedColor.toLowerCase() === color.value.toLowerCase();
                  return (
                    <TouchableOpacity
                      key={color.name}
                      style={styles.colorButton}
                      onPress={() => setSelectedColor(color.value)}
                    >
                      <View
                        collapsable={false}
                        style={[styles.colorFace, { backgroundColor: color.value }]}
                      >
                        {taken && (
                          <View pointerEvents="none" collapsable={false} style={styles.usedMark}>
                            <View collapsable={false} style={styles.usedBadge}>
                              <Text style={styles.usedBadgeText}>USED</Text>
                            </View>
                          </View>
                        )}
                      </View>
                      {selected && <View pointerEvents="none" style={styles.colorButtonSelected} />}
                    </TouchableOpacity>
                  );
                })}
              </View>
              <TouchableOpacity
                style={styles.showMoreButton}
                onPress={() => setColorsExpanded(open => !open)}
              >
                <Text style={[styles.showMoreText, { color: theme.colors.primary }]}>
                  {colorsExpanded ? 'Show fewer colors' : 'Show more colors'}
                </Text>
                <Ionicons name={colorsExpanded ? 'chevron-up' : 'chevron-down'} size={16} color={theme.colors.primary} />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.customColorButton, { borderColor: theme.colors.dialogBorder, backgroundColor: theme.colors.surface }]}
                onPress={() => setShowCustomColor(true)}
              >
                <View style={[styles.customColorSwatch, { backgroundColor: selectedColor }]} />
                <Text style={[styles.customColorText, { color: theme.colors.dialogInk }]}>Custom color</Text>
                <Ionicons name="color-palette-outline" size={18} color={theme.colors.primary} />
              </TouchableOpacity>
            </View>

            {/* Description (Optional) */}
            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: theme.colors.dialogInk }]}>Notes (Optional)</Text>
              <TextInput
                style={[styles.textInput, styles.textArea, fieldStyle]}
                value={description}
                onChangeText={setDescription}
                placeholder="Add additional notes or reminders..."
                placeholderTextColor={theme.colors.dialogMuted}
                multiline
                numberOfLines={3}
              />
            </View>

            {/* Sub-Tasks Section — always visible; no enable toggle needed */}
            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: theme.colors.dialogInk }]}>Sub-Tasks (Optional)</Text>
              <Text style={[styles.subTaskDescription, { color: theme.colors.dialogMuted }]}>
                (e.g., drink water, stretch, log meal)
              </Text>

              {subTasks.length > 0 && (
                <View style={styles.requirementContainer}>
                  <Text style={[styles.requirementLabel, { color: theme.colors.dialogInk }]}>Completion Requirement:</Text>
                  <TouchableOpacity
                    style={[styles.requirementButton, chipStyle, requireAllSubTasks && { backgroundColor: chrome, borderColor: chrome }]}
                    onPress={() => setRequireAllSubTasks(!requireAllSubTasks)}
                  >
                    <Ionicons
                      name={requireAllSubTasks ? "checkbox" : "square-outline"}
                      size={18}
                      color={requireAllSubTasks ? "#ffffff" : theme.colors.primary}
                    />
                    <Text style={[styles.requirementText, { color: theme.colors.dialogInk }, requireAllSubTasks && { color: "#ffffff" }]}>
                      Require all sub-tasks to mark habit as complete
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.addSubTaskContainer}>
                <TextInput
                  style={[styles.subTaskInput, fieldStyle]}
                  value={newSubTaskTitle}
                  onChangeText={setNewSubTaskTitle}
                  placeholder="Add a sub-task..."
                  placeholderTextColor={theme.colors.dialogMuted}
                  onSubmitEditing={addSubTask}
                />
                <TouchableOpacity
                  style={[styles.addButton, { backgroundColor: chrome }]}
                  onPress={addSubTask}
                >
                  <Ionicons name="add" size={20} color="#ffffff" />
                </TouchableOpacity>
              </View>

              {subTasks.map((task, index) => (
                <View key={task.id} style={[styles.subTaskItem, chipStyle]}>
                  <View style={styles.subTaskContent}>
                    <Text style={[styles.subTaskNumber, { color: chrome }]}>{index + 1}.</Text>
                    <Text style={[styles.subTaskTitle, { color: theme.colors.dialogInk }]}>{task.title}</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.removeButton}
                    onPress={() => removeSubTask(task.id)}
                  >
                    <Ionicons name="close-circle" size={20} color="#ef4444" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>

            {/* Counter Section */}
            <View style={styles.inputGroup}>
              <View style={styles.subTaskHeader}>
                <Text style={[styles.label, { color: theme.colors.dialogInk }]}>Counter (Optional)</Text>
                <TouchableOpacity
                  style={[styles.toggleButton, chipStyle, hasCounter && { backgroundColor: chrome, borderColor: chrome }]}
                  onPress={() => setHasCounter(!hasCounter)}
                >
                  <Ionicons
                    name={hasCounter ? "checkbox" : "square-outline"}
                    size={20}
                    color={hasCounter ? "#ffffff" : theme.colors.primary}
                  />
                  <Text style={[styles.toggleText, { color: theme.colors.dialogInk }, hasCounter && { color: "#ffffff" }]}>
                    Enable Counter
                  </Text>
                </TouchableOpacity>
              </View>

              {hasCounter && (
                <>
                  <Text style={[styles.subTaskDescription, { color: theme.colors.dialogMuted }]}>
                    Set a target count for this habit (e.g., 8 glasses of water, 50 pages read)
                  </Text>
                  
                  <View style={styles.counterContainer}>
                    <View style={styles.counterRow}>
                      <Text style={[styles.counterLabel, { color: theme.colors.dialogInk }]}>Target:</Text>
                      <View style={[styles.counterInputContainer, chipStyle]}>
                        <TouchableOpacity
                          style={styles.counterButton}
                          onPress={() => setCounterTarget(Math.max(1, counterTarget - 1))}
                        >
                          <Ionicons name="remove" size={20} color={theme.colors.primary} />
                        </TouchableOpacity>
                        <Text style={[styles.counterValue, { color: theme.colors.dialogInk }]}>{counterTarget}</Text>
                        <TouchableOpacity
                          style={styles.counterButton}
                          onPress={() => setCounterTarget(counterTarget + 1)}
                        >
                          <Ionicons name="add" size={20} color={theme.colors.primary} />
                        </TouchableOpacity>
                      </View>
                    </View>
                    
                    <TextInput
                      style={[styles.counterUnitInput, fieldStyle]}
                      value={counterUnit}
                      onChangeText={setCounterUnit}
                      placeholder="Unit name (e.g., glasses, pages, reps)"
                      placeholderTextColor={theme.colors.dialogMuted}
                    />
                  </View>
                </>
              )}
            </View>

            {/* Timer Section */}
            <View style={styles.inputGroup}>
              <View style={styles.subTaskHeader}>
                <Text style={[styles.label, { color: theme.colors.dialogInk }]}>Timer (Optional)</Text>
                <TouchableOpacity
                  style={[styles.toggleButton, chipStyle, hasTimer && { backgroundColor: chrome, borderColor: chrome }]}
                  onPress={() => setHasTimer(!hasTimer)}
                >
                  <Ionicons
                    name={hasTimer ? "checkbox" : "square-outline"}
                    size={20}
                    color={hasTimer ? "#ffffff" : theme.colors.primary}
                  />
                  <Text style={[styles.toggleText, { color: theme.colors.dialogInk }, hasTimer && { color: "#ffffff" }]}>
                    Enable Timer
                  </Text>
                </TouchableOpacity>
              </View>

              {hasTimer && (
                <>
                  <Text style={[styles.subTaskDescription, { color: theme.colors.dialogMuted }]}>
                    Set a duration for this habit (e.g., 30 minutes of meditation, 1 hour of study)
                  </Text>
                  
                  <View style={styles.timerContainer}>
                    <View style={styles.counterRow}>
                      <Text style={[styles.counterLabel, { color: theme.colors.dialogInk }]}>Duration (minutes):</Text>
                      <View style={[styles.timerInputRow, chipStyle]}>
                        <TouchableOpacity
                          style={styles.counterButton}
                          onPress={() => {
                            const decrement = timerDuration <= 5 ? 1 : 5;
                            setTimerDuration(Math.max(1, timerDuration - decrement));
                          }}
                        >
                          <Ionicons name="remove" size={20} color={theme.colors.primary} />
                        </TouchableOpacity>
                        <TextInput
                          style={[styles.timerInput, { color: theme.colors.dialogInk }]}
                          value={timerDuration.toString()}
                          onChangeText={(text) => {
                            const num = parseInt(text) || 0;
                            setTimerDuration(Math.max(1, num));
                          }}
                          keyboardType="numeric"
                          placeholder="30"
                          placeholderTextColor="#9ca3af"
                          maxLength={3}
                        />
                        <TouchableOpacity
                          style={styles.counterButton}
                          onPress={() => {
                            const increment = timerDuration < 5 ? 1 : 5;
                            setTimerDuration(timerDuration + increment);
                          }}
                        >
                          <Ionicons name="add" size={20} color={theme.colors.primary} />
                        </TouchableOpacity>
                      </View>
                    </View>
                    
                    <View style={styles.requirementContainer}>
                      <TouchableOpacity
                        style={[styles.requirementButton, chipStyle, timerSoundEnabled && { backgroundColor: chrome, borderColor: chrome }]}
                        onPress={() => setTimerSoundEnabled(!timerSoundEnabled)}
                      >
                        <Ionicons
                          name={timerSoundEnabled ? "checkbox" : "square-outline"}
                          size={18}
                          color={timerSoundEnabled ? "#ffffff" : theme.colors.primary}
                        />
                        <Text style={[styles.requirementText, { color: theme.colors.dialogInk }, timerSoundEnabled && { color: "#ffffff" }]}>
                          Play sound when timer completes
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </>
              )}
            </View>
          </ScrollView>

          {/* Footer - Create Button */}
          <View style={[styles.modalFooter, webPopup && styles.modalFooterWeb, { borderTopColor: theme.colors.dialogBorder, paddingBottom: Math.max(insets.bottom, 16) }]}>
            <TouchableOpacity
              style={[
                styles.createButton,
                { backgroundColor: chrome },
                !canSubmit && styles.createButtonDisabled,
              ]}
              onPress={handleSubmit}
              disabled={!canSubmit}
            >
              <Text style={styles.createButtonText}>{editingHabit ? 'Save Habit' : linkedHabit ? 'Add to this day' : 'Create Habit'}</Text>
              <Ionicons name="checkmark-circle" size={24} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
    <HabitColorPicker
      visible={visible && showCustomColor}
      color={selectedColor}
      onClose={() => setShowCustomColor(false)}
      onSelect={(hex) => {
        setSelectedColor(hex);
        setShowCustomColor(false);
      }}
    />
    </>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalOverlayWeb: {
    alignItems: 'flex-end',
    paddingRight: 16,
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  maxHeight: '90%',
    position: 'relative',
    overflow: 'hidden',
  },
  modalContentWeb: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  gradientBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 0,
  },
  gradientSvg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.08)',
    zIndex: 1,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#1f2937',
  },
  closeButton: {
    padding: 4,
  },
  modalBody: {
    padding: 20,
    zIndex: 1,
  },
  modalBodyWeb: {
    padding: 16,
    flexGrow: 1,
    flexShrink: 1,
  },
  modalBodyContentWeb: {
    paddingBottom: 12,
  },
  intentSection: {
    marginBottom: 28,
    padding: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.04)',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(0, 0, 0, 0.1)',
  },
  intentTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1f2937',
    marginBottom: 4,
  },
  intentSubtitle: {
    fontSize: 12,
    color: '#6b7280',
    marginBottom: 16,
    fontStyle: 'italic',
  },
  statementContainer: {
    gap: 12,
  },
  statementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  timeError: {
    color: '#E11D48',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
    marginLeft: 36,
  },
  statementLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
    minWidth: 60,
  },
  nameRow: {
    alignItems: 'flex-start',
  },
  nameLabel: {
    marginTop: 14,
  },
  nameColumn: {
    flex: 1,
  },
  suggestionList: {
    marginTop: 8,
    gap: 8,
  },
  suggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    minHeight: 48,
  },
  suggestionName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
  },
  suggestionMeta: {
    fontSize: 12,
    marginTop: 6,
  },
  statementInput: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: 'rgba(0, 0, 0, 0.12)',
    borderRadius: 12,
    padding: 12,
    fontSize: 15,
    color: '#374151',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
  },
  timeRowWithBell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  timeRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  statementTimeButton: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: 'rgba(0, 0, 0, 0.12)',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
  },
  webTimeField: {
    position: 'relative',
    overflow: 'hidden',
  },
  statementTimeText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#374151',
  },
  bellButton: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(156, 163, 175, 0.3)',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputGroup: {
    marginBottom: 24,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 8,
  },
  textInput: {
    borderWidth: 1.5,
    borderColor: 'rgba(0, 0, 0, 0.12)',
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    color: '#374151',
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  iconButton: {
    width: 50,
    height: 50,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'rgba(0, 0, 0, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.6)',
  },
  iconButtonSelected: {
    borderWidth: 2,
    backgroundColor: 'rgba(0, 0, 0, 0.06)',
    borderColor: '#9ca3af',
  },
  showMoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 12,
    padding: 8,
  },
  showMoreText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#4b5563',
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  colorButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
  },
  colorFace: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 25,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  usedMark: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  usedBadge: {
    width: 72,
    paddingVertical: 2,
    backgroundColor: 'rgba(20, 13, 66, 0.82)',
    alignItems: 'center',
    transform: [{ rotate: '-42deg' }],
  },
  usedBadgeText: {
    color: '#ffffff',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  colorButtonSelected: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 25,
    borderWidth: 3,
    borderColor: '#ffffff',
  },
  customColorButton: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  customColorSwatch: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  customColorText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
  },
  timeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(0, 0, 0, 0.12)',
    borderRadius: 12,
    padding: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
  },
  timeText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#374151',
  },
  daysHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  daysLabel: {
    marginBottom: 0,
  },
  everyDayChip: {
    borderRadius: 10,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  everyDayText: {
    fontSize: 13,
    fontWeight: '700',
  },
  frequencyGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  frequencyButton: {
    flex: 1,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(0, 0, 0, 0.12)',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.6)',
  },
  frequencyButtonSelected: {
    borderColor: '#4b5563',
    backgroundColor: '#4b5563',
  },
  frequencyText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#1f2937',
  },
  frequencyTextSelected: {
    color: '#ffffff',
  },
  dayPickerSection: {
    marginTop: 14,
    gap: 8,
  },
  dayPickerLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1f2937',
  },
  dayPickerHint: {
    marginTop: 8,
    fontSize: 12,
    color: '#6b7280',
    fontStyle: 'italic',
  },
  modalFooter: {
    padding: 20,
    paddingTop: 16,
    paddingBottom: 32,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.08)',
    zIndex: 1,
  },
  modalFooterWeb: {
    padding: 14,
    paddingTop: 12,
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    padding: 16,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  createButtonDisabled: {
    opacity: 0.45,
  },
  createButtonText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#ffffff',
  },
  // Sub-task styles
  subTaskHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  toggleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: 'rgba(0, 0, 0, 0.12)',
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
  },
  toggleText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#1f2937',
  },
  subTaskDescription: {
    fontSize: 13,
    color: '#374151',
    marginBottom: 12,
    opacity: 0.8,
  },
  requirementContainer: {
    marginBottom: 16,
  },
  requirementLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
    marginBottom: 6,
  },
  requirementButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: 'rgba(0, 0, 0, 0.12)',
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
  },
  requirementText: {
    fontSize: 13,
    color: '#1f2937',
    flex: 1,
  },
  addSubTaskContainer: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  subTaskInput: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: 'rgba(0, 0, 0, 0.12)',
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    color: '#374151',
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  subTaskItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    marginBottom: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.6)',
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.08)',
  },
  subTaskContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 8,
  },
  subTaskNumber: {
    fontSize: 14,
    fontWeight: '600',
    color: '#4b5563',
    minWidth: 20,
  },
  subTaskTitle: {
    fontSize: 14,
    color: '#374151',
    flex: 1,
  },
  removeButton: {
    padding: 4,
  },
  // Counter and Timer styles
  counterContainer: {
    marginTop: 12,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  counterLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
  },
  counterInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: 'rgba(0, 0, 0, 0.12)',
  },
  counterButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  counterValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
    minWidth: 40,
    textAlign: 'center',
  },
  counterUnitInput: {
    borderWidth: 1.5,
    borderColor: 'rgba(0, 0, 0, 0.12)',
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    color: '#374151',
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    marginTop: 8,
  },
  timerContainer: {
    marginTop: 12,
  },
  timerInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: 'rgba(0, 0, 0, 0.12)',
    alignSelf: 'flex-start',
    minWidth: 140,
  },
  timerInput: {
    width: 60,
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
    textAlign: 'center',
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
});
