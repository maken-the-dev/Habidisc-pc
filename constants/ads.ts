import { TestIds } from 'react-native-google-mobile-ads';

/** Flip to true before an AAB / store build. */
export const SHOW_ADS = false;

/** In __DEV__, use Google test ad units only when this is true (and SHOW_ADS). */
export const USE_TEST_AD_UNITS = false;

export function adUnitId(prodId: string): string {
  if (__DEV__ && USE_TEST_AD_UNITS && SHOW_ADS) {
    return TestIds.REWARDED_INTERSTITIAL;
  }
  return prodId;
}

/** Set your AdMob banner unit id before enabling SHOW_ADS in production. */
const BANNER_PRODUCTION = '';

export const ADS = {
  banner:
    __DEV__ && USE_TEST_AD_UNITS && SHOW_ADS ? TestIds.BANNER : BANNER_PRODUCTION,
};