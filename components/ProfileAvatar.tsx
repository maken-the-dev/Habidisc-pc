import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Image, StyleSheet, TouchableOpacity, View } from 'react-native';
import { getAppIcon } from '../constants/brand';
import { useAppTheme } from '../contexts/ThemeContext';

type ProfileAvatarProps = {
  uri?: string | null;
  size: number;
  borderColor: string;
  backgroundColor: string;
  onPress?: () => void;
  showEditBadge?: boolean;
  badgeColor?: string;
  square?: boolean;
};

export function ProfileAvatar({
  uri,
  size,
  borderColor,
  backgroundColor,
  onPress,
  showEditBadge = true,
  badgeColor = '#2D6A4F',
  square = false,
}: ProfileAvatarProps) {
  const { themeId } = useAppTheme();
  const radius = square ? Math.round(size * 0.18) : size / 2;
  const badgeSize = Math.max(28, Math.round(size * 0.28));
  const fallbackIcon = getAppIcon(themeId);
  const quiet = square || size < 60;

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={onPress ? 0.8 : 1}
      disabled={!onPress}
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: radius,
          borderColor,
          borderWidth: square ? 2 : size < 60 ? 1.5 : 3,
          backgroundColor,
          shadowColor: borderColor,
          shadowOpacity: quiet ? 0 : 0.3,
          shadowRadius: quiet ? 0 : 10,
          elevation: quiet ? 0 : 10,
        },
      ]}
    >
      <Image
        key={uri ?? themeId}
        source={uri ? { uri } : fallbackIcon}
        style={{ width: size - 6, height: size - 6, borderRadius: Math.max(0, radius - 3) }}
        resizeMode={uri ? 'cover' : 'contain'}
      />
      {showEditBadge && onPress ? (
        <View
          style={[
            styles.badge,
            {
              width: badgeSize,
              height: badgeSize,
              borderRadius: badgeSize / 2,
              backgroundColor: badgeColor,
            },
          ]}
        >
          <Ionicons name="camera" size={Math.round(badgeSize * 0.5)} color="#FFFFFF" />
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 10,
  },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
});
