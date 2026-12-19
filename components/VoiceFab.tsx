import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useAppTheme } from '../contexts/ThemeContext';
import { Habit } from '../types/habit';
import {
  AssistantSubscription,
  ChatTurn,
  messageForAssistantFailure,
  notifyAssistantTokenLimit,
  runAssistant,
  transcribeSpeech,
} from '../utils/assistant';
import { startListening, stopListening } from '../utils/assistantListen';
import { speakReply, stopSpeaking } from '../utils/assistantSpeak';
import { AssistantFocus, HabitDraft } from '../utils/assistantTools';
import { ChatbotIcon } from './ChatbotIcon';
import { TodoDraft } from './TodoComposer';

type Mode = 'idle' | 'listening' | 'thinking' | 'speaking';

const PHASE: Record<Mode, number> = {
  idle: 0,
  listening: 1,
  thinking: 2,
  speaking: 3,
};

function ThinkingDots({ active }: { active: boolean }) {
  const a = useSharedValue(0);
  useEffect(() => {
    if (!active) {
      a.value = withTiming(0, { duration: 120 });
      return;
    }
    a.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 380, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 380, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [active, a]);
  const d1 = useAnimatedStyle(() => ({
    opacity: interpolate(a.value, [0, 1], [0.35, 1]),
    transform: [{ translateY: interpolate(a.value, [0, 1], [0, -3]) }],
  }));
  const d2 = useAnimatedStyle(() => ({
    opacity: interpolate(a.value, [0, 0.5, 1], [0.5, 1, 0.5]),
    transform: [{ translateY: interpolate(a.value, [0, 0.5, 1], [0, -4, 0]) }],
  }));
  const d3 = useAnimatedStyle(() => ({
    opacity: interpolate(a.value, [0, 1], [1, 0.35]),
    transform: [{ translateY: interpolate(a.value, [0, 1], [-3, 0]) }],
  }));
  return (
    <View style={styles.dots}>
      <Animated.View style={[styles.dot, d1]} />
      <Animated.View style={[styles.dot, d2]} />
      <Animated.View style={[styles.dot, d3]} />
    </View>
  );
}

function FabPhaseVisual({
  phase,
  voiceOut,
}: {
  phase: Mode;
  voiceOut: boolean;
}) {
  const progress = useSharedValue(PHASE[phase]);

  useEffect(() => {
    const target = voiceOut && phase !== 'listening' ? PHASE.speaking : PHASE[phase];
    progress.value = withTiming(target, {
      duration: 340,
      easing: Easing.inOut(Easing.cubic),
    });
  }, [phase, voiceOut, progress]);

  const iconStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.55], [1, 0], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(progress.value, [0, 0.6], [1, 0.82], Extrapolation.CLAMP) }],
  }));
  const listenStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.7, 1.15, 1.45], [0, 1, 0], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(progress.value, [0.9, 1.2], [0.92, 1], Extrapolation.CLAMP) }],
  }));
  const dotsStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [1.35, 1.85, 2.55], [0, 1, 0], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(progress.value, [1.5, 2], [0.9, 1], Extrapolation.CLAMP) }],
  }));
  const eqStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [1.85, 2.35, 3], [0, 1, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(progress.value, [2, 2.5], [0.88, 1], Extrapolation.CLAMP) }],
  }));

  const eqPeak = voiceOut ? 24 : 14;

  return (
    <View style={styles.phaseStack}>
      <Animated.View style={[styles.phaseLayer, iconStyle]}>
        <ChatbotIcon size={26} color="#FFFCF8" />
      </Animated.View>
      <Animated.View style={[styles.phaseLayer, listenStyle]} pointerEvents="none">
        <Ionicons name="mic" size={24} color="#FFFCF8" />
      </Animated.View>
      <Animated.View style={[styles.phaseLayer, dotsStyle]} pointerEvents="none">
        <ThinkingDots active={phase === 'thinking' && !voiceOut} />
      </Animated.View>
      <Animated.View style={[styles.phaseLayer, eqStyle]} pointerEvents="none">
        <View style={styles.eq}>
          <EqBar active delay={40} peak={eqPeak} />
          <EqBar active delay={90} peak={eqPeak + 2} />
          <EqBar active delay={20} peak={eqPeak - 2} />
          <EqBar active delay={70} peak={eqPeak + 1} />
          <EqBar active delay={50} peak={eqPeak} />
        </View>
      </Animated.View>
    </View>
  );
}

function ListenSendPulse({ active, children }: { active: boolean; children: React.ReactNode }) {
  const scale = useSharedValue(1);
  useEffect(() => {
    if (!active) {
      scale.value = withTiming(1, { duration: 160 });
      return;
    }
    scale.value = withRepeat(
      withSequence(
        withTiming(1.06, { duration: 520, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 520, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [active, scale]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return <Animated.View style={anim}>{children}</Animated.View>;
}

function NudgePulse({ active, children }: { active: boolean; children: React.ReactNode }) {
  const scale = useSharedValue(1);
  useEffect(() => {
    if (!active) {
      scale.value = withTiming(1, { duration: 200 });
      return;
    }
    scale.value = withRepeat(
      withSequence(
        withTiming(1.07, { duration: 520, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 520, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [active, scale]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return <Animated.View style={anim}>{children}</Animated.View>;
}

function EqBar({ active, delay, peak }: { active: boolean; delay: number; peak: number }) {
  const height = useSharedValue(5);
  useEffect(() => {
    if (!active) {
      height.value = withTiming(5, { duration: 160 });
      return;
    }
    height.value = withRepeat(
      withSequence(
        withTiming(5, { duration: delay, easing: Easing.inOut(Easing.quad) }),
        withTiming(peak, { duration: 160 + delay * 0.4, easing: Easing.inOut(Easing.quad) }),
        withTiming(8, { duration: 140, easing: Easing.inOut(Easing.quad) }),
        withTiming(peak * 0.7, { duration: 180, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
  }, [active, delay, height, peak]);
  const style = useAnimatedStyle(() => ({
    height: height.value,
    opacity: interpolate(height.value, [5, peak], [0.45, 1]),
  }));
  return <Animated.View style={[styles.eqBar, style]} />;
}

export function VoiceFab({
  habits,
  bottom,
  hidden,
  onUpdateHabit,
  onCreateTodo,
  onCreateTodos,
  onCreateHabit,
  onSetCompleted,
  onSetCompletedMany,
  onDelete,
  onDeleteMany,
  focus,
  onOpenCoach,
  externalSpeaking,
  onStopExternalSpeech,
  showBriefingNudge,
  onPlayBriefing,
  onDismissBriefingNudge,
  assistantBilling,
  onUpgradePrompt,
}: {
  habits: Habit[];
  bottom: number;
  hidden?: boolean;
  focus?: AssistantFocus;
  assistantBilling?: AssistantSubscription;
  onUpgradePrompt?: () => void;
  onOpenCoach?: () => void;
  /** Launch briefing or other TTS outside this FAB. */
  externalSpeaking?: boolean;
  onStopExternalSpeech?: () => void;
  /** Yellow ! + highlighted coach: tap to hear day brief (once per app open). */
  showBriefingNudge?: boolean;
  onPlayBriefing?: () => void;
  onDismissBriefingNudge?: () => void;
  onUpdateHabit: (habit: Habit) => void;
  onCreateTodo: (draft: TodoDraft) => void;
  onCreateTodos?: (drafts: TodoDraft[]) => void;
  onCreateHabit: (draft: HabitDraft) => void;
  onSetCompleted: (habitId: string, date: string, completed: boolean) => void;
  onSetCompletedMany?: (updates: Array<{ habitId: string; date: string; completed: boolean }>) => void;
  onDelete: (habitId: string) => void;
  onDeleteMany?: (habitIds: string[]) => void;
}) {
  const { theme } = useAppTheme();
  const [mode, setMode] = useState<Mode>('idle');
  const [caption, setCaption] = useState('');
  const modeRef = useRef<Mode>('idle');
  const turns = useRef<ChatTurn[]>([]);
  const holdOpenedCoachRef = useRef(false);
  const listenRow = useSharedValue(0);
  const captionOpacity = useSharedValue(0);
  modeRef.current = mode;

  useEffect(() => {
    listenRow.value = withSpring(mode === 'listening' ? 1 : 0, {
      damping: 18,
      stiffness: 220,
      mass: 0.7,
    });
  }, [mode, listenRow]);

  useEffect(() => {
    const show = Boolean(caption) || mode === 'listening' || mode === 'thinking';
    captionOpacity.value = withTiming(show ? 1 : 0, { duration: 240 });
  }, [caption, mode, captionOpacity]);

  const listenRowStyle = useAnimatedStyle(() => ({
    opacity: listenRow.value,
    transform: [
      { translateX: interpolate(listenRow.value, [0, 1], [28, 0], Extrapolation.CLAMP) },
      { scale: interpolate(listenRow.value, [0, 1], [0.92, 1], Extrapolation.CLAMP) },
    ],
  }));

  const mainFabStyle = useAnimatedStyle(() => ({
    opacity: interpolate(listenRow.value, [0, 0.35], [1, 0], Extrapolation.CLAMP),
    transform: [
      { scale: interpolate(listenRow.value, [0, 1], [1, 0.88], Extrapolation.CLAMP) },
      { translateX: interpolate(listenRow.value, [0, 1], [0, 12], Extrapolation.CLAMP) },
    ],
  }));

  const captionAnimStyle = useAnimatedStyle(() => ({
    opacity: captionOpacity.value,
    transform: [{ translateY: interpolate(captionOpacity.value, [0, 1], [6, 0]) }],
  }));

  const openCoachFromHold = () => {
    if (!onOpenCoach) return;
    holdOpenedCoachRef.current = true;
    stopSpeaking();
    onStopExternalSpeech?.();
    onDismissBriefingNudge?.();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    onOpenCoach();
  };

  const playBriefingTap = () => {
    if (!onPlayBriefing) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onPlayBriefing();
  };

  const setPhase = (next: Mode) => {
    modeRef.current = next;
    setMode(next);
  };

  useEffect(() => {
    return () => {
      stopSpeaking();
      if (modeRef.current === 'listening') stopListening().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!caption) return;
    const delay = mode === 'speaking' || externalSpeaking ? 8000 : 5000;
    const id = setTimeout(() => setCaption(''), delay);
    return () => clearTimeout(id);
  }, [caption, mode, externalSpeaking]);

  const discard = async () => {
    if (modeRef.current !== 'listening') return;
    Haptics.selectionAsync().catch(() => {});
    setPhase('idle');
    setCaption('');
    await stopListening();
  };

  const send = async () => {
    if (modeRef.current !== 'listening') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setPhase('thinking');
    setCaption('');
    try {
      const uri = await stopListening();
      if (!uri) {
        setPhase('idle');
        setCaption('');
        return;
      }
      const spoken = await transcribeSpeech(uri, assistantBilling);
      if (!spoken) {
        setCaption('I could not hear that.');
        setPhase('idle');
        return;
      }
      const reply = await runAssistant(turns.current, spoken, habits, {
        onUpdate: onUpdateHabit,
        onDelete,
        onDeleteMany,
        onCreateTodo,
        onCreateTodos,
        onCreateHabit,
        onSetCompleted,
        onSetCompletedMany,
      }, focus, assistantBilling);
      const userTurn: ChatTurn = { role: 'user', text: spoken };
      const assistantTurn: ChatTurn = { role: 'assistant', text: reply };
      turns.current = [...turns.current, userTurn, assistantTurn].slice(-8);
      setCaption(reply);
      setPhase('speaking');
      await speakReply(reply);
      if (modeRef.current === 'speaking') setPhase('idle');
    } catch (error) {
      const message = messageForAssistantFailure(error);
      console.error('[Habidisc AI] voice send failed', error);
      notifyAssistantTokenLimit(error, onUpgradePrompt);
      setCaption(message);
      setPhase('speaking');
      await speakReply(message);
      if (modeRef.current === 'speaking') setPhase('idle');
    }
  };

  const stopSpeech = () => {
    Haptics.selectionAsync().catch(() => {});
    stopSpeaking();
    onStopExternalSpeech?.();
    if (modeRef.current === 'speaking') {
      setPhase('idle');
    }
  };

  const start = async () => {
    if (holdOpenedCoachRef.current) {
      holdOpenedCoachRef.current = false;
      return;
    }
    if (modeRef.current !== 'idle') return;
    stopSpeaking();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    const issue = await startListening();
    if (issue === 'denied') {
      setCaption('Microphone permission is needed.');
      setPhase('idle');
      return;
    }
    if (issue === 'missing') {
      setCaption('Listening is not available on this build yet.');
      setPhase('idle');
      return;
    }
    setCaption('');
    setPhase('listening');
  };

  if (hidden) return null;

  const voiceOut = mode === 'speaking' || !!externalSpeaking;
  const nudge = !!showBriefingNudge && mode === 'idle' && !voiceOut && !caption;
  const visualPhase: Mode =
    voiceOut && mode !== 'listening' ? 'speaking' : mode;
  const phaseHint =
    mode === 'listening' ? 'Listening…' : mode === 'thinking' ? 'Thinking…' : null;
  const bubbleText = caption || phaseHint;

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      {bubbleText ? (
        <Animated.View style={captionAnimStyle}>
          <Text
            style={[
              phaseHint && !caption ? styles.statusHint : styles.caption,
              {
                color: theme.colors.text,
                backgroundColor: theme.colors.surface,
              },
            ]}
            numberOfLines={phaseHint && !caption ? 1 : 3}
          >
            {bubbleText}
          </Text>
        </Animated.View>
      ) : null}
      <View style={styles.cluster}>
        <Animated.View
          style={[styles.row, styles.listenRow, listenRowStyle]}
          pointerEvents={mode === 'listening' ? 'auto' : 'none'}
        >
          <Pressable
            onPress={discard}
            style={[styles.btn, styles.side, { backgroundColor: '#C45C4A' }]}
            accessibilityRole="button"
            accessibilityLabel="Delete recording"
          >
            <Ionicons name="trash-outline" size={22} color="#FFFCF8" />
          </Pressable>
          <ListenSendPulse active={mode === 'listening'}>
            <Pressable
              onPress={send}
              style={[styles.btn, { backgroundColor: theme.colors.primary }]}
              accessibilityRole="button"
              accessibilityLabel="Send to Habidisc AI"
            >
              <Ionicons name="send" size={22} color="#FFFCF8" />
            </Pressable>
          </ListenSendPulse>
        </Animated.View>
        <Animated.View style={mainFabStyle} pointerEvents={mode === 'listening' ? 'none' : 'auto'}>
          <NudgePulse active={nudge}>
            <Pressable
              onPress={() => {
                if (voiceOut) {
                  if (holdOpenedCoachRef.current) {
                    holdOpenedCoachRef.current = false;
                    return;
                  }
                  stopSpeech();
                  return;
                }
                if (nudge && onPlayBriefing) {
                  playBriefingTap();
                  return;
                }
                start();
              }}
              onLongPress={() => {
                if (voiceOut || (mode === 'idle' && onOpenCoach)) openCoachFromHold();
              }}
              delayLongPress={420}
              disabled={mode === 'thinking' && !voiceOut}
              style={[
                styles.btn,
                { backgroundColor: theme.colors.primary },
                nudge && styles.btnNudge,
              ]}
              accessibilityRole="button"
              accessibilityLabel={nudge ? "Hear today's brief" : voiceOut ? 'Stop speaking' : 'Speak to Habidisc AI'}
              accessibilityHint={nudge ? 'Hold for chat without briefing' : voiceOut ? 'Hold to open Habi chat' : 'Hold for Habi chat'}
            >
              {nudge ? (
                <View style={styles.nudgeBadge} pointerEvents="none">
                  <Text style={styles.nudgeBadgeText}>!</Text>
                </View>
              ) : null}
              <FabPhaseVisual phase={visualPhase} voiceOut={voiceOut} />
            </Pressable>
          </NudgePulse>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    right: 16,
    zIndex: 60,
    elevation: 60,
    alignItems: 'flex-end',
    gap: 10,
  },
  caption: {
    maxWidth: 220,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    fontSize: 12,
    fontWeight: '600',
    overflow: 'hidden',
  },
  statusHint: {
    maxWidth: 200,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 12,
    fontSize: 11,
    fontWeight: '600',
    opacity: 0.92,
    overflow: 'hidden',
  },
  cluster: {
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    minHeight: 58,
  },
  listenRow: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    zIndex: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  phaseStack: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phaseLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 26,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#FFFCF8',
  },
  btn: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#1B3A2F',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 6,
  },
  side: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  btnNudge: {
    borderWidth: 2,
    borderColor: '#FCD34D',
  },
  nudgeBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FDE68A',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    zIndex: 2,
  },
  nudgeBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B45309',
    lineHeight: 12,
    includeFontPadding: false,
  },
  eq: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 26,
    gap: 3,
  },
  eqBar: {
    width: 3.5,
    borderRadius: 2,
    backgroundColor: '#FFFCF8',
  },
});
