import { SHOW_ADS } from '../constants/ads';

const AdService = {
  isRewardedAdReady(): boolean {
    return SHOW_ADS;
  },

  async showRewardedAd(): Promise<{ shown: boolean; rewarded: boolean }> {
    if (!SHOW_ADS) {
      return { shown: false, rewarded: false };
    }
    return { shown: false, rewarded: false };
  },
};

export default AdService;