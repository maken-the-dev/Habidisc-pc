/** Shared Habidisc brand assets and colors (matches app icon). */
import { ImageSourcePropType, Platform } from 'react-native';
import { ThemeId } from './themes';

export const APP_ICON = require('../assets/icon/app-icon.png');
export const APP_ICON_GROVE = APP_ICON;
export const APP_ICON_EMBER = APP_ICON;
export const APP_ICON_ALPHA = APP_ICON;
export const NEWSPRINT_TEXTURE = require('../assets/textures/newsprint.png');
export const FLOW_MOUNTAINS = require('../assets/flow/mountains.jpg');

export const APP_ICONS: Record<ThemeId, ImageSourcePropType> = {
  grove: APP_ICON_GROVE,
  ember: APP_ICON_EMBER,
  alpha: APP_ICON_ALPHA,
};

export function getAppIcon(themeId: ThemeId): ImageSourcePropType {
  return APP_ICONS[themeId] ?? APP_ICON_GROVE;
}

/** Home-screen icon. Android applies the alias after the app leaves the foreground. */
export function applyNativeAppIcon(themeId: ThemeId): void {
  if (Platform.OS === 'web') return;
  try {
    const { setAppIcon } = require('@howincodes/expo-dynamic-app-icon') as {
      setAppIcon: (name: string | null, isInBackground?: boolean) => Promise<unknown>;
    };
    setAppIcon(themeId, false).catch(() => {});
  } catch {
    /* native module missing until a rebuild */
  }
}

export const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.maken.dev.forge';

export const BRAND_COLORS = {
  cream: '#FDF9F1',
  forest: '#1B4332',
  leaf: '#40916C',
  charcoal: '#121212',
  orange: '#f97316',
  orangeBright: '#fb923c',
  gold: '#B68A3A',
  paper: '#E8E2D4',
} as const;

export { THEMES, type ThemeId } from './themes';
