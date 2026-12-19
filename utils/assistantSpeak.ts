import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

function speech() {
  if (Platform.OS === 'web') {
    try {
      return require('expo-speech') as typeof import('expo-speech');
    } catch {
      return null;
    }
  }
  if (!requireOptionalNativeModule('ExpoSpeech')) {
    console.error('[Habidisc AI] TTS native module missing — stop expo, run npx expo run:android again');
    return null;
  }
  return require('expo-speech') as typeof import('expo-speech');
}

let cachedHumanVoice: string | undefined;
let voiceLookupDone = false;

function voiceNaturalScore(name: string, quality?: string): number {
  const n = name.toLowerCase();
  let score = 0;
  if (quality === 'Enhanced') score += 8;
  if (n.includes('neural')) score += 6;
  if (n.includes('-network') || n.endsWith('network')) score += 6;
  if (/en-us-x-[a-z]{3}/.test(n)) score += 5;
  if (n.includes('enhanced') || n.includes('premium') || n.includes('wavenet')) score += 4;
  if (n.includes('natural')) score += 3;
  if (n.includes('samantha') || n.includes('karen') || n.includes('daniel') || n.includes('nicky')) {
    score += 4;
  }
  if (n.includes('en-us') || n.includes('en_us')) score += 2;
  if (n.includes('robot') || n.includes('compact')) score -= 6;
  if (n.includes('language') && !n.includes('-x-')) score -= 5;
  if (n.includes('espeak') || n.includes('pico')) score -= 8;
  return score;
}

const MIN_VOICE_SCORE = 3;

function pickEnglishVoices(voices: { language?: string; name: string; identifier: string }[]) {
  const norm = (lang: string) => lang.toLowerCase().replace('_', '-');
  const enUs = voices.filter((v) => norm(v.language || '').startsWith('en-us'));
  if (enUs.length) return enUs;
  return voices.filter((v) => norm(v.language || '').startsWith('en'));
}

async function resolveHumanVoice(): Promise<string | undefined> {
  /** Custom voice + getVoices() can NPE on Android when the engine is not ready. */
  if (Platform.OS === 'android') return undefined;
  if (voiceLookupDone) return cachedHumanVoice;
  voiceLookupDone = true;
  const Speech = speech();
  if (!Speech?.getAvailableVoicesAsync) return undefined;
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    const en = pickEnglishVoices(voices);
    if (!en.length) return undefined;
    en.sort((a, b) => {
      const diff =
        voiceNaturalScore(b.name, b.quality) - voiceNaturalScore(a.name, a.quality);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name);
    });
    const top = en[0];
    const topScore = voiceNaturalScore(top.name, top.quality);
    if (topScore >= MIN_VOICE_SCORE) {
      cachedHumanVoice = top.identifier;
    }
    if (__DEV__) {
      console.log(
        '[Habidisc AI] TTS voice',
        cachedHumanVoice ? top.name : '(system default)',
        topScore,
      );
    }
  } catch (error) {
    console.warn('[Habidisc AI] TTS voice lookup', error);
  }
  return cachedHumanVoice;
}

export async function prepareSpeechPlayback() {
  if (!requireOptionalNativeModule('ExpoAudio')) return;
  try {
    const audio = require('expo-audio') as typeof import('expo-audio');
    await audio.setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
      interruptionMode: 'duckOthers',
      shouldRouteThroughEarpiece: false,
      shouldPlayInBackground: false,
    });
  } catch (error) {
    console.warn('[Habidisc AI] audio mode before TTS', error);
  }
}

export function stopSpeaking() {
  speech()?.stop();
}

function speakableWording(text: string) {
  return text
    .replace(/\bto-dos\b/gi, 'tasks')
    .replace(/\bto-do\b/gi, 'task');
}

/** Conversational TTS — assistant replies and briefings only (rate 1.0 = platform normal). */
export async function speakReply(text: string): Promise<void> {
  const spoken = speakableWording(text).replace(/\s+/g, ' ').trim();
  if (!spoken) return;
  const Speech = speech();
  if (!Speech) return;

  await prepareSpeechPlayback();

  if (Platform.OS === 'android' && Speech.isSpeakingAsync) {
    try {
      await Speech.isSpeakingAsync();
    } catch {
      /* warm TextToSpeech init */
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }

  const voice = await resolveHumanVoice();

  Speech.stop();

  const pitch = 1.0;
  /** Expo maps 1.0 to each platform's normal speech rate (was ~0.86 — too slow on Android). */
  const rate = Platform.OS === 'android' ? 1.02 : 1.0;

  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timer = setTimeout(done, Math.min(22000, spoken.length * 65 + 1200));
    const baseOptions = {
      language: 'en-US',
      pitch,
      rate,
      useApplicationAudioSession: false as const,
    };
    const withVoice = voice ? { ...baseOptions, voice } : baseOptions;

    const runSpeak = (options: typeof baseOptions & { voice?: string }) => {
      Speech.speak(spoken, {
        ...options,
        onStart: () => {
          console.log('[Habidisc AI] TTS started');
        },
        onDone: () => {
          clearTimeout(timer);
          done();
        },
        onStopped: () => {
          clearTimeout(timer);
          done();
        },
        onError: (error) => {
          if (options.voice) {
            console.warn('[Habidisc AI] TTS retry without voice', error);
            runSpeak(baseOptions);
            return;
          }
          console.error('[Habidisc AI] TTS error', error);
          clearTimeout(timer);
          done();
        },
      });
    };

    try {
      runSpeak(withVoice);
    } catch (error) {
      console.error('[Habidisc AI] TTS speak failed', error);
      clearTimeout(timer);
      done();
    }
  });
}