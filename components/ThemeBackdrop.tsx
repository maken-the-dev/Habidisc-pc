import React from 'react';
import { Image, StyleSheet } from 'react-native';
import { NEWSPRINT_TEXTURE } from '../constants/brand';
import { useAppTheme } from '../contexts/ThemeContext';

/** Paper grain lives behind UI. Cards, buttons, and the nav stay opaque on top. */
export function ThemeBackdrop() {
  const { themeId } = useAppTheme();
  if (themeId !== 'alpha') return null;

  return (
    <Image
      source={NEWSPRINT_TEXTURE}
      pointerEvents="none"
      resizeMode="repeat"
      style={styles.texture}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

const styles = StyleSheet.create({
  texture: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
    opacity: 0.38,
    zIndex: 0,
    elevation: 0,
  },
});
