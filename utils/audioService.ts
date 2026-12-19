import type { AudioPlayer } from 'expo-audio';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { AppState, type AppStateStatus } from 'react-native';

type AudioApi = typeof import('expo-audio');

const isBackgroundAudioError = (error: unknown): boolean => {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes('AudioFocusNotAcquired') ||
    message.includes('background') ||
    message.includes('Cannot find native module')
  );
};

function loadAudio(): AudioApi | null {
  if (!requireOptionalNativeModule('ExpoAudio')) return null;
  return require('expo-audio') as AudioApi;
}

export class AudioService {
  private static ticks: AudioPlayer[] = [];
  private static clips = new Map<number, AudioPlayer>();
  private static tickCursor = 0;
  private static appState: AppStateStatus = AppState.currentState;
  private static appStateSubscribed = false;

  private static ensureAppStateListener() {
    if (this.appStateSubscribed) return;
    this.appStateSubscribed = true;
    AppState.addEventListener('change', (nextState) => {
      this.appState = nextState;
    });
  }

  private static canPlayAudio(): boolean {
    this.ensureAppStateListener();
    return this.appState === 'active';
  }

  private static replay(player: AudioPlayer) {
    player.seekTo(0).then(() => player.play()).catch(() => {});
  }

  /**
   * Initialize audio settings for the app
   */
  static async initialize() {
    this.ensureAppStateListener();
    const audio = loadAudio();
    if (!audio) return;
    try {
      await audio.setAudioModeAsync({
        allowsRecording: false,
        shouldPlayInBackground: false,
        playsInSilentMode: true,
        interruptionMode: 'duckOthers',
        shouldRouteThroughEarpiece: false,
      });
      this.prepareDayTick();
    } catch (error) {
      if (!isBackgroundAudioError(error)) {
        console.log('Error initializing audio:', error);
      }
    }
  }

  static prepareDayTick() {
    if (this.ticks.length > 0) return;
    const audio = loadAudio();
    if (!audio) return;
    try {
      const source = require('../assets/sfx/disc-scroll.mp3');
      this.ticks = [0, 1, 2].map(() => {
        const player = audio.createAudioPlayer(source);
        player.volume = 0.04;
        return player;
      });
    } catch (error) {
      this.ticks = [];
      if (!isBackgroundAudioError(error)) {
        console.log('Error preparing day tick:', error);
      }
    }
  }

  static playDayTick() {
    if (!this.canPlayAudio()) return;
    if (this.ticks.length === 0) this.prepareDayTick();
    const player = this.ticks[this.tickCursor % this.ticks.length];
    if (!player) return;
    this.tickCursor += 1;
    this.replay(player);
  }

  private static playClip(asset: number) {
    if (!this.canPlayAudio()) return;
    const audio = loadAudio();
    if (!audio) return;
    try {
      let player = this.clips.get(asset);
      if (!player) {
        player = audio.createAudioPlayer(asset);
        this.clips.set(asset, player);
      }
      this.replay(player);
    } catch (error) {
      if (!isBackgroundAudioError(error)) {
        console.log('Error playing sound:', error);
      }
    }
  }

  static async playHabitCompletion() {
    this.playClip(require('../assets/sfx/completed.mp3'));
  }

  static async playButtonClick() {
    this.playClip(require('../assets/sfx/completed.mp3'));
  }

  static async playAchievement() {
    this.playClip(require('../assets/sfx/completed.mp3'));
  }

  static async playAlarmToggle() {
    this.playClip(require('../assets/sfx/toalarm.mp3'));
  }

  static async cleanup() {
    try {
      this.ticks.forEach((player) => player.remove());
      this.ticks = [];
      this.clips.forEach((player) => player.remove());
      this.clips.clear();
    } catch (error) {
      if (!isBackgroundAudioError(error)) {
        console.log('Error during audio cleanup:', error);
      }
    }
  }
}
