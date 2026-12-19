export const TestIds = {
  BANNER: 'test-banner',
  REWARDED_INTERSTITIAL: 'test-rewarded',
};

export const AdEventType = {
  LOADED: 'loaded',
  OPENED: 'opened',
  CLOSED: 'closed',
  ERROR: 'error',
};

export const RewardedAdEventType = {
  LOADED: 'rewarded_loaded',
  EARNED_REWARD: 'earned_reward',
};

export const BannerAdSize = {
  BANNER: 'BANNER',
  FULL_BANNER: 'FULL_BANNER',
};

export function BannerAd() {
  return null;
}

export const RewardedInterstitialAd = {
  createForAdRequest() {
    return {
      addAdEventListener() {
        return () => {};
      },
      load() {},
      show() {},
    };
  },
};
