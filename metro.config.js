const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const stubs = {
  'react-native-google-mobile-ads': path.resolve(__dirname, 'stubs/google-mobile-ads.js'),
  'react-native-purchases': path.resolve(__dirname, 'stubs/purchases.js'),
  '@react-native-community/datetimepicker': path.resolve(__dirname, 'stubs/datetimepicker.tsx'),
};

const defaultResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (stubs[moduleName]) {
    return { filePath: stubs[moduleName], type: 'sourceFile' };
  }
  if (defaultResolveRequest) {
    return defaultResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
