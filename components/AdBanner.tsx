import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';
import { ADS } from '../constants/ads';
import { shouldEnableAds, getEnvironmentInfo } from '../utils/platform';

interface AdBannerProps {
  style?: any;
  size?: BannerAdSize;
}

const AdBanner: React.FC<AdBannerProps> = ({ style, size = BannerAdSize.FULL_BANNER }) => {
  const [adLoaded, setAdLoaded] = useState(false);
  const [adError, setAdError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Check if ads should be enabled
  const adsEnabled = shouldEnableAds();
  const envInfo = getEnvironmentInfo();

  const handleAdLoaded = () => {
    console.log('✅ Banner ad loaded successfully');
    setAdLoaded(true);
    setAdError(false);
    setIsLoading(false);
  };

  const handleAdError = (error: any) => {
    console.log('❌ Banner ad error details:', JSON.stringify(error, null, 2));
    console.log('❌ Ad Unit ID being used:', ADS.banner);
    console.log('❌ __DEV__ mode:', __DEV__);
    setAdError(true);
    setAdLoaded(false);
    setIsLoading(false);
  };

  // Debug logging on mount
  React.useEffect(() => {
    console.log('🔍 Banner ad component mounted');
    console.log('🔍 Environment info:', envInfo);
    console.log('🔍 Ad Unit ID:', ADS.banner);
    console.log('🔍 Development mode:', __DEV__);
    console.log('🔍 Banner size:', size);
    console.log('🔍 Ads enabled:', adsEnabled);
  }, [size, adsEnabled, envInfo]);

  // Add timeout to prevent infinite loading
  React.useEffect(() => {
    const timeout = setTimeout(() => {
      if (!adLoaded && !adError) {
        console.log('⚠️ Banner ad loading timeout after 10 seconds');
        console.log('⚠️ This might indicate an issue with the ad unit ID or network');
        setAdError(true);
        setIsLoading(false);
      }
    }, 10000); // 10 second timeout

    return () => clearTimeout(timeout);
  }, [adLoaded, adError]);

  // If ads are not enabled (Expo Go, web, etc.), show mock ad
  if (!adsEnabled) {
    return (
      <View style={[styles.container, style]}>
        <View style={styles.mockAd}>
          <Text style={styles.mockAdText}>📱 Banner Ads Ready</Text>
          <Text style={styles.mockAdSubtext}>
            {envInfo.isExpoGo ? 'Available in EAS builds' : 'Ads disabled for this environment'}
          </Text>
        </View>
      </View>
    );
  }

  // Show mock ad only if there's an error loading the real ad
  if (adError) {
    return (
      <View style={[styles.container, style]}>
        <View style={styles.mockAd}>
          <Text style={styles.mockAdText}>📱 Banner Ads Ready</Text>
          <Text style={styles.mockAdSubtext}>
            {__DEV__ ? 'Banner ads work in EAS builds' : 'Ad failed to load'}
          </Text>
        </View>
      </View>
    );
  }

  // Show loading state while ad is loading
  if (isLoading && !adLoaded && !adError) {
    return (
      <View style={[styles.container, style]}>
        <View style={[styles.mockAd, { backgroundColor: '#f9f9f9', borderStyle: 'solid' }]}>
          <Text style={[styles.mockAdText, { color: '#999' }]}>⏳ Loading Ad...</Text>
          <Text style={[styles.mockAdSubtext, { color: '#ccc' }]}>Using test ads in development</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, style]}>
      <BannerAd
        unitId={ADS.banner}
        size={BannerAdSize.BANNER} // Try standard banner instead of full banner
        requestOptions={{
          requestNonPersonalizedAdsOnly: true, // Try non-personalized
          keywords: ['games', 'productivity', 'habits'],
        }}
        onAdLoaded={handleAdLoaded}
        onAdFailedToLoad={handleAdError}
        onAdOpened={() => console.log('📱 Banner ad opened')}
        onAdClosed={() => console.log('📱 Banner ad closed')}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 10,
  },
  mockAd: {
    backgroundColor: '#f3f4f6',
    borderWidth: 2,
    borderColor: '#e5e7eb',
    borderStyle: 'dashed',
    borderRadius: 8,
    padding: 20,
    alignItems: 'center',
    minWidth: 320,
    minHeight: 50,
  },
  mockAdText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#6b7280',
  },
  mockAdSubtext: {
    fontSize: 12,
    color: '#9ca3af',
    marginTop: 4,
  },
});

export default AdBanner;
