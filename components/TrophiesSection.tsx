import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { Trophy } from '../types/level';
import { getGridCellSize, useContainerWidth } from '../hooks/useContainerWidth';

interface TrophiesSectionProps {
  trophies: Trophy[];
  onViewAll: () => void;
  compact?: boolean;
}

const GRID_PADDING = 16;
const CARD_GAP = 8;

export function TrophiesSection({ trophies, onViewAll, compact = false }: TrophiesSectionProps) {
  const { theme } = useAppTheme();
  const { width: gridWidth, onLayout: onGridLayout } = useContainerWidth();
  const SMALL_SIZE = Math.max(
    56,
    getGridCellSize((gridWidth || 320) - 2 * GRID_PADDING, 4, CARD_GAP)
  );
  const LARGE_SIZE = SMALL_SIZE * 2 + CARD_GAP;
  const styles = useMemo(() => createTrophiesStyles(LARGE_SIZE), [LARGE_SIZE]);
  // Only show unlocked trophies
  const unlockedTrophies = trophies.filter(trophy => trophy.isUnlocked);
  const [expandedTrophyId, setExpandedTrophyId] = useState<string | null>(null);
  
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
      const smallIconSize = SMALL_SIZE * 0.55;
      const largeIconSize = LARGE_SIZE * 0.32;
      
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

  const getRarityColor = (rarity: Trophy['rarity']) => {
    switch (rarity) {
      case 'bronze': return '#cd7f32';
      case 'silver': return '#c0c0c0';
      case 'gold': return '#ffd700';
      case 'platinum': return '#e5e4e2';
      default: return '#6b7280';
    }
  };

  const getRarityBg = (rarity: Trophy['rarity']) => {
    switch (rarity) {
      case 'bronze': return '#fdf2f8';
      case 'silver': return '#f8fafc';
      case 'gold': return '#fffbeb';
      case 'platinum': return '#fafafa';
      default: return '#f9fafb';
    }
  };

  const getRarityGradient = (rarity: Trophy['rarity']) => {
    switch (rarity) {
      case 'bronze': return ['#cd7f32', '#8b5a2b'];
      case 'silver': return ['#c0c0c0', '#a8a8a8'];
      case 'gold': return ['#ffd700', '#ffb347'];
      case 'platinum': return ['#e5e4e2', '#b8b8b8'];
      default: return ['#6b7280', '#4b5563'];
    }
  };

  const handleTrophyPress = (trophyId: string) => {
    const isExpanding = expandedTrophyId !== trophyId;
    const anim = getAnimationValues(trophyId);
    const smallIconSize = SMALL_SIZE * 0.55;
    const largeIconSize = LARGE_SIZE * 0.32;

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
            toValue: largeIconSize,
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
    <View style={[styles.container, compact && styles.containerCompact]}>
      <View style={[styles.header, compact && styles.headerCompact]}>
        <Text style={[styles.title, { color: theme.colors.text }]}>🏆 Your Trophies</Text>
        <TouchableOpacity style={[styles.viewAllButton, { backgroundColor: theme.colors.primarySoft }]} onPress={onViewAll}>
          <Text style={[styles.viewAllText, { color: theme.colors.primary }]}>View All</Text>
          <Ionicons name="chevron-forward" size={14} color={theme.colors.primary} />
        </TouchableOpacity>
      </View>

      {unlockedTrophies.length === 0 ? (
        <View style={[styles.emptyState, compact && styles.emptyStateCompact, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text style={styles.emptyIcon}>🏆</Text>
          <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>No trophies yet</Text>
          <Text style={[styles.emptyText, { color: theme.colors.textMuted }]}>Complete habits to earn your first trophy!</Text>
        </View>
      ) : (
        <View style={[styles.trophiesTray, compact && styles.trophiesTrayCompact, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <View style={styles.trophiesGrid} onLayout={onGridLayout}>
          {unlockedTrophies.slice(0, 8).map(trophy => {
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
                    { backgroundColor: getRarityBg(trophy.rarity) }
                  ]}
                  activeOpacity={0.7}
                  onPress={() => handleTrophyPress(trophy.id)}
                >
                  {/* Trophy Icon */}
                  <View style={[
                    styles.trophyIconContainer,
                    isExpanded && styles.trophyIconContainerExpanded
                  ]}>
                    {isExpanded && (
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
                        }
                      ]}
                      resizeMode="contain"
                    />
                  </View>
                  
                  {/* Rarity Badge - Only show when collapsed */}
                  {!isExpanded && (
                    <View
                      style={[
                        styles.rarityBadge,
                        { backgroundColor: getRarityColor(trophy.rarity) }
                      ]}
                    />
                  )}

                  {/* Expanded Content */}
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
                          styles.rarityDot,
                          { backgroundColor: getRarityGradient(trophy.rarity)[0] }
                        ]} />
                        <Text style={[styles.rarityText, { color: theme.colors.textMuted }]}>{trophy.rarity?.toUpperCase() || 'COMMON'}</Text>
                      </Animated.View>
                      
                      {/* Trophy Name */}
                      <Animated.Text 
                        style={[
                          styles.trophyName,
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
                      
                      {/* Description */}
                      <Animated.Text 
                        style={[
                          styles.trophyDescription,
                          { color: theme.colors.textMuted, opacity: anim.descOpacity }
                        ]}
                      >
                        {trophy.description}
                      </Animated.Text>

                      {/* Unlocked Badge */}
                      <Animated.View 
                        style={[
                          styles.unlockedBadge,
                          { backgroundColor: theme.colors.primarySoft, opacity: anim.progressOpacity }
                        ]}
                      >
                        <Ionicons name="checkmark-circle" size={14} color="#10b981" />
                        <Text style={[styles.unlockedText, { color: theme.colors.primary }]}>EARNED</Text>
                      </Animated.View>
                    </View>
                  )}
                </TouchableOpacity>
              </Animated.View>
            );
          })}
          </View>
        </View>
      )}
    </View>
  );
}

function createTrophiesStyles(LARGE_SIZE: number) {
  return StyleSheet.create({
  container: {
    marginTop: 24,
    marginBottom: 16,
  },
  containerCompact: {
    flex: 1,
    minHeight: 0,
    marginTop: 0,
    marginBottom: 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  headerCompact: {
    paddingHorizontal: 4,
    marginBottom: 10,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1f2937',
  },
  viewAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: '#f5f3ff',
    borderRadius: 12,
  },
  viewAllText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#9333ea',
    marginRight: 4,
  },
  
  // Empty State
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 32,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    marginHorizontal: 16,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    borderStyle: 'dashed',
  },
  emptyStateCompact: {
    flex: 1,
    justifyContent: 'center',
    marginHorizontal: 0,
    paddingVertical: 20,
    borderRadius: 20,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#64748b',
    marginBottom: 4,
  },
  emptyText: {
    fontSize: 13,
    color: '#94a3b8',
    textAlign: 'center',
  },

  // Trophy Tray Container
  trophiesTray: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    marginHorizontal: 16,
    paddingVertical: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  trophiesTrayCompact: {
    flex: 1,
    minHeight: 0,
    marginHorizontal: 0,
    overflow: 'hidden',
  },
  
  // Compact Trophy Grid (same as AllTrophiesView)
  trophiesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: GRID_PADDING - CARD_GAP / 2,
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
    borderRadius: 12,
    padding: 4,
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
  trophyIconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: 1,
  },
  trophyIconContainerExpanded: {
    marginBottom: 3,
  },
  rarityGlow: {
    position: 'absolute',
    width: LARGE_SIZE * 0.5,
    height: LARGE_SIZE * 0.5,
    borderRadius: LARGE_SIZE * 0.25,
  },
  rarityBadge: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  
  // Expanded Content Styles
  expandedContent: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 2,
    paddingVertical: 1,
    flex: 1,
    justifyContent: 'center',
  },
  rarityContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  rarityDot: {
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
  trophyName: {
    fontSize: Math.max(11, LARGE_SIZE * 0.075),
    fontWeight: '700',
    color: '#1f2937',
    marginBottom: 2,
    lineHeight: Math.max(14, LARGE_SIZE * 0.09),
    textAlign: 'center',
    paddingHorizontal: 3,
  },
  trophyDescription: {
    fontSize: Math.max(9, LARGE_SIZE * 0.055),
    color: '#64748b',
    lineHeight: Math.max(12, LARGE_SIZE * 0.07),
    marginBottom: 4,
    textAlign: 'center',
    paddingHorizontal: 3,
  },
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
});
}
