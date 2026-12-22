import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../contexts/ThemeContext';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import { ProfileAvatar } from './ProfileAvatar';

// Visible (above-inset) height of the bar — used by callers to pad scroll
// content and reposition floating elements (e.g. the FAB).
export const BOTTOM_NAV_BASE_HEIGHT = 72;
export const SIDE_NAV_WIDTH = 72;
export const DESKTOP_NAV_WIDTH = 220;

const FALLBACK_BOTTOM_INSET = Platform.OS === 'android' ? 12 : 8;

export type BottomNavPage = number;

interface BottomNavBarProps {
  activePage: BottomNavPage;
  onPageChange: (page: BottomNavPage) => void;
  onCreateHabit: () => void;
  showCreate?: boolean;
  collapsed?: boolean;
  onSwitchToPortrait?: () => void;
  dock?: 'left' | 'right';
  onSettings?: () => void;
  onProfile?: () => void;
  photoUri?: string | null;
}

type NavItem = {
  id: BottomNavPage;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconActive: keyof typeof Ionicons.glyphMap;
};

const NAV_ITEMS: readonly NavItem[] = [
  { id: 0, label: 'Flow', icon: 'compass-outline', iconActive: 'compass' },
  { id: 1, label: 'List', icon: 'list-outline', iconActive: 'list' },
  { id: 2, label: 'Routine', icon: 'calendar-outline', iconActive: 'calendar' },
  { id: 3, label: 'Stats', icon: 'bar-chart-outline', iconActive: 'bar-chart' },
] as const;

function mixHex(base: string, tint: string, amount: number): string {
  const parse = (hex: string) => {
    const h = hex.replace('#', '');
    return [0, 2, 4].map((index) => parseInt(h.slice(index, index + 2), 16));
  };
  const from = parse(base);
  const to = parse(tint);
  const mixed = from.map((channel, index) => Math.round(channel + (to[index] - channel) * amount));
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

export function useBottomNavInset() {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom, FALLBACK_BOTTOM_INSET);
}

export function useBottomNavBaseHeight() {
  const { navBaseHeight } = useDeviceLayout();
  return navBaseHeight;
}

export function BottomNavBar({
  activePage,
  onPageChange,
  onCreateHabit,
  showCreate = true,
  collapsed = false,
  onSwitchToPortrait,
  dock = 'right',
  onSettings,
  onProfile,
  photoUri,
}: BottomNavBarProps) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomNavInset();
  const { compact, short, narrow, navBaseHeight, width: windowWidth } = useDeviceLayout();
  const barHeight = navBaseHeight;
  const sideWidth = compact ? 64 : SIDE_NAV_WIDTH;
  const horizontalPad = narrow ? 10 : 14;
  const rowGap = narrow ? 8 : 10;
  const innerGap = narrow ? 4 : 6;
  const barPad = 6;
  const activePad = narrow ? 10 : 12;
  const labelFont = narrow ? 13 : 15;
  const contentWidth = Math.max(240, windowWidth - horizontalPad * 2 - insets.left - insets.right);
  const labelEstimate = Math.ceil(7 * labelFont * 0.64);
  const labelExtra = activePad * 2 + 6 + labelEstimate;
  const chrome = barPad * 2 + innerGap * (NAV_ITEMS.length - 1);
  const slots = NAV_ITEMS.length + (showCreate && !collapsed ? 1 : 0);
  const room = contentWidth - chrome - (collapsed ? 0 : labelExtra) - (showCreate && !collapsed ? rowGap : 0);
  const maxBubble = Math.max(36, barHeight - (compact || short ? 12 : 14));
  const fitted = Math.floor(room / Math.max(1, slots));
  const bubble = Math.max(32, Math.min(maxBubble, fitted));
  const iconSize = Math.max(16, Math.min(22, Math.round(bubble * 0.42)));
  const labelMax = collapsed
    ? 0
    : Math.max(28, Math.min(labelEstimate, contentWidth - chrome - bubble * slots - (showCreate ? rowGap : 0) - activePad * 2 - 6));
  const track = mixHex(theme.colors.primarySoft, theme.colors.primary, 0.1);
  const idle = mixHex(theme.colors.primarySoft, theme.colors.primary, 0.28);

  if (collapsed && dock === 'left') {
    return (
      <DesktopSidebar
        activePage={activePage}
        onPageChange={onPageChange}
        onCreateHabit={onCreateHabit}
        showCreate={showCreate}
        onSettings={onSettings}
        onProfile={onProfile}
        photoUri={photoUri}
      />
    );
  }

  const handlePress = (page: BottomNavPage) => {
    if (page === activePage) return;
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    onPageChange(page);
  };

  const createSize = collapsed ? Math.min(bubble, sideWidth - 8) : bubble;

  const createButton = (
    <Pressable
      onPress={() => {
        if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
        onCreateHabit();
      }}
      accessibilityRole="button"
      accessibilityLabel="Create habit"
      style={[
        styles.create,
        {
          width: createSize,
          height: createSize,
          borderRadius: createSize / 2,
          backgroundColor: theme.colors.fab,
          shadowColor: theme.colors.fabGlow,
        },
      ]}
    >
      <Ionicons name="add" size={iconSize + 6} color="#FFFcf8" />
    </Pressable>
  );

  return (
    <View
      pointerEvents="box-none"
      style={
        collapsed
          ? [styles.outerCollapsed, dock === 'left' ? styles.outerCollapsedLeft : null, {
              paddingBottom: bottomInset,
              paddingRight: dock === 'right' ? Math.max(insets.right, 8) : 8,
              paddingLeft: dock === 'left' ? Math.max(insets.left, 8) : 8,
            }]
          : [styles.outer, {
              paddingBottom: bottomInset,
              paddingLeft: horizontalPad + insets.left,
              paddingRight: horizontalPad + insets.right,
            }]
      }
    >
      <View style={collapsed ? styles.collapsedStack : [styles.row, { gap: rowGap }, !showCreate && styles.rowCentered]}>
        {collapsed && onSwitchToPortrait && (
          <Pressable
            onPress={onSwitchToPortrait}
            style={[styles.portraitSwitch, { width: sideWidth, backgroundColor: track }]}
            accessibilityRole="button"
            accessibilityLabel="Switch to vertical view"
          >
            <Ionicons name="phone-portrait-outline" size={22} color={theme.colors.primary} />
          </Pressable>
        )}
        <View style={[styles.shadowWrap, showCreate && !collapsed && styles.shadowShrink, { shadowColor: theme.colors.navShadow, backgroundColor: track }]}>
          <View
            style={[
              collapsed ? styles.barCollapsed : styles.bar,
              collapsed
                ? { width: sideWidth, backgroundColor: track, paddingVertical: 8 }
                : { height: barHeight, backgroundColor: track, paddingHorizontal: barPad, gap: innerGap },
            ]}
          >
            {NAV_ITEMS.map((item) => (
              <NavTab
                key={item.id}
                item={item}
                active={item.id === activePage}
                activeColor={theme.colors.primary}
                idleColor={idle}
                iconColor={theme.colors.primary}
                collapsed={collapsed}
                iconSize={iconSize}
                bubble={collapsed ? Math.min(bubble, sideWidth - 16) : bubble}
                labelMax={labelMax}
                activePad={activePad}
                labelFont={labelFont}
                onPress={handlePress}
              />
            ))}
          </View>
        </View>
        {showCreate ? createButton : null}
      </View>
    </View>
  );
}

function DesktopSidebar({
  activePage,
  onPageChange,
  onCreateHabit,
  showCreate,
  onSettings,
  onProfile,
  photoUri,
}: {
  activePage: BottomNavPage;
  onPageChange: (page: BottomNavPage) => void;
  onCreateHabit: () => void;
  showCreate: boolean;
  onSettings?: () => void;
  onProfile?: () => void;
  photoUri?: string | null;
}) {
  const { theme } = useAppTheme();
  const [hovered, setHovered] = React.useState<string | null>(null);

  const row = (
    key: string,
    label: string,
    icon: keyof typeof Ionicons.glyphMap,
    active: boolean,
    onPress: () => void,
    role: 'tab' | 'button' = 'tab',
  ) => {
    const lit = active || hovered === key;
    return (
      <Pressable
        key={key}
        onPress={onPress}
        onHoverIn={() => setHovered(key)}
        onHoverOut={() => setHovered(null)}
        accessibilityRole={role}
        accessibilityState={{ selected: active }}
        accessibilityLabel={label}
        style={[
          styles.deskRow,
          { backgroundColor: lit ? theme.colors.surfaceAlt : 'transparent' },
        ]}
      >
        <Ionicons name={icon} size={16} color={active ? theme.colors.text : theme.colors.textMuted} />
        <Text style={[styles.deskLabel, { color: active ? theme.colors.text : theme.colors.textMuted, fontWeight: active ? '600' : '500' }]}>
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.desk, { width: DESKTOP_NAV_WIDTH, backgroundColor: theme.colors.surface, borderRightColor: theme.colors.border }]}>
      <Text style={[styles.deskBrand, { color: theme.colors.text }]}>Habidisc</Text>
      <View style={styles.deskGroup}>
        {NAV_ITEMS.map((item) =>
          row(
            item.label,
            item.label,
            activePage === item.id ? item.iconActive : item.icon,
            item.id === activePage,
            () => {
              if (item.id !== activePage) onPageChange(item.id);
            },
          ),
        )}
      </View>
      {showCreate ? (
        <Pressable
          onPress={onCreateHabit}
          onHoverIn={() => setHovered('create')}
          onHoverOut={() => setHovered(null)}
          accessibilityRole="button"
          accessibilityLabel="Create habit"
          style={[styles.deskRow, styles.deskCreate, { backgroundColor: hovered === 'create' ? theme.colors.surfaceAlt : 'transparent' }]}
        >
          <Ionicons name="add" size={16} color={theme.colors.textMuted} />
          <Text style={[styles.deskLabel, { color: theme.colors.textMuted }]}>New habit</Text>
        </Pressable>
      ) : null}
      <View style={styles.deskSpacer} />
      {onSettings
        ? row('settings', 'Settings', 'settings-outline', false, onSettings, 'button')
        : null}
      {onProfile ? (
        <Pressable
          onPress={onProfile}
          onHoverIn={() => setHovered('profile')}
          onHoverOut={() => setHovered(null)}
          accessibilityRole="button"
          accessibilityLabel="Profile"
          style={[styles.deskRow, { backgroundColor: hovered === 'profile' ? theme.colors.surfaceAlt : 'transparent' }]}
        >
          <ProfileAvatar
            uri={photoUri}
            size={18}
            borderColor={theme.colors.border}
            backgroundColor={theme.colors.surfaceAlt}
            showEditBadge={false}
          />
          <Text style={[styles.deskLabel, { color: theme.colors.textMuted }]}>Profile</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function NavTab({
  item,
  active,
  activeColor,
  idleColor,
  iconColor,
  collapsed,
  iconSize,
  bubble,
  labelMax,
  activePad,
  labelFont,
  onPress,
}: {
  item: NavItem;
  active: boolean;
  activeColor: string;
  idleColor: string;
  iconColor: string;
  collapsed: boolean;
  iconSize: number;
  bubble: number;
  labelMax: number;
  activePad: number;
  labelFont: number;
  onPress: (page: BottomNavPage) => void;
}) {
  const progress = useSharedValue(active && !collapsed ? 1 : 0);
  const labelMaxSV = useSharedValue(labelMax);
  const activePadSV = useSharedValue(activePad);

  useEffect(() => {
    progress.value = withSpring(active && !collapsed ? 1 : 0, {
      damping: 17,
      stiffness: 190,
      mass: 0.55,
    });
    labelMaxSV.value = labelMax;
    activePadSV.value = activePad;
  }, [active, activePad, activePadSV, collapsed, labelMax, labelMaxSV, progress]);

  const labelStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    maxWidth: interpolate(progress.value, [0, 1], [0, labelMaxSV.value]),
    marginLeft: interpolate(progress.value, [0, 1], [0, labelMaxSV.value > 0 ? 6 : 0]),
  }));

  const pillStyle = useAnimatedStyle(() => ({
    paddingHorizontal: interpolate(progress.value, [0, 1], [0, activePadSV.value]),
  }));

  return (
    <Pressable
      onPress={() => onPress(item.id)}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={item.label}
    >
      <Animated.View
        style={[
          styles.pill,
          pillStyle,
          {
            height: bubble,
            minWidth: bubble,
            borderRadius: bubble / 2,
            backgroundColor: active ? activeColor : idleColor,
          },
        ]}
      >
        <Ionicons
          name={active ? item.iconActive : item.icon}
          size={iconSize}
          color={active ? '#FFFcf8' : iconColor}
        />
        {!collapsed && (
          <Animated.View style={[styles.labelClip, labelStyle]}>
            <Text style={[styles.label, { fontSize: labelFont }]} numberOfLines={1}>
              {item.label}
            </Text>
          </Animated.View>
        )}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 50,
  },
  row: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowCentered: {
    justifyContent: 'center',
  },
  outerCollapsed: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    zIndex: 50,
  },
  outerCollapsedLeft: {
    position: 'relative',
    right: undefined,
    left: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    paddingVertical: 16,
  },
  collapsedStack: {
    alignItems: 'center',
    gap: 8,
  },
  portraitSwitch: {
    width: SIDE_NAV_WIDTH,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#1B3A2F',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
  },
  shadowWrap: {
    borderRadius: 999,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 12,
  },
  shadowShrink: {
    flexGrow: 0,
    flexShrink: 1,
    minWidth: 0,
    overflow: 'hidden',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    maxWidth: '100%',
    borderRadius: 999,
    paddingHorizontal: 8,
    gap: 8,
  },
  barCollapsed: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    width: SIDE_NAV_WIDTH,
    borderRadius: 999,
    paddingHorizontal: 8,
    gap: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  labelClip: {
    overflow: 'hidden',
  },
  label: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFcf8',
    letterSpacing: -0.2,
  },
  create: {
    flexGrow: 0,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 10,
  },
  desk: {
    height: '100%',
    borderRightWidth: 1,
    paddingHorizontal: 8,
    paddingTop: 14,
    paddingBottom: 10,
  },
  deskBrand: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 8,
    marginBottom: 12,
  },
  deskGroup: {
    gap: 2,
  },
  deskRow: {
    minHeight: 32,
    borderRadius: 6,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deskCreate: {
    marginTop: 8,
  },
  deskSpacer: {
    flex: 1,
  },
  deskLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
});

export default BottomNavBar;
