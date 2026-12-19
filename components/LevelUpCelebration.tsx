import {
    Texturina_400Regular_Italic,
    Texturina_700Bold,
    useFonts,
} from '@expo-google-fonts/texturina';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    Animated,
    Easing,
    Modal,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { getRandomUnshownQuote, PowerQuote } from '../data/powerQuotes';
import { useDeviceLayout } from '../hooks/useDeviceLayout';

const SHOWN_QUOTES_KEY = 'shown-power-quotes';
const LAST_SEEN_LEVEL_KEY = 'last-seen-level';

interface LevelUpCelebrationProps {
  visible: boolean;
  oldTitle: string;
  newTitle: string;
  newLevel: number;
  onComplete: () => void;
}

export function LevelUpCelebration({
  visible,
  oldTitle,
  newTitle,
  newLevel,
  onComplete,
}: LevelUpCelebrationProps) {
  const { theme } = useAppTheme();
  const { dialogWidth } = useDeviceLayout();
  console.log('🎨 LevelUpCelebration render:', { visible, newLevel, newTitle });

  // Load Texturina font
  const [fontsLoaded] = useFonts({
    Texturina_400Regular_Italic,
    Texturina_700Bold,
  });

  // Animations
  const fadeIn = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.85)).current;
  const slideUp = useRef(new Animated.Value(50)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;

  // Power quote state
  const [currentQuote, setCurrentQuote] = useState<PowerQuote | null>(null);
  const [shownQuoteIds, setShownQuoteIds] = useState<number[]>([]);

  const handleClose = async () => {
    try {
      // Save the current quote as shown
      if (currentQuote) {
        const updatedShownIds = [...shownQuoteIds, currentQuote.id];
        await AsyncStorage.setItem(SHOWN_QUOTES_KEY, JSON.stringify(updatedShownIds));
      }
      
      // Save the new level as last seen level
      await AsyncStorage.setItem(LAST_SEEN_LEVEL_KEY, newLevel.toString());
      console.log('✅ Saved last seen level:', newLevel);
    } catch (e) {
      console.error('Failed to save level-up data:', e);
    }
    
    onComplete();
  };

  const startCelebration = useCallback(() => {
    // Reset animations
    fadeIn.setValue(0);
    scaleAnim.setValue(0.85);
    slideUp.setValue(50);
    glowAnim.setValue(0);

    // Entrance animations
    Animated.parallel([
      Animated.timing(fadeIn, {
        toValue: 1,
        duration: 400,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 8,
        tension: 40,
        useNativeDriver: true,
      }),
      Animated.spring(slideUp, {
        toValue: 0,
        friction: 9,
        tension: 50,
        useNativeDriver: true,
      }),
    ]).start();

    // Continuous glow animation
    Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }),
        Animated.timing(glowAnim, {
          toValue: 0,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }),
      ])
    ).start();
  }, [fadeIn, scaleAnim, slideUp, glowAnim]);

  // Load shown quotes and get a new one when modal opens
  useEffect(() => {
    console.log('👁️ LevelUpCelebration visibility changed:', visible);
    if (visible && !currentQuote) {
      console.log('🎬 Starting celebration and loading quote...');
      loadAndShowQuote();
    }
    if (visible && currentQuote) {
      startCelebration();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const loadAndShowQuote = async () => {
    try {
      console.log('📖 Loading quote...');
      // Load shown quote IDs
      const saved = await AsyncStorage.getItem(SHOWN_QUOTES_KEY);
      let shown: number[] = saved ? JSON.parse(saved) : [];

      // Get a random unshown quote
      let quote = getRandomUnshownQuote(shown);

      // If all quotes have been shown, reset and start over
      if (!quote) {
        console.log('🔄 All quotes shown, resetting...');
        shown = [];
        await AsyncStorage.setItem(SHOWN_QUOTES_KEY, JSON.stringify([]));
        quote = getRandomUnshownQuote([]);
      }

      console.log('✅ Quote loaded:', quote?.quote.substring(0, 50) + '...');
      setShownQuoteIds(shown);
      setCurrentQuote(quote);
      
      // Start animations after quote is loaded
      if (visible) {
        startCelebration();
      }
    } catch (e) {
      console.error('❌ Failed to load quote:', e);
      // Fallback to first quote if error
      const fallbackQuote = getRandomUnshownQuote([]);
      console.log('🔧 Using fallback quote');
      setCurrentQuote(fallbackQuote);
      if (visible) {
        startCelebration();
      }
    }
  };

  // Don't render if not visible
  if (!visible) {
    return null;
  }

  console.log('🎨 Rendering modal, quote:', currentQuote ? 'loaded' : 'loading...');

  const glowOpacity = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.2, 0.5],
  });

  return (
    <Modal visible={visible} transparent animationType="none">
      <Animated.View
        style={[
          styles.overlay,
          {
            opacity: fadeIn,
          },
        ]}
      >
        {/* Main Card */}
        <Animated.View
          style={[
            styles.card,
            { width: dialogWidth, backgroundColor: theme.colors.surface },
            {
              opacity: fadeIn,
              transform: [
                { translateY: slideUp },
                { scale: scaleAnim },
              ],
            },
          ]}
        >
          {/* Header with Close Button */}
          <View style={styles.header}>
            <View style={styles.headerBadge}>
              <Ionicons name="trophy" size={18} color="#fbbf24" />
              <Text style={styles.headerText}>Level Up!</Text>
            </View>
            <TouchableOpacity style={styles.closeButton} onPress={handleClose}>
              <Ionicons name="close-circle" size={26} color="#9ca3af" />
            </TouchableOpacity>
          </View>

          {/* Level Display with Glow */}
          <View style={styles.levelContainer}>
            <Animated.View
              style={[
                styles.glowCircle,
                {
                  opacity: glowOpacity,
                },
              ]}
            />
            <View style={styles.levelCircle}>
              <Text style={styles.levelNumber}>{newLevel}</Text>
              <Text style={styles.levelLabel}>Level</Text>
            </View>
          </View>

          {/* Title Transition */}
          <View style={styles.titleSection}>
            <Text style={styles.titleLabel}>You are now</Text>
            <Text style={styles.newTitle}>{newTitle}</Text>
            <View style={styles.divider} />
          </View>

          {/* Quote Section */}
          {currentQuote ? (
            <View style={styles.quoteSection}>
              <View style={styles.quoteIconContainer}>
                <Ionicons name="chatbox-ellipses" size={20} color="#a855f7" />
              </View>
              <Text style={styles.quoteText}>&ldquo;{currentQuote.quote}&rdquo;</Text>
              {currentQuote.author && (
                <Text style={styles.quoteAuthor}>— {currentQuote.author}</Text>
              )}
            </View>
          ) : (
            <View style={styles.quoteSection}>
              <Text style={[styles.quoteText, { textAlign: 'center' }]}>
                Loading inspiration...
              </Text>
            </View>
          )}

          {/* Continue Button */}
          <TouchableOpacity
            style={[styles.continueButton, { backgroundColor: theme.colors.primary, shadowColor: theme.colors.primary }]}
            onPress={handleClose}
            activeOpacity={0.8}
          >
            <Text style={styles.continueText}>Continue Building</Text>
            <Ionicons name="arrow-forward-circle" size={22} color="#ffffff" />
          </TouchableOpacity>

          {/* Decorative Elements */}
          <View style={styles.decorTop} />
          <View style={styles.decorBottom} />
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
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    padding: 20,
  },
  card: {
    maxWidth: 420,
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 28,
    shadowColor: '#9333ea',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 15,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  headerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fef3c7',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#fbbf24',
  },
  headerText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#92400e',
    letterSpacing: 0.5,
  },
  closeButton: {
    padding: 4,
  },
  levelContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
    position: 'relative',
  },
  glowCircle: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: '#a855f7',
  },
  levelCircle: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: '#9333ea',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 5,
    borderColor: '#ffffff',
    shadowColor: '#9333ea',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  levelNumber: {
    fontSize: 42,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 1,
  },
  levelLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#e9d5ff',
    letterSpacing: 2,
    textTransform: 'uppercase',
    marginTop: -4,
  },
  titleSection: {
    alignItems: 'center',
    marginBottom: 24,
  },
  titleLabel: {
    fontSize: 14,
    color: '#9ca3af',
    marginBottom: 6,
    fontWeight: '500',
    letterSpacing: 0.5,
  },
  newTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#1f2937',
    textAlign: 'center',
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  divider: {
    width: 60,
    height: 3,
    backgroundColor: '#9333ea',
    borderRadius: 2,
  },
  quoteSection: {
    backgroundColor: '#faf5ff',
    borderLeftWidth: 4,
    borderLeftColor: '#a855f7',
    borderRadius: 12,
    padding: 18,
    marginBottom: 24,
    position: 'relative',
  },
  quoteIconContainer: {
    position: 'absolute',
    top: 12,
    right: 12,
    opacity: 0.4,
  },
  quoteText: {
    fontFamily: 'Texturina_400Regular_Italic',
    fontSize: 15,
    color: '#374151',
    lineHeight: 20,
    textAlign: 'left',
    letterSpacing: 0.3,
    marginBottom: 10,
  },
  quoteAuthor: {
    fontFamily: 'Texturina_700Bold',
    fontSize: 13,
    color: '#7c3aed',
    textAlign: 'right',
    textDecorationLine: 'underline',
    letterSpacing: 0.5,
  },
  continueButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#9333ea',
    paddingVertical: 16,
    borderRadius: 16,
    shadowColor: '#9333ea',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  continueText: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  decorTop: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 100,
    height: 100,
    backgroundColor: '#fef3c7',
    borderBottomLeftRadius: 100,
    opacity: 0.3,
  },
  decorBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    width: 80,
    height: 80,
    backgroundColor: '#ede9fe',
    borderTopRightRadius: 80,
    opacity: 0.4,
  },
});
