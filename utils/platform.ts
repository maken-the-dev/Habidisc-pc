import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { SHOW_ADS } from '../constants/ads';

export function shouldEnableAds(): boolean {
  if (!SHOW_ADS) return false;
  if (Platform.OS === 'web') return false;
  const isExpoGo = Constants.appOwnership === 'expo';
  if (isExpoGo) return false;
  return Platform.OS === 'android' || Platform.OS === 'ios';
}

export function getEnvironmentInfo() {
  const isExpoGo = Constants.appOwnership === 'expo';
  return {
    isExpoGo,
    platform: Platform.OS,
    isDev: __DEV__,
  };
}