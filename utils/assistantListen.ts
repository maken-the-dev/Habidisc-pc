import { requireOptionalNativeModule } from 'expo-modules-core';
import { prepareSpeechPlayback } from './assistantSpeak';

type Recorder = {
  uri: string | null;
  prepareToRecordAsync: () => Promise<void>;
  record: () => void;
  stop: () => Promise<void>;
};

let recorder: Recorder | null = null;

export async function startListening(): Promise<'missing' | 'denied' | null> {
  if (!requireOptionalNativeModule('ExpoAudio')) return 'missing';
  const audio = require('expo-audio') as typeof import('expo-audio') & {
    AudioModule?: { AudioRecorder: new (options: object) => Recorder };
  };
  const permission = await audio.requestRecordingPermissionsAsync();
  if (!permission.granted) return 'denied';
  await audio.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
  const AudioModule = (audio as { AudioModule?: { AudioRecorder: new (options: object) => Recorder } }).AudioModule
    ?? require('expo-audio/build/AudioModule').default;
  recorder = new AudioModule.AudioRecorder(audio.RecordingPresets.HIGH_QUALITY);
  await recorder.prepareToRecordAsync();
  recorder.record();
  return null;
}

export async function stopListening(): Promise<string | null> {
  if (!recorder) return null;
  await recorder.stop();
  const uri = recorder.uri;
  recorder = null;
  await prepareSpeechPlayback();
  return uri;
}
