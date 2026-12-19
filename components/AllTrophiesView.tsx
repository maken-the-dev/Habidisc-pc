import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../contexts/ThemeContext';
import { Trophy } from '../types/level';
import { getGridCellSize, useContainerWidth } from '../hooks/useContainerWidth';

interface AllTrophiesViewProps {
  trophies: Trophy[];
  onBack: () => void;
}

const GRID_PADDING = 16;
const CARD_GAP = 8;

export function AllTrophiesView({ trophies, onBack }: AllTrophiesViewProps) {
  const { theme } = useAppTheme();
  const { width: SCREEN_WIDTH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { width: gridWidth, onLayout: onGridLayout } = useContainerWidth();
  const SMALL_SIZE = Math.max(
    56,
    getGridCellSize((gridWidth || SCREEN_WIDTH) - 2 * GRID_PADDING, 4, CARD_GAP)
  );
  const LARGE_SIZE = SMALL_SIZE * 2 + CARD_GAP;
  const styles = useMemo(
    () => createAllTrophiesStyles(SCREEN_WIDTH, SMALL_SIZE, LARGE_SIZE, insets.top + 8),
    [SCREEN_WIDTH, SMALL_SIZE, LARGE_SIZE, insets.top]
  );
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [expandedTrophyId, setExpandedTrophyId] = useState<string | null>(null);
  
  // Animated display values for stats
  const [displayEarned, setDisplayEarned] = useState(0);
  const [displayRemaining, setDisplayRemaining] = useState(0);
  const [displayComplete, setDisplayComplete] = useState(0);
  
  // Stats animation values
  const earnedAnim = useRef(new Animated.Value(0)).current;
  const remainingAnim = useRef(new Animated.Value(0)).current;
  const completeAnim = useRef(new Animated.Value(0)).current;
  
  // Animation values for each trophy
  const animationRefs = useRef<Map<string, {
    cardScale: Animated.Value;
    iconSize: Animated.Value;
    textOpacity: Animated.Value;
    textTranslateY: Animated.Value;
    rarityOpacity: Animated.Value;
    descOpacity: Animated.Value;
    progressOpacity: Animated.Value;
  }>>(new Map());

  // Initialize animation values for trophies
  const getAnimationValues = (trophyId: string) => {
    if (!animationRefs.current.has(trophyId)) {
      const smallIconSize = SMALL_SIZE * 0.55; // 55% of card size
      const largeIconSize = LARGE_SIZE * 0.32; // Reduced to 32% to fit more content
      
      animationRefs.current.set(trophyId, {
        cardScale: new Animated.Value(1),
        iconSize: new Animated.Value(smallIconSize),
        textOpacity: new Animated.Value(0),
        textTranslateY: new Animated.Value(10),
        rarityOpacity: new Animated.Value(0),
        descOpacity: new Animated.Value(0),
        progressOpacity: new Animated.Value(0),
      });
    }
    return animationRefs.current.get(trophyId)!;
  };

  // Handle hardware back button on Android
  useEffect(() => {
    const backAction = () => {
      onBack();
      return true; // Prevent default behavior
    };

    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);

    return () => backHandler.remove();
  }, [onBack]);
  
  const categories = useMemo(() => {
    const cards = theme.colors.statCards;
    return [
      { id: 'all', name: 'All', icon: 'trophy', color: theme.colors.primary },
      { id: 'unlocked', name: 'Earned', icon: 'checkmark-circle', color: theme.colors.trendUp },
      { id: 'locked', name: 'Locked', icon: 'lock-closed', color: theme.colors.textMuted },
      { id: 'streak', name: 'Streak', icon: 'flame', color: cards[0].color },
      { id: 'completion', name: 'Goals', icon: 'target', color: cards[1].color },
      { id: 'consistency', name: 'Daily', icon: 'calendar', color: cards[2].color },
      { id: 'specialty', name: 'Special', icon: 'star', color: cards[3].color },
      { id: 'legendary', name: 'Legend', icon: 'diamond', color: theme.colors.accent },
    ];
  }, [theme]);

  const getFilteredTrophies = () => {
    switch (selectedCategory) {
      case 'unlocked':
        return trophies.filter(t => t.isUnlocked);
      case 'locked':
        return trophies.filter(t => !t.isUnlocked);
      case 'all':
        return trophies;
      default:
        return trophies.filter(t => t.category === selectedCategory);
    }
  };

  const filteredTrophies = getFilteredTrophies();
  const unlockedCount = trophies.filter(t => t.isUnlocked).length;
  const totalCount = trophies.length;
  const completionPercentage = Math.round((unlockedCount / totalCount) * 100);

  // Animate stats on mount
  useEffect(() => {
    // Add listeners to update display values
    const earnedListener = earnedAnim.addListener(({ value }) => {
      setDisplayEarned(Math.round(value));
    });
    const remainingListener = remainingAnim.addListener(({ value }) => {
      setDisplayRemaining(Math.round(value));
    });
    const completeListener = completeAnim.addListener(({ value }) => {
      setDisplayComplete(Math.round(value));
    });

    // Start animations
    Animated.parallel([
      Animated.timing(earnedAnim, {
        toValue: unlockedCount,
        duration: 1000,
        useNativeDriver: false,
      }),
      Animated.timing(remainingAnim, {
        toValue: totalCount - unlockedCount,
        duration: 1000,
        useNativeDriver: false,
      }),
      Animated.timing(completeAnim, {
        toValue: completionPercentage,
        duration: 1000,
        useNativeDriver: false,
      }),
    ]).start();

    // Cleanup listeners
    return () => {
      earnedAnim.removeListener(earnedListener);
      remainingAnim.removeListener(remainingListener);
      completeAnim.removeListener(completeListener);
    };
  }, [unlockedCount, totalCount, completionPercentage]);

  const getRarityGradient = (rarity: Trophy['rarity']) => {
    switch (rarity) {
      case 'bronze': return ['#cd7f32', '#8b5a2b'];
      case 'silver': return ['#c0c0c0', '#a8a8a8'];
      case 'gold': return ['#ffd700', '#ffb347'];
      case 'platinum': return ['#e5e4e2', '#b8b8b8'];
      default: return ['#6b7280', '#4b5563'];
    }
  };

  const getRarityBg = (rarity: Trophy['rarity']) => {
    switch (rarity) {
      case 'bronze': return '#fef3c7';
      case 'silver': return '#f1f5f9';
      case 'gold': return '#fffbeb';
      case 'platinum': return '#f8fafc';
      default: return '#f9fafb';
    }
  };

  const getCategoryInfo = (categoryId: string) => {
    return categories.find(c => c.id === categoryId) || categories[0];
  };

  const handleTrophyPress = (trophyId: string) => {
    const isExpanding = expandedTrophyId !== trophyId;
    const anim = getAnimationValues(trophyId);
    const smallIconSize = SMALL_SIZE * 0.5;
    const largeIconSize = LARGE_SIZE * 0.35;

    if (isExpanding) {
      // Collapse any currently expanded trophy
      if (expandedTrophyId) {
        const prevAnim = getAnimationValues(expandedTrophyId);
        Animated.parallel([
          Animated.timing(prevAnim.cardScale, { toValue: 1, duration: 250, useNativeDriver: true }),
          Animated.timing(prevAnim.iconSize, { toValue: smallIconSize, duration: 250, useNativeDriver: false }),
          Animated.timing(prevAnim.textOpacity, { toValue: 0, duration: 150, useNativeDriver: true }),
          Animated.timing(prevAnim.rarityOpacity, { toValue: 0, duration: 150, useNativeDriver: true }),
          Animated.timing(prevAnim.descOpacity, { toValue: 0, duration: 150, useNativeDriver: true }),
          Animated.timing(prevAnim.progressOpacity, { toValue: 0, duration: 150, useNativeDriver: true }),
        ]).start();
      }

      // Expand the clicked trophy
      setExpandedTrophyId(trophyId);
      
      // Staggered animations for smooth effect
      Animated.sequence([
        // First scale the card and grow icon
        Animated.parallel([
          Animated.spring(anim.cardScale, { 
            toValue: 1.02, 
            tension: 40, 
            friction: 6, 
            useNativeDriver: true 
          }),
          Animated.spring(anim.iconSize, { 
            toValue: largeIconSize, // Responsive icon size
            tension: 40, 
            friction: 6, 
            useNativeDriver: false 
          }),
        ]),
        // Then show text with stagger
        Animated.parallel([
          Animated.timing(anim.rarityOpacity, { 
            toValue: 1, 
            duration: 200, 
            useNativeDriver: true 
          }),
          Animated.parallel([
            Animated.timing(anim.textOpacity, { 
              toValue: 1, 
              duration: 300, 
              delay: 50,
              useNativeDriver: true 
            }),
            Animated.spring(anim.textTranslateY, { 
              toValue: 0, 
              tension: 40, 
              friction: 7,
              delay: 50,
              useNativeDriver: true 
            }),
          ]),
          Animated.timing(anim.descOpacity, { 
            toValue: 1, 
            duration: 300, 
            delay: 100,
            useNativeDriver: true 
          }),
          Animated.timing(anim.progressOpacity, { 
            toValue: 1, 
            duration: 300, 
            delay: 150,
            useNativeDriver: true 
          }),
        ]),
      ]).start();
    } else {
      // Collapse the clicked trophy
      Animated.parallel([
        Animated.spring(anim.cardScale, { toValue: 1, tension: 40, friction: 7, useNativeDriver: true }),
        Animated.timing(anim.iconSize, { toValue: smallIconSize, duration: 250, useNativeDriver: false }),
        Animated.timing(anim.textOpacity, { toValue: 0, duration: 150, useNativeDriver: true }),
        Animated.timing(anim.textTranslateY, { toValue: 10, duration: 150, useNativeDriver: true }),
        Animated.timing(anim.rarityOpacity, { toValue: 0, duration: 150, useNativeDriver: true }),
        Animated.timing(anim.descOpacity, { toValue: 0, duration: 150, useNativeDriver: true }),
        Animated.timing(anim.progressOpacity, { toValue: 0, duration: 150, useNativeDriver: true }),
      ]).start(() => {
        setExpandedTrophyId(null);
      });
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.bg }]}>
      {/* Header with Gradient */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <TouchableOpacity 
            style={[styles.backButton, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} 
            onPress={onBack}
            activeOpacity={0.7}
          >
            <Ionicons name="chevron-back" size={28} color={theme.colors.text} />
          </TouchableOpacity>
          <View style={styles.headerContent}>
            <Text style={[styles.title, { color: theme.colors.text }]}>Trophy Collection</Text>
            <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>Your achievements await</Text>
          </View>
        </View>
        
        {/* Stats Card with Animated Numbers */}
        <View style={[styles.statsCard, { backgroundColor: theme.colors.surface }]}>
          <View style={styles.statItem}>
            <Text style={[styles.statNumber, { color: theme.colors.text }]}>{displayEarned}</Text>
            <Text style={[styles.statLabel, { color: theme.colors.textMuted }]}>Earned</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: theme.colors.border }]} />
          <View style={styles.statItem}>
            <Text style={[styles.statNumber, { color: theme.colors.text }]}>{displayRemaining}</Text>
            <Text style={[styles.statLabel, { color: theme.colors.textMuted }]}>Remaining</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: theme.colors.border }]} />
          <View style={styles.statItem}>
            <Text style={[styles.statNumber, { color: theme.colors.text }]}>{displayComplete}%</Text>
            <Text style={[styles.statLabel, { color: theme.colors.textMuted }]}>Complete</Text>
          </View>
        </View>
      </View>

      {/* Modern Category Filter */}
      <View style={[styles.filterSection, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterContainer}
        >
          {categories.map(category => {
            const isActive = selectedCategory === category.id;
            return (
              <TouchableOpacity
                key={category.id}
                style={[
                  styles.filterChip,
                  { backgroundColor: theme.colors.surfaceAlt },
                  isActive && { 
                    backgroundColor: category.color + '20',
                    borderColor: category.color,
                  }
                ]}
                onPress={() => setSelectedCategory(category.id)}
              >
                <View style={[
                  styles.chipIconContainer,
                  { backgroundColor: theme.colors.border },
                  isActive && { backgroundColor: category.color }
                ]}>
                  <Ionicons 
                    name={category.icon as any} 
                    size={14} 
                    color={isActive ? '#ffffff' : category.color} 
                  />
                </View>
                <Text style={[
                  styles.chipText,
                  { color: theme.colors.textMuted },
                  isActive && { color: category.color, fontWeight: '600' }
                ]}>
                  {category.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Responsive Trophy Grid */}
      <ScrollView style={[styles.trophiesContainer, { backgroundColor: theme.colors.bg }]} showsVerticalScrollIndicator={false}>
        {filteredTrophies.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="trophy-outline" size={64} color={theme.colors.border} />
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>No trophies found</Text>
            <Text style={[styles.emptySubtitle, { color: theme.colors.textMuted }]}>Try selecting a different category</Text>
          </View>
        ) : (
          <View style={styles.trophiesGrid} onLayout={onGridLayout}>
            {filteredTrophies.map(trophy => {
              const isExpanded = expandedTrophyId === trophy.id;
              const anim = getAnimationValues(trophy.id);
              
              return (
                <Animated.View 
                  key={trophy.id}
                  style={[
                    isExpanded ? styles.trophyCardExpanded : styles.trophyCardCollapsed,
                    {
                      width: isExpanded ? LARGE_SIZE : SMALL_SIZE,
                      height: isExpanded ? LARGE_SIZE : SMALL_SIZE,
                      transform: [{ scale: anim.cardScale }],
                    }
                  ]}
                >
                  <TouchableOpacity 
                    style={[
                      styles.trophyCard,
                      trophy.isUnlocked && styles.trophyCardUnlocked,
                      { backgroundColor: trophy.isUnlocked ? getRarityBg(trophy.rarity) : theme.colors.surface, borderColor: theme.colors.border }
                    ]}
                    activeOpacity={0.7}
                    onPress={() => handleTrophyPress(trophy.id)}
                  >
                    {/* Trophy Icon - Always Visible */}
                    <View style={[
                      styles.trophyIconContainer,
                      isExpanded && styles.trophyIconContainerExpanded
                    ]}>
                      {trophy.isUnlocked && isExpanded && (
                        <Animated.View 
                          style={[
                            styles.rarityGlow,
                            { 
                              backgroundColor: getRarityGradient(trophy.rarity)[0] + '40',
                              opacity: anim.rarityOpacity
                            }
                          ]} 
                        />
                      )}
                      <Animated.Image 
                        source={trophy.icon}
                        style={[
                          {
                            width: anim.iconSize,
                            height: anim.iconSize,
                          },
                          !trophy.isUnlocked && styles.trophyIconLocked
                        ]}
                        resizeMode="contain"
                      />
                      
                      {/* Lock icon for locked trophies - only when collapsed */}
                      {!trophy.isUnlocked && !isExpanded && (
                        <View style={styles.miniLockBadge}>
                          <Ionicons name="lock-closed" size={12} color={theme.colors.textMuted} />
                        </View>
                      )}
                    </View>
                    
                    {/* Expanded Content with Staggered Animations */}
                    {isExpanded && (
                      <View style={styles.expandedContent}>
                        {/* Rarity Indicator */}
                        <Animated.View 
                          style={[
                            styles.rarityContainer,
                            { opacity: anim.rarityOpacity }
                          ]}
                        >
                          <View style={[
                            styles.rarityBadge,
                            { backgroundColor: getRarityGradient(trophy.rarity)[0] }
                          ]} />
                          <Text style={[styles.rarityText, { color: theme.colors.textMuted }]}>{trophy.rarity?.toUpperCase() || 'COMMON'}</Text>
                        </Animated.View>
                        
                        {/* Trophy Name with Slide + Fade */}
                        <Animated.Text 
                          style={[
                            styles.trophyName,
                            !trophy.isUnlocked && styles.trophyNameLocked,
                            {
                              color: theme.colors.text,
                              opacity: anim.textOpacity,
                              transform: [{ translateY: anim.textTranslateY }]
                            }
                          ]}
                          numberOfLines={2}
                        >
                          {trophy.name}
                        </Animated.Text>
                        
                        {/* Description with Fade */}
                        <Animated.Text 
                          style={[
                            styles.trophyDescription,
                            !trophy.isUnlocked && styles.trophyDescriptionLocked,
                            { color: theme.colors.textMuted, opacity: anim.descOpacity }
                          ]}
                        >
                          {trophy.description}
                        </Animated.Text>

                        {/* Enhanced Progress Bar */}
                        {!trophy.isUnlocked && trophy.maxProgress > 1 && (
                          <Animated.View 
                            style={[
                              styles.progressSection,
                              { opacity: anim.progressOpacity }
                            ]}
                          >
                            <View style={styles.progressHeader}>
                              <Text style={[styles.progressLabel, { color: theme.colors.textMuted }]}>Progress</Text>
                              <Text style={[styles.progressNumbers, { color: theme.colors.text }]}>
                                {trophy.progress}/{trophy.maxProgress}
                              </Text>
                            </View>
                            <View style={styles.progressBar}>
                              <View 
                                style={[
                                  styles.progressFill,
                                  { 
                                    width: `${Math.min((trophy.progress / trophy.maxProgress) * 100, 100)}%`,
                                    backgroundColor: getCategoryInfo(trophy.category).color
                                  }
                                ]} 
                              />
                            </View>
                          </Animated.View>
                        )}

                        {/* Unlocked Badge */}
                        {trophy.isUnlocked && (
                          <Animated.View 
                            style={[
                              styles.unlockedBadge,
                              { backgroundColor: theme.colors.primarySoft, opacity: anim.progressOpacity }
                            ]}
                          >
                            <Ionicons name="checkmark-circle" size={16} color={theme.colors.primary} />
                            <Text style={[styles.unlockedText, { color: theme.colors.primary }]}>EARNED</Text>
                          </Animated.View>
                        )}
                      </View>
                    )}
                  </TouchableOpacity>
                </Animated.View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function createAllTrophiesStyles(SCREEN_WIDTH: number, SMALL_SIZE: number, LARGE_SIZE: number, headerTop: number) {
  return StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  
  // Header Styles
  header: {
    backgroundColor: 'transparent',
    paddingTop: headerTop,
    paddingBottom: 20,
    paddingHorizontal: 20,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  headerContent: {
    flex: 1,
  },
  title: {
    fontSize: Math.max(22, Math.min(32, SCREEN_WIDTH * 0.08)),
    fontWeight: '800',
    color: '#1f2937',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: '#6b7280',
    fontWeight: '500',
  },
  
  // Stats Card
  statsCard: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 20,
    marginHorizontal: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statNumber: {
    fontSize: Math.max(20, SCREEN_WIDTH * 0.06), // Responsive: 6% of screen width
    fontWeight: '700',
    color: '#1f2937',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: Math.max(10, SCREEN_WIDTH * 0.03), // Responsive: 3% of screen width
    color: '#6b7280',
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  statDivider: {
    width: 1,
    backgroundColor: '#e5e7eb',
    marginHorizontal: 16,
  },
  
  // Filter Section
  filterSection: {
    backgroundColor: '#ffffff',
    paddingVertical: 16,
    marginTop: 16,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#f1f5f9',
  },
  filterContainer: {
    paddingHorizontal: 20,
    gap: 12,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 25,
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: 'transparent',
    minWidth: 80,
  },
  chipIconContainer: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    backgroundColor: '#e2e8f0',
  },
  chipText: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '500',
  },
  
  // Trophy Grid
  trophiesContainer: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  trophiesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: GRID_PADDING - CARD_GAP / 2, // Adjust for card margins
  },
  trophyCardCollapsed: {
    margin: CARD_GAP / 2,
  },
  trophyCardExpanded: {
    margin: CARD_GAP / 2,
  },
  trophyCard: {
    width: '100%',
    height: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 4, // Minimal padding for maximum content space
    borderWidth: 1.5,
    borderColor: '#f1f5f9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 6,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  trophyCardUnlocked: {
    borderColor: '#e2e8f0',
  },
  
  // Trophy Icon
  trophyIconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: 1,
  },
  trophyIconContainerExpanded: {
    marginBottom: 3,
  },
  trophyIconLocked: {
    opacity: 0.35,
  },
  miniLockBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: SMALL_SIZE * 0.25,
    height: SMALL_SIZE * 0.25,
    borderRadius: SMALL_SIZE * 0.125,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  rarityGlow: {
    position: 'absolute',
    width: LARGE_SIZE * 0.5,
    height: LARGE_SIZE * 0.5,
    borderRadius: LARGE_SIZE * 0.25,
  },
  expandedContent: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 2,
    paddingVertical: 1,
    flex: 1,
    justifyContent: 'center',
  },
  
  // Rarity Badge
  rarityContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  rarityBadge: {
    width: Math.max(4, LARGE_SIZE * 0.025),
    height: Math.max(4, LARGE_SIZE * 0.025),
    borderRadius: Math.max(2, LARGE_SIZE * 0.0125),
    marginRight: 3,
  },
  rarityText: {
    fontSize: Math.max(7, LARGE_SIZE * 0.045),
    color: '#64748b',
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  
  // Trophy Content
  trophyName: {
    fontSize: Math.max(11, LARGE_SIZE * 0.075), // Compact size
    fontWeight: '700',
    color: '#1f2937',
    marginBottom: 2,
    lineHeight: Math.max(14, LARGE_SIZE * 0.09),
    textAlign: 'center',
    paddingHorizontal: 3,
  },
  trophyNameLocked: {
    color: '#94a3b8',
  },
  trophyDescription: {
    fontSize: Math.max(9, LARGE_SIZE * 0.055), // Smaller, compact
    color: '#64748b',
    lineHeight: Math.max(12, LARGE_SIZE * 0.07),
    marginBottom: 4,
    textAlign: 'center',
    paddingHorizontal: 3,
  },
  trophyDescriptionLocked: {
    color: '#cbd5e1',
  },
  
  // Progress Section
  progressSection: {
    marginTop: 3,
    width: '100%',
    paddingHorizontal: 3,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  progressLabel: {
    fontSize: Math.max(6, LARGE_SIZE * 0.04),
    color: '#64748b',
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.2,
  },
  progressNumbers: {
    fontSize: Math.max(7, LARGE_SIZE * 0.045),
    color: '#475569',
    fontWeight: '600',
  },
  progressBar: {
    height: Math.max(3, LARGE_SIZE * 0.02),
    backgroundColor: '#e2e8f0',
    borderRadius: Math.max(1.5, LARGE_SIZE * 0.01),
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Math.max(1.5, LARGE_SIZE * 0.01),
  },
  
  // Badges and Overlays
  unlockedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 3,
    paddingVertical: Math.max(3, LARGE_SIZE * 0.02),
    paddingHorizontal: Math.max(6, LARGE_SIZE * 0.04),
    backgroundColor: '#dcfce7',
    borderRadius: 6,
  },
  unlockedText: {
    fontSize: Math.max(7, LARGE_SIZE * 0.045),
    color: '#16a34a',
    fontWeight: '700',
    marginLeft: 2,
    letterSpacing: 0.2,
  },
  
  // Empty State
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#64748b',
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#94a3b8',
  },
});
}
