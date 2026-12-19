import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useRef } from 'react';
import { Animated, Image, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Trophy } from '../types/level';
import { useDeviceLayout } from '../hooks/useDeviceLayout';

interface AchievementPopupProps {
  trophy: Trophy | null;
  visible: boolean;
  onClose: () => void;
}

const SHOWN_TROPHIES_KEY = 'shown-trophies';

export function AchievementPopup({ trophy, visible, onClose }: AchievementPopupProps) {
  const { dialogWidth } = useDeviceLayout();
  const slideAnim = useRef(new Animated.Value(-150)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible && trophy) {
      // Check if this trophy has been shown before
      checkAndShowTrophy();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, trophy]);

  const checkAndShowTrophy = async () => {
    if (!trophy) return;

    try {
      // Load shown trophies
      const saved = await AsyncStorage.getItem(SHOWN_TROPHIES_KEY);
      const shownTrophies: string[] = saved ? JSON.parse(saved) : [];

      // If trophy already shown, don't show again
      if (shownTrophies.includes(trophy.id)) {
        console.log('Trophy already shown:', trophy.name);
        onClose();
        return;
      }

      // Show the trophy
      animateIn();

      // Mark as shown
      const updatedShown = [...shownTrophies, trophy.id];
      await AsyncStorage.setItem(SHOWN_TROPHIES_KEY, JSON.stringify(updatedShown));
      console.log('✅ Marked trophy as shown:', trophy.name);

      // Auto close after 3.5 seconds
      setTimeout(() => {
        handleClose();
      }, 3500);
    } catch (e) {
      console.error('Failed to check/save trophy:', e);
      // Show anyway if error
      animateIn();
      setTimeout(() => {
        handleClose();
      }, 3500);
    }
  };

  const animateIn = () => {
    // Reset animations
    slideAnim.setValue(-150);
    scaleAnim.setValue(0.8);
    fadeAnim.setValue(0);

    // Animate in
    Animated.parallel([
      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 40,
        friction: 8,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 40,
        friction: 7,
        delay: 100,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handleClose = () => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: -150,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onClose();
    });
  };

  if (!trophy) return null;

  const rarityColors: Record<string, { bg: string; border: string; text: string }> = {
    bronze: { bg: '#fef3c7', border: '#f59e0b', text: '#92400e' },
    silver: { bg: '#e0f2fe', border: '#38bdf8', text: '#0369a1' },
    gold: { bg: '#fef3c7', border: '#fbbf24', text: '#b45309' },
    platinum: { bg: '#ede9fe', border: '#a78bfa', text: '#6d28d9' },
  };

  const colors = rarityColors[trophy.rarity] || rarityColors.bronze;

  return (
    <Modal visible={visible} transparent animationType="none">
      <Animated.View
        style={[
          styles.overlay,
          {
            opacity: fadeAnim,
          },
        ]}
      >
        <Animated.View
          style={[
            styles.popupCard,
            {
              width: dialogWidth,
              backgroundColor: colors.bg,
              borderColor: colors.border,
              transform: [
                { translateY: slideAnim },
                { scale: scaleAnim },
              ],
            },
          ]}
        >
          {/* Close Button */}
          <TouchableOpacity style={styles.closeButton} onPress={handleClose}>
            <Ionicons name="close-circle" size={24} color={colors.text} />
          </TouchableOpacity>

          {/* Icon and Content */}
          <View style={styles.content}>
            {/* Trophy Icon */}
            <View style={[styles.iconContainer, { backgroundColor: '#ffffff' }]}>
              <Image
                source={trophy.icon}
                style={styles.trophyIcon}
                resizeMode="contain"
              />
            </View>

            {/* Badge */}
            <View style={[styles.badge, { backgroundColor: colors.border }]}>
              <Text style={styles.badgeText}>🏆 Achievement Unlocked!</Text>
            </View>

            {/* Title */}
            <Text style={[styles.title, { color: colors.text }]}>
              {trophy.name}
            </Text>

            {/* Description */}
            <Text style={styles.description}>
              {trophy.description}
            </Text>

            {/* Rarity Badge */}
            <View style={[styles.rarityBadge, { borderColor: colors.border }]}>
              <Ionicons name="sparkles" size={14} color={colors.text} />
              <Text style={[styles.rarityText, { color: colors.text }]}>
                {trophy.rarity.charAt(0).toUpperCase() + trophy.rarity.slice(1)}
              </Text>
            </View>
          </View>

          {/* Decorative Elements */}
          <View style={[styles.cornerDecor, styles.topLeft, { backgroundColor: colors.border }]} />
          <View style={[styles.cornerDecor, styles.bottomRight, { backgroundColor: colors.border }]} />
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    padding: 20,
  },
  popupCard: {
    maxWidth: 400,
    borderRadius: 20,
    borderWidth: 3,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 10,
    overflow: 'hidden',
  },
  closeButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    zIndex: 10,
    padding: 4,
  },
  content: {
    alignItems: 'center',
    gap: 12,
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
  },
  trophyIcon: {
    width: 60,
    height: 60,
  },
  badge: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 4,
  },
  badgeText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 0.3,
    marginBottom: 4,
  },
  description: {
    fontSize: 14,
    color: '#4b5563',
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 8,
  },
  rarityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 2,
    marginTop: 8,
  },
  rarityText: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  cornerDecor: {
    position: 'absolute',
    width: 20,
    height: 20,
    opacity: 0.3,
  },
  topLeft: {
    top: -2,
    left: -2,
    borderTopLeftRadius: 20,
  },
  bottomRight: {
    bottom: -2,
    right: -2,
    borderBottomRightRadius: 20,
  },
});
