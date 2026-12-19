import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AdService from '../utils/adService';
import { shouldEnableAds, getEnvironmentInfo } from '../utils/platform';

interface RewardedAdOfferProps {
  type: 'xp_boost' | 'streak_freeze' | 'double_completion' | 'unlock_feature';
  onReward: (reward: { type: string; value: number }) => void;
  style?: any;
  disabled?: boolean;
}

const RewardedAdOffer: React.FC<RewardedAdOfferProps> = ({ 
  type, 
  onReward, 
  style,
  disabled = false 
}) => {
  const [isLoading, setIsLoading] = useState(false);

  const getRewardConfig = () => {
    switch (type) {
      case 'xp_boost':
        return {
          title: '2x XP Boost',
          description: 'Double XP for 1 hour',
          icon: 'flash' as const,
          color: '#f59e0b',
          reward: { type: 'xp_multiplier', value: 2 }
        };
      case 'streak_freeze':
        return {
          title: 'Streak Freeze',
          description: 'Protect your streak for 1 day',
          icon: 'shield' as const,
          color: '#3b82f6',
          reward: { type: 'streak_protection', value: 1 }
        };
      case 'double_completion':
        return {
          title: 'Double Progress',
          description: 'Next completion counts as 2',
          icon: 'duplicate' as const,
          color: '#10b981',
          reward: { type: 'double_progress', value: 1 }
        };
      case 'unlock_feature':
        return {
          title: 'Premium Feature',
          description: 'Unlock advanced stats for 7 days',
          icon: 'star' as const,
          color: '#8b5cf6',
          reward: { type: 'premium_access', value: 7 }
        };
      default:
        return {
          title: 'Bonus Reward',
          description: 'Watch ad for bonus',
          icon: 'gift' as const,
          color: '#ef4444',
          reward: { type: 'bonus', value: 1 }
        };
    }
  };

  const config = getRewardConfig();

  const handleWatchAd = async () => {
    if (disabled || isLoading) return;

    // Check if ads are enabled in this environment
    if (!shouldEnableAds()) {
      const envInfo = getEnvironmentInfo();
      const message = envInfo.isExpoGo 
        ? 'Rewarded ads work in EAS builds. For now, enjoy the reward!'
        : 'Ads are not available in this environment. Enjoy the reward!';
      
      Alert.alert('Debug Mode 🎉', message, [
        { 
          text: 'Get Reward!', 
          onPress: () => onReward(config.reward),
          style: 'default' 
        }
      ]);
      return;
    }

    if (!AdService.isRewardedAdReady()) {
      Alert.alert('Ad Not Ready', 'Please try again in a moment.');
      return;
    }

    setIsLoading(true);

    try {
      const result = await AdService.showRewardedAd();
      
      if (result.shown && result.rewarded) {
        onReward(config.reward);
        
        Alert.alert(
          'Reward Earned! 🎉',
          `You unlocked: ${config.title}`,
          [{ text: 'Awesome!', style: 'default' }]
        );
      } else if (result.shown && !result.rewarded) {
        Alert.alert(
          'Ad Closed',
          'You need to watch the full ad to earn the reward.',
          [{ text: 'OK', style: 'default' }]
        );
      }
    } catch (error) {
      console.error('Rewarded ad error:', error);
      Alert.alert('Error', 'Failed to show ad. Please try again later.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <TouchableOpacity 
      style={[styles.container, { borderColor: config.color }, style]}
      onPress={handleWatchAd}
      disabled={disabled || isLoading}
      activeOpacity={0.7}
    >
      <View style={styles.content}>
        <View style={[styles.iconContainer, { backgroundColor: config.color }]}>
          <Ionicons name={config.icon} size={20} color="white" />
        </View>
        <View style={styles.textContainer}>
          <Text style={styles.title}>{config.title}</Text>
          <Text style={styles.description}>{config.description}</Text>
        </View>
        <View style={styles.adBadge}>
          <Ionicons name="play" size={12} color="#666" />
          <Text style={styles.adText}>AD</Text>
        </View>
      </View>
      {isLoading && (
        <View style={styles.loadingOverlay}>
          <Text style={styles.loadingText}>Loading...</Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'white',
    borderRadius: 12,
    borderWidth: 2,
    margin: 8,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  textContainer: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 2,
  },
  description: {
    fontSize: 13,
    color: '#6b7280',
  },
  adBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f3f4f6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  adText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#666',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 14,
    color: '#666',
  },
});

export default RewardedAdOffer;
