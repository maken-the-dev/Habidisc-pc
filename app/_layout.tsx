import '../utils/nativeAuthBounce';
import { Stack } from 'expo-router';
import { useCallback, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { FinishSplashContext, SplashCompleteContext } from '../contexts/SplashCompleteContext';
import { ThemeProvider, useAppTheme } from '../contexts/ThemeContext';
import { SeoHead } from '../components/SeoHead';
import { ThemeBackdrop } from '../components/ThemeBackdrop';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [splashDone, setSplashDone] = useState(false);

  const finishSplash = useCallback(() => {
    setSplashDone(true);
    SplashScreen.hideAsync().catch(() => {
      /* native splash may already be hidden */
    });
  }, []);

  return (
    <ThemeProvider>
      <FinishSplashContext.Provider value={finishSplash}>
        <SplashCompleteContext.Provider value={splashDone}>
          <ThemedRoot />
        </SplashCompleteContext.Provider>
      </FinishSplashContext.Provider>
    </ThemeProvider>
  );
}

function ThemedRoot() {
  const { theme } = useAppTheme();

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <SeoHead />
      <ThemeBackdrop />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: 'transparent' },
        }}
      >
        <Stack.Screen
          name="index"
          options={{
            headerShown: false,
            title: '',
          }}
        />
        <Stack.Screen
          name="login-callback"
          options={{
            headerShown: false,
            title: '',
          }}
        />
      </Stack>
    </GestureHandlerRootView>
  );
}
