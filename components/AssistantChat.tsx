import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../contexts/ThemeContext';
import { Habit } from '../types/habit';
import {
  ChatTurn,
  getAssistantKey,
  messageForAssistantFailure,
  runAssistant,
  setAssistantKey,
  transcribeSpeech,
} from '../utils/assistant';
import { startListening, stopListening } from '../utils/assistantListen';
import { speakReply, stopSpeaking } from '../utils/assistantSpeak';
import { HabitDraft } from '../utils/assistantTools';
import { TodoDraft } from './TodoComposer';

export function AssistantSheet({
  open,
  habits,
  onClose,
  onUpdateHabit,
  onCreateTodo,
  onCreateHabit,
  onSetCompleted,
  onDelete,
}: {
  open: boolean;
  habits: Habit[];
  onClose: () => void;
  onUpdateHabit: (habit: Habit) => void;
  onCreateTodo: (draft: TodoDraft) => void;
  onCreateHabit: (draft: HabitDraft) => void;
  onSetCompleted: (habitId: string, date: string, completed: boolean) => void;
  onDelete: (habitId: string) => void;
}) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollView>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([
    { role: 'assistant', text: 'I can create, edit, delete, or mark habits and tasks done.' },
  ]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [keyOpen, setKeyOpen] = useState(false);
  const [keyValue, setKeyValue] = useState('');
  const [hasKey, setHasKey] = useState(false);

  useEffect(() => {
    if (!open) return;
    getAssistantKey().then((value) => {
      setHasKey(!!value);
      setKeyValue(value);
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: true }));
  }, [open, turns, busy, listening]);

  const send = async (text: string) => {
    const prompt = text.trim();
    if (!prompt || busy) return;
    setDraft('');
    setTurns((current) => [...current, { role: 'user', text: prompt }]);
    setBusy(true);
    try {
      const reply = await runAssistant(turns, prompt, habits, {
        onUpdate: onUpdateHabit,
        onDelete,
        onCreateTodo,
        onCreateHabit,
        onSetCompleted,
      });
      setTurns((current) => [...current, { role: 'assistant', text: reply }]);
      speakReply(reply);
    } catch (error) {
      const message = messageForAssistantFailure(error);
      console.error('[Habidisc AI] sheet send failed', error);
      setTurns((current) => [...current, { role: 'assistant', text: message }]);
      speakReply(message);
    } finally {
      setBusy(false);
    }
  };

  const toggleListen = async () => {
    if (busy) return;
    try {
      if (listening) {
        setListening(false);
        const uri = await stopListening();
        if (!uri) return;
        setBusy(true);
        const spoken = await transcribeSpeech(uri);
        setBusy(false);
        if (spoken) await send(spoken);
        else setTurns((current) => [...current, { role: 'assistant', text: 'I need an API key before I can hear you.' }]);
        return;
      }
      stopSpeaking();
      const issue = await startListening();
      if (issue === 'denied') {
        setTurns((current) => [...current, { role: 'assistant', text: 'Microphone permission is needed to listen.' }]);
        return;
      }
      if (issue === 'missing') {
        setTurns((current) => [...current, { role: 'assistant', text: 'Listening is not available on this build yet.' }]);
        return;
      }
      setListening(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    } catch {
      setListening(false);
      setBusy(false);
      setTurns((current) => [...current, { role: 'assistant', text: 'Listening is not available on this build yet.' }]);
    }
  };

  const saveKey = async () => {
    await setAssistantKey(keyValue);
    setHasKey(!!keyValue.trim());
    setKeyOpen(false);
    Haptics.selectionAsync().catch(() => {});
  };

  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.sheet, { backgroundColor: theme.colors.bg, paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 10) }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheetHead}>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close assistant">
            <Ionicons name="close" size={24} color={theme.colors.text} />
          </Pressable>
          <Text style={[styles.sheetTitle, { color: theme.colors.text, fontFamily: 'Fraunces_600SemiBold' }]}>
            Habidisc AI
          </Text>
          <Pressable onPress={() => setKeyOpen((openKey) => !openKey)} hitSlop={10} accessibilityLabel="API key">
            <Ionicons name={hasKey ? 'key' : 'key-outline'} size={20} color={hasKey ? theme.colors.primary : theme.colors.textMuted} />
          </Pressable>
        </View>
        {keyOpen ? (
          <View style={[styles.keyRow, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
            <TextInput
              value={keyValue}
              onChangeText={setKeyValue}
              placeholder="Paste API key"
              placeholderTextColor={theme.colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              style={[styles.keyInput, { color: theme.colors.text }]}
            />
            <Pressable onPress={saveKey} accessibilityLabel="Save API key">
              <Text style={[styles.keySave, { color: theme.colors.primary }]}>Save</Text>
            </Pressable>
          </View>
        ) : null}
        <ScrollView ref={scroll} style={styles.thread} contentContainerStyle={styles.threadInner} keyboardShouldPersistTaps="handled">
          {turns.map((turn, index) => (
            <View
              key={`${turn.role}-${index}`}
              style={[
                styles.bubble,
                turn.role === 'user'
                  ? [styles.userBubble, { backgroundColor: theme.colors.primary }]
                  : [styles.botBubble, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }],
              ]}
            >
              <Text style={[styles.bubbleText, { color: turn.role === 'user' ? '#FFFEF8' : theme.colors.text }]}>
                {turn.text}
              </Text>
            </View>
          ))}
          {busy ? <Text style={[styles.status, { color: theme.colors.textMuted }]}>Thinking…</Text> : null}
          {listening ? <Text style={[styles.status, { color: theme.colors.primary }]}>Listening… tap the mic to stop</Text> : null}
        </ScrollView>
        <View style={[styles.composer, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
          <Pressable
            onPress={toggleListen}
            style={[styles.listen, { backgroundColor: listening ? theme.colors.primary : theme.colors.text }]}
            accessibilityLabel={listening ? 'Stop listening' : 'Listen'}
          >
            <Ionicons name={listening ? 'stop' : 'mic'} size={18} color="#FFFEF8" />
          </Pressable>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Ask Habidisc"
            placeholderTextColor={theme.colors.textMuted}
            style={[styles.input, { color: theme.colors.text }]}
            editable={!busy && !listening}
            onSubmitEditing={() => send(draft)}
            returnKeyType="send"
          />
          <Pressable onPress={() => send(draft)} disabled={busy || !draft.trim()} accessibilityLabel="Send">
            <Ionicons name="arrow-up-circle" size={32} color={draft.trim() ? theme.colors.primary : theme.colors.border} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    flex: 1,
    paddingHorizontal: 16,
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sheetTitle: {
    fontSize: 20,
    letterSpacing: -0.3,
  },
  keyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  keyInput: {
    flex: 1,
    height: 42,
    fontSize: 14,
  },
  keySave: {
    fontWeight: '700',
    fontSize: 14,
  },
  thread: {
    flex: 1,
  },
  threadInner: {
    paddingBottom: 16,
    gap: 10,
  },
  bubble: {
    maxWidth: '86%',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  userBubble: {
    alignSelf: 'flex-end',
  },
  botBubble: {
    alignSelf: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
  },
  bubbleText: {
    fontSize: 15,
    lineHeight: 21,
  },
  status: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 4,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 24,
    paddingLeft: 6,
    paddingRight: 8,
    paddingVertical: 6,
  },
  listen: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 8,
  },
});
