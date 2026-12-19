const emptyInfo = { entitlements: { active: {} } };

const Purchases = {
  setLogLevel() {},
  configure() {},
  async getCustomerInfo() {
    return emptyInfo;
  },
  addCustomerInfoUpdateListener() {
    return { remove() {} };
  },
  async getOfferings() {
    return { current: null };
  },
  async purchasePackage() {
    throw new Error('Subscriptions are available in the Android app.');
  },
  async restorePurchases() {
    return emptyInfo;
  },
};

export const LOG_LEVEL = { DEBUG: 'DEBUG', INFO: 'INFO' };
export default Purchases;
