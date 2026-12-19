import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import { Inter_400Regular, Inter_500Medium } from '@expo-google-fonts/inter';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useFonts } from 'expo-font';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../contexts/ThemeContext';
import { ChatbotIcon } from './ChatbotIcon';
import { Habit } from '../types/habit';
import {
  AssistantSubscription,
  ChatTurn,
  extractDeadlineTodosFromPaste,
  messageForAssistantFailure,
  notifyAssistantTokenLimit,
  runAssistant,
} from '../utils/assistant';
import { buildDeadlineImportPreviewFromDrafts, looksLikeDeadlinePaste } from '../utils/deadlineImport';
import { stopSpeaking } from '../utils/assistantSpeak';
import { AssistantFocus, HabitDraft } from '../utils/assistantTools';
import { TodoDraft } from './TodoComposer';

type CoachTurn = ChatTurn & { deadlineDrafts?: TodoDraft[] };

function splitWords(text: string): string[] {
  if (!text) return [];
  return text.match(/\S+\s*/g) ?? [text];
}

function AnimatedAssistantReply({
  text,
  animate,
  style,
  onReveal,
}: {
  text: string;
  animate: boolean;
  style: StyleProp<TextStyle>;
  onReveal?: () => void;
}) {
  const words = useMemo(() => splitWords(text), [text]);
  const [visibleCount, setVisibleCount] = useState(animate ? 0 : words.length);
  const onRevealRef = useRef(onReveal);
  onRevealRef.current = onReveal;

  useEffect(() => {
    if (!animate) {
      setVisibleCount(words.length);
      return;
    }
    setVisibleCount(0);
    if (!words.length) return;
    const ms = words.length > 80 ? 20 : words.length > 40 ? 28 : 38;
    let i = 0;
    const id = setInterval(() => {
      i += 1;
      setVisibleCount(i);
      onRevealRef.current?.();
      if (i >= words.length) clearInterval(id);
    }, ms);
    return () => clearInterval(id);
  }, [animate, text, words.length]);

  const visible = words.slice(0, visibleCount).join('');
  return <Text style={style}>{visible}</Text>;
}

type Props = {
  sheetOpen: boolean;
  onCloseSheet: () => void;
  habits: Habit[];
  onUpdateHabit: (habit: Habit) => void;
  onCreateTodo: (draft: TodoDraft) => void;
  onCreateTodos: (drafts: TodoDraft[]) => void;
  onCreateHabit: (draft: HabitDraft) => void;
  onSetCompleted: (habitId: string, date: string, completed: boolean) => void;
  onSetCompletedMany?: (updates: Array<{ habitId: string; date: string; completed: boolean }>) => void;
  onDelete: (habitId: string) => void;
  onDeleteMany?: (habitIds: string[]) => void;
  focus?: AssistantFocus;
  /** Sync FAB equalizer when chat stops TTS (e.g. sheet open). */
  onBriefingSpeechChange?: (speaking: boolean) => void;
  assistantBilling?: AssistantSubscription;
  onUpgradePrompt?: () => void;
};

export function HabiCoach({
  sheetOpen,
  onCloseSheet,
  habits,
  onUpdateHabit,
  onCreateTodo,
  onCreateTodos,
  onCreateHabit,
  onSetCompleted,
  onSetCompletedMany,
  onDelete,
  onDeleteMany,
  focus,
  onBriefingSpeechChange,
  assistantBilling,
  onUpgradePrompt,
}: Props) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [fontsLoaded] = useFonts({
    Fraunces_600SemiBold,
    Inter_400Regular,
    Inter_500Medium,
  });
  const [turns, setTurns] = useState<CoachTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const scrollToEnd = () => {
    requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: true }));
  };

  useEffect(() => {
    if (!sheetOpen) return;
    stopSpeaking();
    onBriefingSpeechChange?.(false);
    setTurns([]);
    setDraft('');
    setBusy(false);
  }, [sheetOpen, onBriefingSpeechChange]);

  useEffect(() => {
    scrollToEnd();
  }, [turns, busy]);

  const closeSheet = () => {
    stopSpeaking();
    onCloseSheet();
  };

  const confirmDeadlineImport = (drafts: TodoDraft[], turnIndex: number) => {
    onCreateTodos(drafts);
    const line = `Added ${drafts.length} task${drafts.length === 1 ? '' : 's'} from your deadline list.`;
    setTurns((current) => current.map((turn, index) => (
      index === turnIndex ? { role: 'assistant', text: line } : turn
    )));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  const cancelDeadlineImport = (turnIndex: number) => {
    setTurns((current) => current.map((turn, index) => (
      index === turnIndex ? { role: 'assistant', text: 'Import cancelled.' } : turn
    )));
  };

  const send = async (text: string) => {
    const prompt = text.trim();
    if (!prompt || busy) return;
    if (looksLikeDeadlinePaste(prompt)) {
      setDraft('');
      setTurns((t) => [...t, { role: 'user', text: '[Deadline list]' }]);
      setBusy(true);
      try {
        const importDrafts = await extractDeadlineTodosFromPaste(prompt, assistantBilling);
        if (!importDrafts.length) {
          setTurns((t) => [
            ...t,
            {
              role: 'assistant',
              text: "I couldn't pull tasks out of that paste. Try keeping date headers and one assignment per bullet.",
            },
          ]);
          return;
        }
        const preview = buildDeadlineImportPreviewFromDrafts(importDrafts);
        setTurns((t) => [
          ...t,
          {
            role: 'assistant',
            text: `I found ${importDrafts.length} tasks:\n\n${preview}`,
            deadlineDrafts: importDrafts,
          },
        ]);
      } catch (error) {
        const message = messageForAssistantFailure(error);
        notifyAssistantTokenLimit(error, onUpgradePrompt);
        setTurns((t) => [...t, { role: 'assistant', text: message }]);
      } finally {
        setBusy(false);
      }
      return;
    }
    setDraft('');
    setTurns((t) => [...t, { role: 'user', text: prompt }]);
    setBusy(true);
    try {
      const reply = await runAssistant(turns, prompt, habits, {
        onUpdate: onUpdateHabit,
        onDelete,
        onDeleteMany,
        onCreateTodo,
        onCreateTodos,
        onCreateHabit,
        onSetCompleted,
        onSetCompletedMany,
      }, focus, assistantBilling);
      setTurns((t) => [...t, { role: 'assistant', text: reply }]);
    } catch (error) {
      const message = messageForAssistantFailure(error);
      notifyAssistantTokenLimit(error, onUpgradePrompt);
      setTurns((t) => [...t, { role: 'assistant', text: message }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={sheetOpen} transparent animationType="fade" onRequestClose={closeSheet}>
      <View style={styles.sheetRoot}>
        <Pressable style={styles.backdrop} onPress={closeSheet} accessibilityLabel="Close" />
        <KeyboardAvoidingView
          style={[styles.float, { paddingBottom: Math.max(insets.bottom, 8), maxHeight: '88%' }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
        <View style={[styles.card, { backgroundColor: theme.colors.bg, borderColor: theme.colors.border }]}>
          <View style={styles.head}>
            <View style={styles.titleRow}>
              <ChatbotIcon size={22} color={theme.colors.primary} />
              <Text
                style={[
                  styles.title,
                  { color: theme.colors.text },
                  fontsLoaded && styles.titleFont,
                ]}
              >
                Habi
              </Text>
            </View>
            <Pressable onPress={closeSheet} hitSlop={8}>
              <Ionicons name="chevron-down" size={24} color={theme.colors.text} />
            </Pressable>
          </View>

          <ScrollView ref={scroll} style={styles.thread} contentContainerStyle={styles.threadInner} keyboardShouldPersistTaps="handled">
            {turns.map((turn, index) => (
              <View key={`${turn.role}-${index}`}>
                <View
                  style={[
                    styles.bubble,
                    turn.role === 'user'
                      ? [styles.userBubble, { backgroundColor: theme.colors.primary }]
                      : [styles.botBubble, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }],
                  ]}
                >
                  {turn.role === 'assistant' ? (
                    <AnimatedAssistantReply
                      text={turn.text}
                      animate={index === turns.length - 1}
                      onReveal={scrollToEnd}
                      style={[
                        styles.bubbleText,
                        fontsLoaded && styles.bubbleFont,
                        { color: theme.colors.text },
                      ]}
                    />
                  ) : (
                    <Text
                      style={[
                        styles.bubbleText,
                        fontsLoaded && styles.bubbleFont,
                        { color: '#FFFEF8' },
                      ]}
                    >
                      {turn.text}
                    </Text>
                  )}
                </View>
                {turn.deadlineDrafts ? (
                  <View style={styles.importActions}>
                    <Pressable
                      onPress={() => confirmDeadlineImport(turn.deadlineDrafts!, index)}
                      style={[styles.confirmBtn, { backgroundColor: theme.colors.primary }]}
                      accessibilityRole="button"
                      accessibilityLabel={`Add ${turn.deadlineDrafts.length} to-dos`}
                    >
                      <Text style={styles.confirmBtnText}>Add {turn.deadlineDrafts.length} to-dos</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => cancelDeadlineImport(index)}
                      style={[styles.cancelBtn, { borderColor: theme.colors.border }]}
                      accessibilityRole="button"
                      accessibilityLabel="Cancel import"
                    >
                      <Text style={[styles.cancelBtnText, { color: theme.colors.textMuted }]}>Cancel</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ))}
            {busy ? (
              <Text style={[styles.status, fontsLoaded && styles.bubbleFont, { color: theme.colors.textMuted }]}>
                Thinking…
              </Text>
            ) : null}
          </ScrollView>

          <View style={[styles.composer, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Ask or paste deadlines…"
              placeholderTextColor={theme.colors.textMuted}
              style={[styles.input, fontsLoaded && styles.inputFont, { color: theme.colors.text }]}
              editable={!busy}
              multiline
              onSubmitEditing={() => send(draft)}
              returnKeyType="send"
            />
            <Pressable onPress={() => send(draft)} disabled={busy || !draft.trim()}>
              <Ionicons name="arrow-up-circle" size={32} color={draft.trim() ? theme.colors.primary : theme.colors.border} />
            </Pressable>
          </View>
        </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheetRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(27, 58, 47, 0.35)',
  },
  float: {
    width: '100%',
    alignSelf: 'stretch',
  },
  card: {
    width: '100%',
    alignSelf: 'stretch',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderBottomWidth: 0,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 320,
    maxHeight: '100%',
    paddingTop: 12,
    paddingHorizontal: 14,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 22,
    letterSpacing: -0.35,
  },
  titleFont: {
    fontFamily: 'Fraunces_600SemiBold',
  },
  thread: { flex: 1, maxHeight: 340 },
  threadInner: { paddingVertical: 8, gap: 8 },
  bubble: {
    maxWidth: '92%',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  userBubble: { alignSelf: 'flex-end' },
  botBubble: { alignSelf: 'flex-start', borderWidth: StyleSheet.hairlineWidth },
  bubbleText: { fontSize: 15, lineHeight: 22 },
  bubbleFont: {
    fontFamily: 'Inter_400Regular',
  },
  importActions: {
    alignSelf: 'flex-start',
    gap: 8,
    marginTop: 4,
    marginBottom: 4,
    maxWidth: '92%',
  },
  confirmBtn: {
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  confirmBtnText: { color: '#FFFEF8', fontSize: 14, fontFamily: 'Inter_500Medium' },
  cancelBtn: {
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 14,
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  cancelBtnText: { fontSize: 13, fontFamily: 'Inter_500Medium' },
  status: { fontSize: 13, paddingHorizontal: 4 },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 8,
    marginBottom: 4,
  },
  input: { flex: 1, fontSize: 15, maxHeight: 120 },
  inputFont: { fontFamily: 'Inter_400Regular' },
});