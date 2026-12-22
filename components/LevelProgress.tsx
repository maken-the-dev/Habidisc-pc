import { PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display';
import { Texturina_400Regular_Italic, useFonts } from '@expo-google-fonts/texturina';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Image,
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Defs, G, Mask, Rect, Stop, Image as SvgImage, LinearGradient as SvgLinearGradient } from 'react-native-svg';
import { useAppTheme } from '../contexts/ThemeContext';
import { getHeroDataByLevel, getRandomQuoteForLevel } from '../data/heroQuotes';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import { HERO_LEVELS, Trophy, UserLevel } from '../types/level';
import { getLevelCard } from '../utils/heroAssets';
import { LevelService } from '../utils/levelService';
import { assetUri } from '../utils/assetUri';

const LAST_SEEN_LEVEL_KEY = 'last-seen-level';

interface LevelProgressProps {
  userLevel: UserLevel;
  trophies?: Trophy[];
  onLevelUp?: (oldLevel: number, newLevel: number, oldTitle: string, newTitle: string) => void;
}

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

function isLight(hex: string) {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((index) => parseInt(h.slice(index, index + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.62;
}

function quoteStyle(quote: string) {
  const length = quote.length;
  if (length > 250) return { fontSize: 14, lineHeight: 20 };
  if (length > 200) return { fontSize: 15, lineHeight: 21 };
  if (length > 150) return { fontSize: 16, lineHeight: 22 };
  if (length > 100) return { fontSize: 17, lineHeight: 24 };
  if (length > 60) return { fontSize: 18, lineHeight: 26 };
  return { fontSize: 20, lineHeight: 28 };
}

export function LevelProgress({ userLevel, onLevelUp }: LevelProgressProps) {
  const { theme } = useAppTheme();
  const { width, height } = useDeviceLayout();
  const [fontsLoaded] = useFonts({ Texturina_400Regular_Italic, PlayfairDisplay_700Bold });

  const [isFlipped, setIsFlipped] = useState(false);
  const [currentQuote, setCurrentQuote] = useState('');
  const flipAnimation = useRef(new Animated.Value(0)).current;
  const previousLevel = useRef(userLevel.currentLevel);
  const isInitialMount = useRef(true);
  const [lastSeenLevel, setLastSeenLevel] = useState<number | null>(null);
  const flippedRef = useRef(false);
  const flippingToFront = useRef(false);
  const levelRef = useRef(userLevel.currentLevel);
  flippedRef.current = isFlipped;
  levelRef.current = userLevel.currentLevel;

  const cardHeight = height < 700 ? 104 : 116;
  const artWidth = Math.round(Math.min(width * 0.4, cardHeight * 1.05));
  const titleSize = cardHeight < 112 ? 20 : 22;
  const levelInfo = HERO_LEVELS.find((level) => level.level === userLevel.currentLevel) ?? HERO_LEVELS[0];
  const art = getLevelCard(userLevel.currentLevel);
  const xpForNext = LevelService.getXPForNextLevel(userLevel.currentLevel);
  const isMaxLevel = userLevel.currentLevel >= HERO_LEVELS.length;
  const progress = isMaxLevel || xpForNext <= 0
    ? 100
    : Math.min((userLevel.currentXP / xpForNext) * 100, 100);
  const wash = art.wash;
  const onLight = isLight(wash);
  const ink = onLight ? theme.colors.text : '#F6F3EC';
  const eyebrow = onLight ? mixHex(art.accent, theme.colors.text, 0.45) : 'rgba(246, 243, 236, 0.72)';
  const medalColor = onLight ? '#A67C2D' : '#E0B56A';
  const track = onLight ? mixHex(theme.colors.bg, art.accent, 0.28) : 'rgba(255,255,255,0.2)';
  const barColor = onLight ? art.accent : '#E0B56A';
  const xpLabel = isMaxLevel ? 'Maximum' : `${userLevel.currentXP} / ${xpForNext} XP`;

  const flipToBack = useCallback(() => {
    flippingToFront.current = false;
    flippedRef.current = true;
    setIsFlipped(true);
    Animated.spring(flipAnimation, {
      toValue: 1,
      tension: 80,
      friction: 8,
      useNativeDriver: true,
    }).start();
  }, [flipAnimation]);

  const flipToFront = useCallback(() => {
    flippingToFront.current = true;
    Animated.spring(flipAnimation, {
      toValue: 0,
      tension: 80,
      friction: 8,
      useNativeDriver: true,
    }).start(() => {
      flippedRef.current = false;
      setIsFlipped(false);
    });
  }, [flipAnimation]);

  useEffect(() => {
    const id = flipAnimation.addListener(({ value }) => {
      if (!flippingToFront.current || value >= 0.5) return;
      flippingToFront.current = false;
      flippedRef.current = false;
      setIsFlipped(false);
    });
    return () => flipAnimation.removeListener(id);
  }, [flipAnimation]);

  const showNextQuote = useCallback(() => {
    setCurrentQuote(getRandomQuoteForLevel(levelRef.current));
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 20 && Math.abs(gesture.dy) < 50,
      onPanResponderRelease: (_, gesture) => {
        if (Math.abs(gesture.dx) < 50) return;
        if (gesture.dx < 0) {
          showNextQuote();
          if (!flippedRef.current) flipToBack();
          return;
        }
        if (flippedRef.current) flipToFront();
      },
    })
  ).current;

  const handleCardPress = () => {
    if (flippedRef.current) {
      flipToFront();
      return;
    }
    showNextQuote();
    flipToBack();
  };

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if ((nextState === 'background' || nextState === 'inactive') && flippedRef.current) {
        flipToFront();
      }
    });
    return () => subscription.remove();
  }, [flipToFront]);

  useEffect(() => {
    let cancelled = false;
    const levelNow = userLevel.currentLevel;
    AsyncStorage.getItem(LAST_SEEN_LEVEL_KEY)
      .then((saved) => {
        if (cancelled) return;
        if (saved) {
          setLastSeenLevel(parseInt(saved, 10));
          return;
        }
        setLastSeenLevel(levelNow);
        AsyncStorage.setItem(LAST_SEEN_LEVEL_KEY, levelNow.toString()).catch(() => {});
      })
      .catch(() => {
        if (!cancelled) setLastSeenLevel(levelNow);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (lastSeenLevel === null) return;

    if (isInitialMount.current) {
      isInitialMount.current = false;
      previousLevel.current = userLevel.currentLevel;
      return;
    }

    if (
      userLevel.currentLevel > previousLevel.current &&
      userLevel.currentLevel > lastSeenLevel &&
      onLevelUp
    ) {
      const oldLevel = previousLevel.current;
      const newLevel = userLevel.currentLevel;
      const oldHeroData = getHeroDataByLevel(oldLevel);
      const newHeroData = getHeroDataByLevel(newLevel);
      if (oldHeroData && newHeroData) {
        onLevelUp(oldLevel, newLevel, oldHeroData.heroTitle, newHeroData.heroTitle);
      }
    }

    previousLevel.current = userLevel.currentLevel;
  }, [userLevel.currentLevel, onLevelUp, lastSeenLevel]);

  const frontStyle = {
    opacity: flipAnimation.interpolate({
      inputRange: [0, 0.5, 0.5001, 1],
      outputRange: [1, 1, 0, 0],
    }),
    transform: [{
      rotateY: flipAnimation.interpolate({
        inputRange: [0, 1],
        outputRange: ['0deg', '180deg'],
      }),
    }],
  };
  const backStyle = {
    opacity: flipAnimation.interpolate({
      inputRange: [0, 0.4999, 0.5, 1],
      outputRange: [0, 0, 1, 1],
    }),
    transform: [{
      rotateY: flipAnimation.interpolate({
        inputRange: [0, 1],
        outputRange: ['180deg', '360deg'],
      }),
    }],
  };

  return (
    <View style={styles.wrap} {...panResponder.panHandlers}>
      <View style={[styles.stage, { height: cardHeight, backgroundColor: wash, borderColor: wash, transformStyle: 'preserve-3d' }]}>
        <Animated.View
          style={[styles.face, frontStyle, { backgroundColor: wash, zIndex: isFlipped ? 1 : 2 }]}
          pointerEvents={isFlipped ? 'none' : 'auto'}
        >
          <TouchableOpacity style={styles.front} onPress={handleCardPress} activeOpacity={0.92}>
            <View style={styles.copy}>
              <Text style={[styles.eyebrow, { color: eyebrow }]}>LEVEL {levelInfo.level}</Text>
              <Text
                style={[
                  styles.title,
                  { color: ink, fontSize: titleSize },
                  fontsLoaded ? styles.titleFont : null,
                ]}
                numberOfLines={1}
              >
                {levelInfo.title}
              </Text>
              <View style={styles.xpLine}>
                <Ionicons name="medal" size={15} color={medalColor} />
                <Text style={[styles.xpText, { color: ink }]}>{xpLabel}</Text>
              </View>
              <View style={[styles.track, { backgroundColor: track }]}>
                <View style={[styles.fill, { width: `${progress}%`, backgroundColor: barColor }]} />
              </View>
            </View>
            <View style={[styles.art, { width: artWidth }]} pointerEvents="none">
              <Svg width={artWidth} height={cardHeight}>
                <Defs>
                  <SvgLinearGradient id="levelArtFade" x1="0" y1="0" x2="1" y2="0">
                    <Stop offset="0" stopColor="#000000" />
                    <Stop offset="0.5" stopColor="#ffffff" />
                    <Stop offset="1" stopColor="#ffffff" />
                  </SvgLinearGradient>
                  <Mask
                    id="levelArtMask"
                    x="0"
                    y="0"
                    width={artWidth}
                    height={cardHeight}
                    maskUnits="userSpaceOnUse"
                    maskContentUnits="userSpaceOnUse"
                  >
                    <Rect x="0" y="0" width={artWidth} height={cardHeight} fill="url(#levelArtFade)" />
                  </Mask>
                </Defs>
                <G mask="url(#levelArtMask)">
                  <SvgImage
                    x="0"
                    y="0"
                    width={artWidth}
                    height={cardHeight}
                    href={assetUri(art.image)}
                    preserveAspectRatio="xMidYMid slice"
                  />
                </G>
              </Svg>
            </View>
          </TouchableOpacity>
        </Animated.View>

        <Animated.View
          style={[styles.face, backStyle, { backgroundColor: wash, zIndex: isFlipped ? 2 : 1 }]}
          pointerEvents={isFlipped ? 'auto' : 'none'}
        >
          <TouchableOpacity style={styles.back} onPress={handleCardPress} activeOpacity={0.92}>
            <ScrollView
              contentContainerStyle={styles.quoteWrap}
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              <Text
                style={[
                  styles.quote,
                  quoteStyle(currentQuote),
                  { color: ink },
                  fontsLoaded ? styles.quoteFont : null,
                ]}
              >
                {currentQuote}
              </Text>
            </ScrollView>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    transform: [{ perspective: 1200 }],
  },
  stage: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
    transformStyle: 'preserve-3d',
  },
  face: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    backfaceVisibility: 'hidden',
  },
  front: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  copy: {
    flex: 1,
    justifyContent: 'center',
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 8,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  title: {
    marginTop: 1,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  titleFont: {
    fontFamily: 'PlayfairDisplay_700Bold',
  },
  xpLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  xpText: {
    fontSize: 12,
    fontWeight: '700',
  },
  art: {
    height: '100%',
    overflow: 'hidden',
  },
  back: {
    flex: 1,
    paddingHorizontal: 22,
    paddingVertical: 18,
  },
  quoteWrap: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quote: {
    textAlign: 'center',
    width: '100%',
  },
  quoteFont: {
    fontFamily: 'Texturina_400Regular_Italic',
  },
  track: {
    marginTop: 6,
    height: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
});
