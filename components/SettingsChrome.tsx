import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';

export function SettingsHeader({
  title,
  onBack,
}: {
  title: string;
  onBack: () => void;
}) {
  const { theme } = useAppTheme();

  return (
    <View style={[styles.header, { borderBottomColor: theme.colors.border, backgroundColor: theme.colors.bg }]}>
      <Pressable
        onPress={onBack}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Back"
        style={styles.backButton}
      >
        <Ionicons name="chevron-back" size={20} color={theme.colors.text} />
      </Pressable>
      <Text style={[styles.headerTitle, { color: theme.colors.text }]}>{title}</Text>
    </View>
  );
}

export function SettingsGroup({
  title,
  footer,
  action,
  children,
}: {
  title?: string;
  footer?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { theme } = useAppTheme();

  return (
    <View style={styles.group}>
      {title || action ? (
        <View style={styles.groupHead}>
          {title ? (
            <Text style={[styles.groupTitle, { color: theme.colors.textMuted }]}>{title}</Text>
          ) : (
            <View />
          )}
          {action}
        </View>
      ) : null}
      <View style={[styles.groupBody, { borderTopColor: theme.colors.border }]}>
        {children}
      </View>
      {footer ? (
        <Text style={[styles.groupFooter, { color: theme.colors.textMuted }]}>{footer}</Text>
      ) : null}
    </View>
  );
}

export function IconTile({
  name,
  color,
}: {
  name: keyof typeof Ionicons.glyphMap;
  color: string;
  backgroundColor?: string;
}) {
  return <Ionicons name={name} size={16} color={color} />;
}

export function SettingsRow({
  leading,
  label,
  detail,
  trailing,
  onPress,
  last = false,
  disabled = false,
  style,
}: {
  leading?: React.ReactNode;
  label: string;
  detail?: string;
  trailing?: React.ReactNode;
  onPress?: () => void;
  last?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const { theme } = useAppTheme();
  const [hovered, setHovered] = useState(false);
  const content = (
    <>
      {leading}
      <View style={styles.rowCopy}>
        <Text style={[styles.rowLabel, { color: theme.colors.text }]} numberOfLines={1}>
          {label}
        </Text>
        {detail ? (
          <Text style={[styles.rowDetail, { color: theme.colors.textMuted }]} numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
      </View>
      {trailing}
      {!last ? (
        <View
          pointerEvents="none"
          style={[
            styles.separator,
            { backgroundColor: theme.colors.border, left: leading ? 40 : 0 },
          ]}
        />
      ) : null}
    </>
  );

  if (!onPress) {
    return <View style={[styles.row, style]}>{content}</View>;
  }

  return (
    <Pressable
      style={[styles.row, hovered ? { backgroundColor: theme.colors.surfaceAlt } : null, style]}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 48,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  group: {
    marginBottom: 28,
  },
  groupHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    minHeight: 20,
  },
  groupTitle: {
    fontSize: 12,
    fontWeight: '600',
  },
  groupBody: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  groupFooter: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 8,
  },
  row: {
    minHeight: 40,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowCopy: {
    flex: 1,
    minWidth: 0,
  },
  rowLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  rowDetail: {
    fontSize: 12,
    marginTop: 2,
  },
  separator: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
});
