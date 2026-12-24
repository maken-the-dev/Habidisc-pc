import { Fraunces_600SemiBold, useFonts } from '@expo-google-fonts/fraunces';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { SetStateAction, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, DeviceEventEmitter, Dimensions, Platform, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AdEventType, RewardedAdEventType, RewardedInterstitialAd, TestIds } from 'react-native-google-mobile-ads';
import Purchases, { CustomerInfo, LOG_LEVEL, PurchasesOffering } from 'react-native-purchases';
import { AddHabitDialogRN } from '../components/AddHabitDialogRN';
import { AllTrophiesView } from '../components/AllTrophiesView';
import { BottomNavBar, BottomNavPage, DESKTOP_NAV_WIDTH, useBottomNavBaseHeight, useBottomNavInset } from '../components/BottomNavBar';
import { ListTimeline } from '../components/ListTimeline';
import { HabitDetailView } from '../components/HabitDetailView';
import { LevelProgress } from '../components/LevelProgress';
import { LevelUpCelebration } from '../components/LevelUpCelebration';
import { ListDayNavigator } from '../components/ListDayNavigator';
import { ONBOARDING_KEYS, OnboardingFlow } from '../components/OnboardingFlow';
import { SettingsView } from '../components/SettingsView';
import { QrLinkScreen } from '../components/QrLinkScreen';
import { OverlapReview } from '../components/OverlapReview';
import { ProfileView } from '../components/ProfileView';
import { CornerDock } from '../components/CornerDock';
import { loadProfilePhotoUri } from '../utils/profilePhoto';
import { RoutineView } from '../components/RoutineView';
import { StatsRadialChart } from '../components/StatsRadialChart';
import { CurrentHabitCard } from '../components/CurrentHabitCard';
import { FlowMountains } from '../components/FlowMountains';
import { TodayHabits } from '../components/TodayHabits';
import { TodoDraft } from '../components/TodoComposer';
import { StatsView } from '../components/StatsViewRN';
import { SyncToast } from '../components/SyncToast';
import { SubscriptionModal } from '../components/SubscriptionModal';
import { useFinishSplash, useSplashComplete } from '../contexts/SplashCompleteContext';
import { useAppTheme } from '../contexts/ThemeContext';
import { ThemeBackdrop } from '../components/ThemeBackdrop';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import { Habit } from '../types/habit';
import { AudioService } from '../utils/audioService';
import { DeleteHabitChoice } from '../components/DeleteHabitDialog';
import { formatListDayLabel, filterHabitsForDay, getDayOfWeek, getTodayString, getDateString, isHabitCompleted, isTodo, minutesToTimeString, normalizeHabit, parseLocalDateString, removeHabitFromScheduleDays, startOfDay, findFreeHour, getHabitScheduleDays, touchHabit, withHabitCompletion } from '../utils/habitHelpers';
import { softenHabitColor } from '../utils/habitColor';
import { applyHomeWidgetToggles, consumeHomeWidgetToggles, publishHomeWidgets } from '../utils/homeWidgets';
import { consumeWidgetAction, subscribeWidgetAction, WidgetAction } from '../utils/widgetLink';
import { HABIT_COLOR_SCHEME, HabitLibrary, activeHabits, collectTodos, copyHabitsForTemplate, freshTemplateId, loadHabitLibrary, saveHabitLibrary, withActiveHabits } from '../utils/habitTemplates';
import { omitDeletedTemplates, omitLibraryIds, pullCloudLibrary, pushCloudLibrary, reconcileCloudLibrary } from '../utils/cloudSync';
import { libraryWithTombstones, stampDeletedIds } from '../utils/syncTombstones';
import { getDeviceToken, getPairSkipped, pullDeviceLibrary, pushDeviceLibrary, setDeviceToken, setPairSkipped } from '../utils/devicePair';
import { findHabitOverlaps, moveHabitToFreeTime, type HabitOverlap } from '../utils/habitOverlaps';
import { hasInternet, isNetworkError } from '../utils/network';
import { supabase } from '../utils/supabase';
import { LevelService } from '../utils/levelService';
import NotificationService from '../utils/notificationService';

type ScreenOrientationModule = typeof import('expo-screen-orientation');

function loadScreenOrientation(): ScreenOrientationModule | null {
  try {
    return require('expo-screen-orientation') as ScreenOrientationModule;
  } catch {
    return null;
  }
}

const ScreenOrientation = loadScreenOrientation();

// RevenueCat API Keys - Use PUBLIC keys only!
const REVENUECAT_API_KEY = Platform.select({
  android: 'goog_tdASlsSRSdpYMsYJyBdMyZEDwUR',
}) || '';

/** Web has no AdMob. Keep ads off in the browser build. */
const SHOW_ADS = false;

// ─── Rewarded Interstitial Ads ───────────────────────────────────────────────
// Each placement has its own ad unit for independent tracking in AdMob.

const createRewarded = (prodId: string) =>
  RewardedInterstitialAd.createForAdRequest(
    __DEV__ ? TestIds.REWARDED_INTERSTITIAL : prodId,
    { requestNonPersonalizedAdsOnly: false }
  );

// 1. Create Habit  (existing)
const rewardedInterstitial = createRewarded('ca-app-pub-4317911207137947/7710332922');

// 2. App Open
const appOpenAd = createRewarded('ca-app-pub-4317911207137947/6796696106');

// 3. Habit Completion (checkmark)
const habitCompletionAd = createRewarded('ca-app-pub-4317911207137947/6275115649');

// 4. Habit Detail (icon tap / long-press)
const habitDetailAd = createRewarded('ca-app-pub-4317911207137947/2551493051');

// 5. View All Trophies
const viewTrophiesAd = createRewarded('ca-app-pub-4317911207137947/6745888932');

export default function App() {
  const insets = useSafeAreaInsets();
  const { compact, gutter, desktop } = useDeviceLayout();
  const { width: windowWidth } = useWindowDimensions();
  const isDesktop = desktop || windowWidth >= 900;
  const [fontsLoaded] = useFonts({ Fraunces_600SemiBold });
  const { theme, themeId, setThemeId } = useAppTheme();
  const splashComplete = useSplashComplete();
  const finishSplash = useFinishSplash();
  const splashCompleteRef = useRef(false);
  const isProRef = useRef(false);
  const landscapeRoutineRef = useRef(false);
  // True only when the user just finished onboarding for the first time this session.
  // Used to skip the app-open ad on first-ever launch.
  const justFinishedOnboarding = useRef(false);
  const widgetTogglesReady = useRef(false);
  const [library, setLibrary] = useState<HabitLibrary | null>(null);
  const libraryRef = useRef<HabitLibrary | null>(null);
  const applyingRemoteLibrary = useRef(false);
  const pendingCloudSync = useRef(false);
  const cloudSyncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncedItemIds = useRef<string>('');
  const didAccountPull = useRef(false);
  const deletedItemIds = useRef(new Set<string>());
  const knownItemIds = useRef<Set<string> | null>(null);
  const deletedTemplateIds = useRef(new Set<string>());
  const knownTemplateIds = useRef<Set<string> | null>(null);
  const syncInFlight = useRef(false);
  const queuedCloudSync = useRef(false);
  const [syncToast, setSyncToast] = useState<{ message: string; tone: 'ok' | 'offline' } | null>(null);
  libraryRef.current = library;
  const habits = useMemo(() => activeHabits(library), [library]);
  const setHabits = useCallback((update: SetStateAction<Habit[]>) => {
    setLibrary(prev => {
      if (!prev) return prev;
      const current = activeHabits(prev);
      const nextHabits = typeof update === 'function' ? update(current) : update;
      const next = withActiveHabits(prev, nextHabits);
      const nextIds = new Set(nextHabits.map((habit) => habit.id));
      const missing = current.filter((habit) => !nextIds.has(habit.id)).map((habit) => habit.id);
      if (!missing.length) return next;
      missing.forEach((id) => deletedItemIds.current.add(id));
      return { ...next, deletedItems: stampDeletedIds(next.deletedItems, missing) };
    });
  }, []);
  const [selectedHabit, setSelectedHabit] = useState<string | null>(null);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [habitTimePreset, setHabitTimePreset] = useState<{ start: number; end: number; day?: number } | null>(null);
  /** Bottom nav: 0 Flow, 1 List, 2 Routine, 3 Stats */
  const [bottomNavPage, setBottomNavPage] = useState<BottomNavPage>(0);
  const [composeRequest, setComposeRequest] = useState(0);
  const [listRequest, setListRequest] = useState(0);
  const [routineLandscape, setRoutineLandscape] = useState(false);
  const [listSessionKey, setListSessionKey] = useState(0);
  const [flowChartKey, setFlowChartKey] = useState(0);
  const listScrollRef = useRef<ScrollView>(null);
  const nowAnchorRef = useRef<View>(null);
  const [listDragLock, setListDragLock] = useState(false);
  const [listSelectedDate, setListSelectedDate] = useState(() => startOfDay());
  const [habitViewDate, setHabitViewDate] = useState(() => startOfDay());
  const [showAllTrophies, setShowAllTrophies] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showLevelUpCelebration, setShowLevelUpCelebration] = useState(false);
  const [levelUpData, setLevelUpData] = useState<{
    oldLevel: number;
    newLevel: number;
    oldTitle: string;
    newTitle: string;
  } | null>(null);
  // Onboarding state
  const [onboardingComplete, setOnboardingComplete] = useState(false);
  const [, setUserName] = useState('');
  const [isCheckingOnboarding, setIsCheckingOnboarding] = useState(true);
  const [pairGateReady, setPairGateReady] = useState(Platform.OS !== 'web');
  const [showPairLanding, setShowPairLanding] = useState(false);
  const [showPairSettings, setShowPairSettings] = useState(false);
  const [overlapPairs, setOverlapPairs] = useState<HabitOverlap[]>([]);
  const reviewOverlapsAfterSync = useRef(false);
  const [profilePhotoUri, setProfilePhotoUri] = useState<string | null>(null);

  // Subscription state
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  const [isPro, setIsPro] = useState(false);
  const [proProductId, setProProductId] = useState<string | undefined>();
  const [proResolved, setProResolved] = useState(false);
  const [offerings, setOfferings] = useState<PurchasesOffering | null>(null);

  const applyCustomerInfo = useCallback((customerInfo: CustomerInfo) => {
    const pro = customerInfo.entitlements.active.Pro;
    const isProUser = typeof pro !== 'undefined';
    setIsPro(isProUser);
    setProProductId(pro?.productIdentifier);
    setProResolved(true);
    if (isProUser) {
      AsyncStorage.setItem('is-pro-user', 'true').catch(() => {});
    }
  }, []);

  // Ad loaded states — one per rewarded interstitial placement
  const [createHabitAdLoaded, setCreateHabitAdLoaded] = useState(false);
  const [appOpenAdLoaded, setAppOpenAdLoaded] = useState(false);
  const [habitCompletionAdLoaded, setHabitCompletionAdLoaded] = useState(false);
  const [habitDetailAdLoaded, setHabitDetailAdLoaded] = useState(false);
  const [viewTrophiesAdLoaded, setViewTrophiesAdLoaded] = useState(false);
  const [lastAdShownTime, setLastAdShownTime] = useState(0);
  const AD_COOLDOWN = 15 * 1000; // 15 seconds cooldown between ads

  useEffect(() => {
    splashCompleteRef.current = splashComplete;
  }, [splashComplete]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onLanding = showPairLanding || showPairSettings;
    document.body.classList.toggle('habidisc-app', pairGateReady && !onLanding);
    return () => {
      document.body.classList.remove('habidisc-app');
    };
  }, [pairGateReady, showPairLanding, showPairSettings]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const html = document.documentElement;
    const body = document.body;
    const prev = {
      htmlOverflow: html.style.overflow,
      htmlHeight: html.style.height,
      bodyOverflow: body.style.overflow,
      bodyHeight: body.style.height,
    };
    html.style.overflow = 'hidden';
    html.style.height = '100%';
    body.style.overflow = 'hidden';
    body.style.height = '100%';
    return () => {
      html.style.overflow = prev.htmlOverflow;
      html.style.height = prev.htmlHeight;
      body.style.overflow = prev.bodyOverflow;
      body.style.height = prev.bodyHeight;
    };
  }, []);

  useEffect(() => {
    isProRef.current = isPro;
  }, [isPro]);

  const isLandscapeRoutine = routineLandscape && bottomNavPage === 2;
  landscapeRoutineRef.current = isLandscapeRoutine;

  useEffect(() => {
    if (isLandscapeRoutine) {
      setShowSubscriptionModal(false);
    }
  }, [isLandscapeRoutine]);

  /** Automatic premium UI must not appear over the cold-start splash. */
  useEffect(() => {
    if (!splashComplete) {
      setShowSubscriptionModal(false);
    }
  }, [splashComplete]);

  // Initialize RevenueCat
  useEffect(() => {
    if (Platform.OS === 'web') {
      setIsPro(true);
      setProResolved(true);
      return;
    }
    const initializeRevenueCat = async () => {
      try {
        // Enable debug logs (disable in production)
        if (__DEV__) {
          Purchases.setLogLevel(LOG_LEVEL.DEBUG);
        }

        // Configure RevenueCat
        Purchases.configure({ apiKey: REVENUECAT_API_KEY });

        // Check current subscription status
        const customerInfo = await Purchases.getCustomerInfo();
        applyCustomerInfo(customerInfo);
        Purchases.addCustomerInfoUpdateListener(applyCustomerInfo);

        // Get available offerings
        const offerings = await Purchases.getOfferings();
        if (offerings.current !== null) {
          setOfferings(offerings.current);
          console.log('RevenueCat offerings:', offerings.current);
        }
      } catch (error) {
        if (__DEV__) console.warn('RevenueCat init:', error);
      }
    };

    initializeRevenueCat();
  }, [applyCustomerInfo]);

  useEffect(() => {
    if (!proResolved || isPro) return;
    if (themeId === 'ember' || themeId === 'alpha') {
      setThemeId('grove');
    }
  }, [proResolved, isPro, themeId, setThemeId]);

  // Initialize all rewarded interstitial ads
  useEffect(() => {
    if (!SHOW_ADS || isPro) {
      console.log(SHOW_ADS ? '👑 User is Pro - Ads disabled' : '[AdDebug] SHOW_ADS=false — ads off for testing');
      return;
    }

    console.log('[AdDebug] ─── Initialising all rewarded interstitial ads ───');

    // Helper: wire up a rewarded interstitial instance with full debug logging
    const initAd = (
      ad: RewardedInterstitialAd,
      name: string,
      setLoaded: (v: boolean) => void
    ) => {
      console.log(`[AdDebug] [${name}] Registering listeners & calling .load()`);

      const onLoaded = ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
        console.log(`[AdDebug] [${name}] ✅ LOADED — ready to show`);
        setLoaded(true);
      });
      const onOpened = ad.addAdEventListener(AdEventType.OPENED, () => {
        console.log(`[AdDebug] [${name}] 📺 OPENED — user is watching`);
      });
      const onClosed = ad.addAdEventListener(AdEventType.CLOSED, () => {
        console.log(`[AdDebug] [${name}] ❌ CLOSED — reloading ad`);
        setLoaded(false);
        setLastAdShownTime(Date.now());
        ad.load();
        console.log(`[AdDebug] [${name}] 🔄 .load() called after close`);
      });
      const onReward = ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, (reward) => {
        console.log(`[AdDebug] [${name}] 🎉 REWARD EARNED — type=${reward?.type} amount=${reward?.amount}`);
      });
      const onError = ad.addAdEventListener(AdEventType.ERROR, (error) => {
        console.error(`[AdDebug] [${name}] ❌ ERROR — code=${(error as any)?.code} message=${(error as any)?.message}`);
        setLoaded(false);
        console.log(`[AdDebug] [${name}] 🔄 Scheduling .load() retry in 5s`);
        setTimeout(() => {
          console.log(`[AdDebug] [${name}] 🔄 Retrying .load() after error`);
          ad.load();
        }, 5000);
      });

      ad.load();

      return () => { onLoaded(); onOpened(); onClosed(); onReward(); onError(); };
    };

    const cleanups = [
      initAd(rewardedInterstitial, 'CreateHabit',    setCreateHabitAdLoaded),
      initAd(appOpenAd,            'AppOpen',         setAppOpenAdLoaded),
      initAd(habitCompletionAd,    'HabitCompletion', setHabitCompletionAdLoaded),
      initAd(habitDetailAd,        'HabitDetail',     setHabitDetailAdLoaded),
      initAd(viewTrophiesAd,       'ViewTrophies',    setViewTrophiesAdLoaded),
    ];

    return () => cleanups.forEach(c => c());
  }, [isPro]);

  // Calculate user progress (level and trophies)
  const userProgress = useMemo(() => {
    return LevelService.calculateUserProgress(habits);
  }, [habits]);

  // Handle level up celebration
  const handleLevelUp = (oldLevel: number, newLevel: number, oldTitle: string, newTitle: string) => {
    setLevelUpData({ oldLevel, newLevel, oldTitle, newTitle });
    setShowLevelUpCelebration(true);
  };

  const handleCelebrationComplete = () => {
    setShowLevelUpCelebration(false);
    setLevelUpData(null);
  };

  // Check onboarding status on mount
  useEffect(() => {
    console.log('🔵 [App] Checking onboarding status...');
    const checkOnboarding = async () => {
      try {
        console.log('🔵 [App] Reading onboarding data from AsyncStorage...');
        const completed = await AsyncStorage.getItem(ONBOARDING_KEYS.COMPLETED);
        const savedName = await AsyncStorage.getItem(ONBOARDING_KEYS.USER_NAME);
        AsyncStorage.multiRemove(['user-birthday', 'last-birthday-popup-year']).catch(() => {});
        
        console.log('🔵 [App] Onboarding data:', { completed, savedName });
        
        if (completed === 'true') {
          setOnboardingComplete(true);
          const resolvedName = !savedName || savedName.trim() === 'Champion' ? 'Disciple' : savedName;
          setUserName(resolvedName);
          if (resolvedName !== savedName) {
            AsyncStorage.setItem(ONBOARDING_KEYS.USER_NAME, resolvedName).catch(() => {});
          }
          console.log('✅ [App] Onboarding completed, user:', resolvedName);
        } else {
          setOnboardingComplete(false);
          console.log('🔵 [App] Onboarding not completed');
        }
      } catch (error) {
        console.error('❌ [App] Failed to check onboarding:', error);
        setOnboardingComplete(false);
      } finally {
        console.log('✅ [App] Onboarding check complete');
        setIsCheckingOnboarding(false);
      }
    };

    checkOnboarding();
    if (Platform.OS === 'web') {
      Promise.all([
        getPairSkipped(),
        getDeviceToken(),
        supabase ? supabase.auth.getSession() : Promise.resolve({ data: { session: null } }),
      ]).then(([skipped, token, session]) => {
        setShowPairLanding(!skipped && !token && !session.data.session);
      }).catch(() => {
        setShowPairLanding(true);
      }).finally(() => setPairGateReady(true));
    }
  }, []);

  useEffect(() => {
    if (!onboardingComplete) return;
    loadProfilePhotoUri().then(setProfilePhotoUri).catch(() => {});
  }, [onboardingComplete, showSettings, showProfile]);

  useEffect(() => {
    if (isCheckingOnboarding) return;
    finishSplash();
  }, [isCheckingOnboarding, finishSplash]);

  // Show app-open ad when the app is opened by a returning user.
  // Skipped on the very first launch (when the user just completed onboarding).
  useEffect(() => {
    if (onboardingComplete && !isPro) {
      if (justFinishedOnboarding.current) {
        // First-ever launch — user is still in the new-user flow, skip the ad.
        console.log('[AdDebug] [AppOpen] ⏭ Skipped — first-time onboarding just completed');
        justFinishedOnboarding.current = false; // reset so next open works normally
        return;
      }
      const timer = setTimeout(() => {
        showAppOpenAd();
      }, 1500);
      return () => clearTimeout(timer);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onboardingComplete]);

  // Check subscription status and show popup every 10 minutes (never during splash; never if Pro).
  useEffect(() => {
    if (!onboardingComplete || !splashComplete) return;
    if (Platform.OS === 'web') return;

    const timeouts: ReturnType<typeof setTimeout>[] = [];

    const tryShowSubscriptionModal = () => {
      if (!splashCompleteRef.current || isProRef.current || landscapeRoutineRef.current) return;
      setShowSubscriptionModal(true);
    };

    const checkSubscriptionPopup = async () => {
      try {
        const customerInfo = await Purchases.getCustomerInfo();
        const hasPro = typeof customerInfo.entitlements.active['Pro'] !== 'undefined';
        if (hasPro) {
          applyCustomerInfo(customerInfo);
          return;
        }

        const isProUser = await AsyncStorage.getItem('is-pro-user');
        if (isProUser === 'true') {
          setIsPro(true);
          return;
        }

        const lastShown = await AsyncStorage.getItem('last-subscription-popup');
        const now = Date.now();

        if (!lastShown) {
          const id = setTimeout(() => {
            tryShowSubscriptionModal();
            AsyncStorage.setItem('last-subscription-popup', Date.now().toString());
          }, 10 * 60 * 1000);
          timeouts.push(id);
        } else {
          const timeSinceLastShown = now - parseInt(lastShown, 10);
          const tenMinutes = 10 * 60 * 1000;

          if (timeSinceLastShown >= tenMinutes) {
            tryShowSubscriptionModal();
            AsyncStorage.setItem('last-subscription-popup', now.toString());
          } else {
            const remainingTime = tenMinutes - timeSinceLastShown;
            const id = setTimeout(() => {
              tryShowSubscriptionModal();
              AsyncStorage.setItem('last-subscription-popup', Date.now().toString());
            }, remainingTime);
            timeouts.push(id);
          }
        }
      } catch (error) {
        console.error('Failed to check subscription popup:', error);
      }
    };

    checkSubscriptionPopup();

    return () => {
      timeouts.forEach(clearTimeout);
    };
  }, [onboardingComplete, splashComplete, applyCustomerInfo]);

  const handleSelectPlan = async (plan: 'monthly' | 'yearly') => {
    console.log('📱 Selected plan:', plan);
    console.log('📦 Current offerings:', offerings);
    
    try {
      if (!offerings) {
        console.log('⚠️ No offerings available');
        Alert.alert(
          'Setup Required', 
          'Subscriptions are being configured. Please try again in a few moments.',
          [
            { text: 'OK', onPress: () => setShowSubscriptionModal(false) }
          ]
        );
        return;
      }

      // Log all available packages
      console.log('Available packages:', Object.keys(offerings));
      console.log('Monthly package:', offerings.monthly);
      console.log('Annual package:', offerings.annual);

      // Get the package based on the plan
      let packageToPurchase;
      if (plan === 'monthly') {
        packageToPurchase = offerings.monthly || (offerings as any)['$rc_monthly'];
      } else if (plan === 'yearly') {
        packageToPurchase = offerings.annual || (offerings as any)['$rc_annual'];
      }

      if (!packageToPurchase) {
        console.log('⚠️ Package not found for plan:', plan);
        console.log('Available packages:', Object.keys(offerings));
        Alert.alert(
          'Not Available Yet', 
          'This subscription plan is being set up. Please try the other plan or contact support.',
          [
            { text: 'OK' }
          ]
        );
        return;
      }

      console.log('🛒 Purchasing package:', packageToPurchase.identifier);

      // Purchase the package
      const { customerInfo } = await Purchases.purchasePackage(packageToPurchase);
      
      // Check if user is now pro
      if (typeof customerInfo.entitlements.active['Pro'] !== 'undefined') {
        console.log('✅ Purchase successful! User is now Pro');
        applyCustomerInfo(customerInfo);
      }
    } catch (error: any) {
      if (error?.userCancelled) return;
      const detail = String(error?.message ?? '');
      const storeUnavailable = /problem with the store|store|billing|not available|configured/i.test(detail);
      if (__DEV__) console.warn('Purchase skipped:', detail || error);
      Alert.alert(
        storeUnavailable ? 'Store unavailable' : 'Purchase failed',
        storeUnavailable
          ? 'Subscriptions are not available on this build yet. Use a Play Store build when billing is set up.'
          : detail || 'Something went wrong. Please try again.',
      );
    }
  };

  const handleCloseSubscriptionModal = async () => {
    setShowSubscriptionModal(false);
    try {
      await AsyncStorage.setItem('last-subscription-popup', Date.now().toString());
    } catch (error) {
      console.error('Failed to save subscription popup close time:', error);
    }
  };

  // Load habits from AsyncStorage and initialize services
  useEffect(() => {
    console.log('🔵 [App] Starting app initialization...');
    
    const loadHabits = async () => {
      try {
        console.log('🔵 [App] Loading habit templates...');
        const loaded = await loadHabitLibrary();
        const toggles = await consumeHomeWidgetToggles();
        const next = toggles.length
          ? withActiveHabits(loaded, applyHomeWidgetToggles(activeHabits(loaded), toggles))
          : loaded;
        widgetTogglesReady.current = true;
        setLibrary(next);
        const current = activeHabits(next);
        console.log(`✅ [App] Loaded ${current.length} habits in ${loaded.templates.length} templates`);
        return current;
      } catch (e) {
        console.error('❌ [App] Failed to load habits:', e);
        return [];
      }
    };
    
    const initializeApp = async () => {
      try {
        console.log('🔵 [App] Loading habits...');
        const loadedHabits = await loadHabits();

        // Permission dialogs and audio wait until the home screen is up,
        // so they don't hold the splash or the first frame.
        setTimeout(() => {
          void (async () => {
            try {
              const notificationInitialized = await NotificationService.initialize();
              if (notificationInitialized) {
                NotificationService.requestAlarmPermission().catch(() => {});
                if (loadedHabits.length > 0) {
                  await NotificationService.restoreNotificationsFromHabits(loadedHabits);
                }
              }
            } catch (error) {
              console.error('❌ [App] Failed to initialize notification service:', error);
            }
            try {
              await AudioService.initialize();
            } catch (error) {
              console.error('❌ [App] Failed to initialize audio service:', error);
            }
          })();
        }, 700);

        console.log('✅ [App] App initialization complete');
      } catch (error) {
        console.error('❌ [App] Critical error during initialization:', error);
      }
    };
    
    initializeApp();
  }, []);

  useEffect(() => {
    if (!library || library.colorScheme === HABIT_COLOR_SCHEME) return;
    setLibrary({
      ...library,
      colorScheme: HABIT_COLOR_SCHEME,
      todos: (library.todos ?? []).map(habit => (
        habit.color ? { ...habit, color: softenHabitColor(habit.color) } : habit
      )),
      templates: library.templates.map(template => ({
        ...template,
        habits: template.habits.map(habit => (
          habit.color ? { ...habit, color: softenHabitColor(habit.color) } : habit
        )),
      })),
    });
  }, [library]);

  const syncToastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showSyncToast = useCallback((message: string, tone: 'ok' | 'offline') => {
    setSyncToast({ message, tone });
    if (syncToastTimer.current) clearTimeout(syncToastTimer.current);
    syncToastTimer.current = setTimeout(() => setSyncToast(null), 2800);
  }, []);

  const libraryItemIds = (value: HabitLibrary | null) => {
    if (!value) return '';
    const ids = [
      ...value.templates.flatMap(template => template.habits.map(habit => habit.id)),
      ...(value.todos ?? []).map(todo => todo.id),
    ];
    return ids.sort().join('|');
  };

  const librarySyncKey = (value: HabitLibrary | null) => {
    if (!value) return '';
    const templates = value.templates
      .map(template => `${template.id}:${template.name}`)
      .sort()
      .join('|');
    return `${value.activeId}::${templates}::${libraryItemIds(value)}`;
  };

  const libraryIdSet = (value: HabitLibrary | null) => {
    const ids = new Set<string>();
    if (!value) return ids;
    value.templates.forEach(template => template.habits.forEach(habit => ids.add(habit.id)));
    (value.todos ?? []).forEach(todo => ids.add(todo.id));
    return ids;
  };

  const templateIdSet = (value: HabitLibrary | null) => {
    const ids = new Set<string>();
    value?.templates.forEach(template => ids.add(template.id));
    return ids;
  };

  const syncAccountLibrary = useCallback(async (_pullFirst = true) => {
    if (!supabase) return;
    const current = libraryRef.current;
    if (!current) return;
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    const deviceToken = userId ? null : await getDeviceToken();
    if (!userId && !deviceToken) return;
    if (syncInFlight.current) {
      queuedCloudSync.current = true;
      return;
    }
    const firstPull = !didAccountPull.current;
    const startedKey = librarySyncKey(current);
    if (!(await hasInternet())) {
      pendingCloudSync.current = true;
      if (firstPull || startedKey !== syncedItemIds.current) {
        showSyncToast('No internet', 'offline');
      }
      return;
    }
    syncInFlight.current = true;
    try {
      const pullRemote = () => (userId ? pullCloudLibrary(userId) : pullDeviceLibrary(deviceToken!));
      const reconcile = (local: HabitLibrary, remote: HabitLibrary | null) => {
        const stamped = libraryWithTombstones(
          local,
          stampDeletedIds(local.deletedItems, deletedItemIds.current),
          stampDeletedIds(local.deletedTemplates, deletedTemplateIds.current),
        );
        return omitDeletedTemplates(
          omitLibraryIds(reconcileCloudLibrary(stamped, remote), deletedItemIds.current),
          deletedTemplateIds.current,
        );
      };
      const applyNext = (candidate: HabitLibrary, previous: HabitLibrary) => {
        libraryRef.current = candidate;
        if (JSON.stringify(candidate) !== JSON.stringify(previous)) {
          applyingRemoteLibrary.current = true;
          setLibrary(candidate);
        }
      };
      const remote = await pullRemote();
      const latest = libraryRef.current ?? current;
      let next = reconcile(latest, remote);
      applyNext(next, latest);
      const remoteAgain = await pullRemote();
      const beforePush = libraryRef.current ?? next;
      next = reconcile(beforePush, remoteAgain);
      applyNext(next, beforePush);
      if (userId) await pushCloudLibrary(userId, next);
      else await pushDeviceLibrary(deviceToken!, next);
      pendingCloudSync.current = false;
      const idsChanged = librarySyncKey(next) !== syncedItemIds.current;
      didAccountPull.current = true;
      syncedItemIds.current = librarySyncKey(next);
      deletedItemIds.current = new Set(Object.keys(next.deletedItems ?? {}));
      deletedTemplateIds.current = new Set(Object.keys(next.deletedTemplates ?? {}));
      if (firstPull || idsChanged) showSyncToast('Synced', 'ok');
      if (reviewOverlapsAfterSync.current) {
        reviewOverlapsAfterSync.current = false;
        setOverlapPairs(findHabitOverlaps(activeHabits(next)));
      } else {
        const before = new Set(
          findHabitOverlaps(activeHabits(latest)).map((pair) => [pair.first.id, pair.second.id].sort().join(':')),
        );
        const fresh = findHabitOverlaps(activeHabits(next)).filter(
          (pair) => !before.has([pair.first.id, pair.second.id].sort().join(':')),
        );
        if (fresh.length) {
          setOverlapPairs((current) => {
            const seen = new Set(current.map((pair) => [pair.first.id, pair.second.id].sort().join(':')));
            return [...current, ...fresh.filter((pair) => !seen.has([pair.first.id, pair.second.id].sort().join(':')))];
          });
        }
      }
    } catch (error) {
      if (isNetworkError(error) || !(await hasInternet())) {
        pendingCloudSync.current = true;
        if (firstPull || librarySyncKey(libraryRef.current) !== syncedItemIds.current) {
          showSyncToast('No internet', 'offline');
        }
        return;
      }
      const message = error instanceof Error ? error.message : String(error);
      if (/unknown device/i.test(message)) {
        await setDeviceToken(null);
        await setPairSkipped(true);
        showSyncToast('This computer was disconnected', 'offline');
        return;
      }
      console.error('Failed to sync habits to the cloud:', error);
    } finally {
      syncInFlight.current = false;
      if (queuedCloudSync.current) {
        queuedCloudSync.current = false;
        syncAccountLibrary(true).catch(() => {});
      }
    }
  }, []);

  useEffect(() => {
    if (!library) return;
    saveHabitLibrary(library).catch(error => {
      console.error('Failed to save habit templates:', error);
    });
    publishHomeWidgets(activeHabits(library));
    const nextIds = libraryIdSet(library);
    const nextTemplateIds = templateIdSet(library);
    if (knownItemIds.current && didAccountPull.current) {
      const missingItems: string[] = [];
      knownItemIds.current.forEach((id) => {
        if (!nextIds.has(id)) {
          deletedItemIds.current.add(id);
          missingItems.push(id);
        }
      });
      if (missingItems.length) {
        const deletedItems = stampDeletedIds(library.deletedItems, missingItems);
        knownItemIds.current = nextIds;
        knownTemplateIds.current = nextTemplateIds;
        setLibrary({ ...library, deletedItems });
        return;
      }
    }
    if (knownTemplateIds.current && didAccountPull.current) {
      const missingTemplates: string[] = [];
      knownTemplateIds.current.forEach((id) => {
        if (!nextTemplateIds.has(id)) {
          deletedTemplateIds.current.add(id);
          missingTemplates.push(id);
        }
      });
      if (missingTemplates.length) {
        const deletedTemplates = stampDeletedIds(library.deletedTemplates, missingTemplates);
        knownItemIds.current = nextIds;
        knownTemplateIds.current = nextTemplateIds;
        setLibrary({ ...library, deletedTemplates });
        return;
      }
    }
    knownItemIds.current = nextIds;
    knownTemplateIds.current = nextTemplateIds;
    Object.keys(library.deletedItems ?? {}).forEach((id) => deletedItemIds.current.add(id));
    Object.keys(library.deletedTemplates ?? {}).forEach((id) => deletedTemplateIds.current.add(id));
    if (!supabase) return;
    if (applyingRemoteLibrary.current) {
      applyingRemoteLibrary.current = false;
      return;
    }
    if (cloudSyncTimer.current) clearTimeout(cloudSyncTimer.current);
    cloudSyncTimer.current = setTimeout(() => {
      syncAccountLibrary(true).catch(() => {});
    }, 350);
    return () => {
      if (cloudSyncTimer.current) clearTimeout(cloudSyncTimer.current);
    };
  }, [library, syncAccountLibrary]);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session?.user || (event !== 'SIGNED_IN' && event !== 'INITIAL_SESSION')) return;
      syncAccountLibrary(true).catch(() => {});
    });
    return () => data.subscription.unsubscribe();
  }, [syncAccountLibrary]);

  useEffect(() => {
    const retry = () => {
      syncAccountLibrary(true).catch(() => {});
    };
    const stateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') retry();
    });
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('online', retry);
      return () => {
        stateSub.remove();
        window.removeEventListener('online', retry);
      };
    }
    return () => stateSub.remove();
  }, [syncAccountLibrary]);

  useEffect(() => {
    const timer = setInterval(() => {
      syncAccountLibrary(true).catch(() => {});
    }, 8000);
    return () => clearInterval(timer);
  }, [syncAccountLibrary]);

  useEffect(() => {
    let live = true;
    const apply = async () => {
      if (!widgetTogglesReady.current) return;
      const toggles = await consumeHomeWidgetToggles();
      if (!live || toggles.length === 0) return;
      setHabits((current) => applyHomeWidgetToggles(current, toggles));
    };
    const stateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        apply();
        if (library) publishHomeWidgets(activeHabits(library));
      }
    });
    const widgetSub = DeviceEventEmitter.addListener('homeWidgetToggle', () => {
      apply();
    });
    return () => {
      live = false;
      stateSub.remove();
      widgetSub.remove();
    };
  }, [library, setHabits]);

  useEffect(() => {
    const open = (action: WidgetAction) => {
      if (action === 'todo') {
        setBottomNavPage(0);
        setComposeRequest((current) => current + 1);
        return;
      }
      if (action === 'habit') {
        setEditingHabit(null);
        setHabitTimePreset(null);
        setBottomNavPage(1);
        setShowAddDialog(true);
        return;
      }
      if (action === 'list') setBottomNavPage(1);
      if (action === 'flow') {
        setBottomNavPage(0);
        setListRequest((current) => current + 1);
      }
    };
    const queued = consumeWidgetAction();
    if (queued) open(queued);
    return subscribeWidgetAction(open);
  }, []);

  const handleDeleteHabit = async (habitId: string, choice: DeleteHabitChoice) => {
    const habit = habits.find(h => h.id === habitId);
    if (!habit) return;

    const deleteEntirely = async () => {
      try {
        await NotificationService.cancelHabitNotification(habitId);
      } catch (error) {
        console.error('Failed to cancel notification for deleted habit:', error);
      }
      setHabits((prev) => prev.filter((h) => h.id !== habitId));
      setSelectedHabit((sel) => (sel?.id === habitId ? null : sel));
    };

    if (choice.type === 'all') {
      await deleteEntirely();
      return;
    }

    const updated = removeHabitFromScheduleDays(habit, choice.days);
    if (!updated) {
      await deleteEntirely();
      return;
    }

    const normalized = touchHabit(updated);
    setHabits((prev) => prev.map((h) => (h.id === habitId ? normalized : h)));
    setSelectedHabit(null);

    if (normalized.time && normalized.notificationConfig) {
      try {
        await NotificationService.updateHabitNotification(normalized);
      } catch (error) {
        console.error('Failed to update notification after schedule change:', error);
      }
    }
  };

  // Generic helper — shows a rewarded interstitial with full debug visibility
  const showAd = async (
    ad: RewardedInterstitialAd,
    isLoaded: boolean,
    name: string
  ): Promise<boolean> => {
    const now = Date.now();
    const elapsed = now - lastAdShownTime;
    const remaining = AD_COOLDOWN - elapsed;

    console.log(`[AdDebug] [${name}] ── showAd called ──`);
    console.log(`[AdDebug] [${name}]   isPro=${isPro}`);
    console.log(`[AdDebug] [${name}]   isLoaded=${isLoaded}`);
    console.log(`[AdDebug] [${name}]   lastAdShownTime=${lastAdShownTime} (${lastAdShownTime === 0 ? 'never' : `${Math.round(elapsed / 1000)}s ago`})`);
    console.log(`[AdDebug] [${name}]   cooldown=${remaining > 0 ? `${Math.ceil(remaining / 1000)}s remaining` : 'CLEAR'}`);

    if (!SHOW_ADS) {
      console.log(`[AdDebug] [${name}]   ⛔ BLOCKED — SHOW_ADS=false`);
      return false;
    }
    if (isPro) {
      console.log(`[AdDebug] [${name}]   ⛔ BLOCKED — user is Pro`);
      return false;
    }
    if (remaining > 0) {
      console.log(`[AdDebug] [${name}]   ⛔ BLOCKED — cooldown (${Math.ceil(remaining / 1000)}s left)`);
      return false;
    }
    if (!isLoaded) {
      console.log(`[AdDebug] [${name}]   ⛔ BLOCKED — ad not loaded yet`);
      return false;
    }

    try {
      console.log(`[AdDebug] [${name}]   ▶️ Calling ad.show()...`);
      await ad.show();
      console.log(`[AdDebug] [${name}]   ✅ ad.show() resolved`);
      return true;
    } catch (error) {
      console.error(`[AdDebug] [${name}]   ❌ ad.show() threw — ${(error as any)?.message}`);
      return false;
    }
  };

  // Convenience callers per placement
  const showCreateHabitAd     = () => showAd(rewardedInterstitial, createHabitAdLoaded,    'CreateHabit');
  const showAppOpenAd         = () => showAd(appOpenAd,            appOpenAdLoaded,         'AppOpen');
  const showHabitCompletionAd = () => showAd(habitCompletionAd,   habitCompletionAdLoaded, 'HabitCompletion');
  const showHabitDetailAd     = () => showAd(habitDetailAd,        habitDetailAdLoaded,     'HabitDetail');
  const showViewTrophiesAd    = () => showAd(viewTrophiesAd,       viewTrophiesAdLoaded,    'ViewTrophies');

  const handleAddHabit = async (habitData: {
    name: string;
    icon: keyof typeof Ionicons.glyphMap;
    color: string;
    time: string;
    endTime: string;
    location: string;
    frequency: string;
    scheduleDays: number[];
    description?: string;
    hasSubTasks: boolean;
    subTasks?: { id: string; title: string; }[];
    requireAllSubTasks: boolean;
    counterConfig?: { enabled: boolean; target: number; unit: string; };
    timerConfig?: { enabled: boolean; duration: number; soundEnabled: boolean; };
    notificationConfig?: { mode: 'alarm' | 'notification' | 'silent' };
    attachToHabitId?: string;
    dueDate?: string;
    flagged?: boolean;
    soundAlert?: boolean;
    kind?: 'todo';
  }) => {
    if (editingHabit) {
      const sameClock = editingHabit.time === habitData.time && (editingHabit.endTime || '') === habitData.endTime;
      const previousDays = getHabitScheduleDays(editingHabit).slice().sort((a, b) => a - b).join(',');
      const nextDays = [...habitData.scheduleDays].sort((a, b) => a - b).join(',');
      let dayTimes = editingHabit.dayTimes;
      if (!sameClock) {
        dayTimes = undefined;
      } else if (dayTimes && previousDays !== nextDays) {
        const keep = new Set(habitData.scheduleDays);
        dayTimes = Object.fromEntries(
          Object.entries(dayTimes).filter(([day]) => keep.has(Number(day)))
        );
      }
      const updated = normalizeHabit({
        ...editingHabit,
        name: habitData.name,
        icon: habitData.icon,
        color: habitData.color,
        time: habitData.time,
        endTime: habitData.endTime,
        location: habitData.location,
        frequency: habitData.frequency,
        scheduleDays: habitData.scheduleDays,
        description: habitData.description,
        hasSubTasks: habitData.hasSubTasks || (habitData.subTasks?.length ?? 0) > 0,
        subTasks: habitData.subTasks?.length
          ? habitData.subTasks.map(st => ({ id: st.id, title: st.title }))
          : undefined,
        requireAllSubTasks: habitData.requireAllSubTasks ?? true,
        counterConfig: habitData.counterConfig,
        timerConfig: habitData.timerConfig,
        notificationConfig: habitData.notificationConfig || { mode: 'notification' },
        dueDate: habitData.dueDate ?? editingHabit.dueDate,
        flagged: habitData.flagged ?? editingHabit.flagged,
        soundAlert: habitData.soundAlert ?? editingHabit.soundAlert,
        dayTimes,
        id: editingHabit.id,
        createdAt: editingHabit.createdAt,
        completions: editingHabit.completions,
      });
      setEditingHabit(null);
      await persistHabitUpdate(updated);
      return;
    }
    if (habitData.attachToHabitId) {
      const source = habits.find(habit => habit.id === habitData.attachToHabitId);
      if (source) {
        const scheduleDays = [...new Set([...getHabitScheduleDays(source), ...habitData.scheduleDays])].sort((a, b) => a - b);
        const dayTimes = { ...(source.dayTimes ?? {}) };
        for (const day of habitData.scheduleDays) {
          if (habitData.time === source.time && habitData.endTime === (source.endTime || '')) {
            delete dayTimes[day];
          } else {
            dayTimes[day] = { time: habitData.time, endTime: habitData.endTime };
          }
        }
        await persistHabitUpdate(normalizeHabit({
          ...source,
          name: habitData.name,
          icon: habitData.icon,
          color: habitData.color,
          location: habitData.location,
          description: habitData.description,
          scheduleDays,
          frequency: scheduleDays.length === 7 ? 'daily' : scheduleDays.length === 1 ? 'weekly' : 'custom',
          dayTimes: Object.keys(dayTimes).length > 0 ? dayTimes : undefined,
          hasSubTasks: habitData.hasSubTasks || (habitData.subTasks?.length ?? 0) > 0,
          subTasks: habitData.subTasks?.length
            ? habitData.subTasks.map(task => ({ id: task.id, title: task.title }))
            : undefined,
          requireAllSubTasks: habitData.requireAllSubTasks ?? true,
          counterConfig: habitData.counterConfig,
          timerConfig: habitData.timerConfig,
          notificationConfig: habitData.notificationConfig || source.notificationConfig,
        }));
        return;
      }
    }
    const newHabit: Habit = touchHabit({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      name: habitData.name,
      icon: habitData.icon,
      color: habitData.color,
      time: habitData.time,
      endTime: habitData.endTime,
      location: habitData.location,
      frequency: habitData.frequency,
      scheduleDays: habitData.scheduleDays,
      description: habitData.description,
      createdAt: new Date().toISOString(),
      hasSubTasks: habitData.hasSubTasks || (habitData.subTasks?.length ?? 0) > 0,
      subTasks: habitData.subTasks?.length
        ? habitData.subTasks.map(st => ({ id: st.id, title: st.title }))
        : undefined,
      requireAllSubTasks: habitData.requireAllSubTasks ?? true,
      counterConfig: habitData.counterConfig,
      timerConfig: habitData.timerConfig,
      notificationConfig: habitData.notificationConfig || { mode: 'notification' },
      dueDate: habitData.dueDate,
      flagged: habitData.flagged,
      soundAlert: habitData.soundAlert,
      kind: habitData.kind,
      completions: {},
    });
    setHabits((prev) => [...prev, newHabit]);
    
    // Schedule notification for the new habit
    if (newHabit.time && newHabit.notificationConfig) {
      try {
        await NotificationService.scheduleHabitNotification(
          newHabit,
          newHabit.time,
          newHabit.notificationConfig.mode
        );
      } catch (error) {
        console.error('Failed to schedule notification for new habit:', error);
      }
    }
    
    // Show rewarded ad when creating habit
    if (!isPro) {
      showCreateHabitAd().then(adShown => {
        if (!adShown) {
          setTimeout(() => {
            if (!splashCompleteRef.current || isProRef.current || landscapeRoutineRef.current) return;
            setShowSubscriptionModal(true);
          }, 500);
        }
      });
    }
  };

  const habitFromTodoDraft = (draft: TodoDraft, id: string): Habit => touchHabit({
    id,
    name: draft.name,
    icon: 'checkmark-circle-outline',
    color: draft.color,
    time: draft.time || '',
    endTime: '',
    location: '',
    description: draft.description,
    frequency: draft.repeat === 'once' ? 'once' : 'weekly',
    scheduleDays: draft.scheduleDays,
    createdAt: new Date().toISOString(),
    hasSubTasks: false,
    requireAllSubTasks: true,
    dueDate: draft.dueDate,
    flagged: draft.flagged,
    soundAlert: draft.soundAlert,
    kind: 'todo',
    notificationConfig: !draft.reminder
      ? { mode: 'silent' }
      : { mode: draft.soundAlert ? 'alarm' : 'notification' },
    completions: {},
  });

  const assistantCreateTodo = (draft: TodoDraft) => {
    const newHabit = habitFromTodoDraft(draft, `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`);
    setHabits((prev) => [...prev, newHabit]);
    if (newHabit.time && newHabit.notificationConfig) {
      NotificationService.scheduleHabitNotification(
        newHabit,
        newHabit.time,
        newHabit.notificationConfig.mode,
      ).catch((error) => console.error('Failed to schedule notification for new todo:', error));
    }
  };

  const rescheduleTemplate = async (
    nextHabits: Habit[],
    onProgress?: (done: number, total: number, habitName: string) => void
  ) => {
    await NotificationService.cancelAllNotifications();
    const total = nextHabits.length;
    for (let index = 0; index < nextHabits.length; index += 1) {
      const habit = nextHabits[index];
      onProgress?.(index + 1, total, habit.name);
      if (habit.time && habit.notificationConfig) {
        await NotificationService.updateHabitNotification(habit);
      }
    }
  };

  const switchTemplate = async (id: string) => {
    const current = library;
    if (!current || current.activeId === id) return;
    const target = current.templates.find(template => template.id === id);
    if (!target) return;
    setLibrary({ ...current, activeId: id, todos: collectTodos(current) });
    try {
      await rescheduleTemplate([
        ...target.habits.filter(habit => !isTodo(habit)),
        ...collectTodos(current),
      ]);
    } catch (error) {
      console.error('Failed to reschedule template notifications:', error);
    }
  };

  const renameTemplate = (id: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed || !library) return;
    setLibrary({
      ...library,
      templates: library.templates.map(template =>
        template.id === id ? { ...template, name: trimmed } : template
      ),
    });
  };

  const deleteTemplate = async (id: string) => {
    if (!library || library.templates.length <= 1) return;
    const todos = collectTodos(library);
    const remaining = library.templates
      .filter(template => template.id !== id)
      .map(template => ({ ...template, habits: template.habits.filter(habit => !isTodo(habit)) }));
    const activeId = library.activeId === id ? remaining[0].id : library.activeId;
    const active = remaining.find(template => template.id === activeId);
    deletedTemplateIds.current.add(id);
    setLibrary({
      ...library,
      activeId,
      templates: remaining,
      todos,
      deletedTemplates: stampDeletedIds(library.deletedTemplates, [id]),
    });
    if (library.activeId === id && active) {
      try {
        await rescheduleTemplate([...active.habits, ...todos]);
      } catch (error) {
        console.error('Failed to reschedule notifications after deleting a template:', error);
      }
    }
  };

  const createTemplate = async (name: string) => {
    if (!library) return;
    const todos = collectTodos(library);
    const template = {
      id: freshTemplateId(),
      name: name.trim() || `Template ${library.templates.length + 1}`,
      habits: [] as Habit[],
    };
    setLibrary({
      ...library,
      todos,
      activeId: template.id,
      templates: [
        ...library.templates.map(item => ({ ...item, habits: item.habits.filter(habit => !isTodo(habit)) })),
        template,
      ],
    });
    try {
      await rescheduleTemplate(todos);
    } catch (error) {
      console.error('Failed to clear notifications for the new template:', error);
    }
  };

  const mergeHabits = async (
    choices: { habit: Habit; action: 'replace' | 'skip' }[],
    onProgress?: (done: number, total: number, habitName: string) => void
  ) => {
    if (!library) return;
    const current = activeHabits(library);
    const next = [...current];
    choices.forEach(({ habit, action }) => {
      if (action === 'skip') return;
      const matchIndex = next.findIndex(item =>
        item.id === habit.id || item.name.trim().toLowerCase() === habit.name.trim().toLowerCase()
      );
      if (matchIndex >= 0) {
        next[matchIndex] = normalizeHabit({ ...habit, id: next[matchIndex].id });
        return;
      }
      next.push(copyHabitsForTemplate([habit])[0]);
    });
    const merged = withActiveHabits(library, next);
    setLibrary(merged);
    await rescheduleTemplate(activeHabits(merged), onProgress);
  };

  const importHabits = async (
    imported: Habit[],
    name: string,
    onProgress?: (done: number, total: number, habitName: string) => void
  ) => {
    if (!library) return;
    const habitsForTemplate = copyHabitsForTemplate(imported);
    const importedHabits = habitsForTemplate.filter(habit => !isTodo(habit));
    const importedTodos = habitsForTemplate.filter(isTodo);
    const currentHabits = (library.templates.find(template => template.id === library.activeId)?.habits ?? []).filter(habit => !isTodo(habit));
    const todos = [...collectTodos(library), ...importedTodos];
    if (currentHabits.length === 0) {
      const next = withActiveHabits({ ...library, todos }, [...importedHabits, ...todos]);
      setLibrary(next);
      await rescheduleTemplate(activeHabits(next), onProgress);
      return;
    }
    const template = {
      id: freshTemplateId(),
      name: name.trim() || 'Imported',
      habits: importedHabits,
    };
    const next = {
      ...library,
      activeId: template.id,
      todos,
      templates: [...library.templates, template],
    };
    setLibrary(next);
    await rescheduleTemplate(activeHabits(next), onProgress);
  };

  const persistHabitUpdate = async (updatedHabit: Habit) => {
    const normalized = touchHabit(updatedHabit);
    setHabits(prev => prev.map(h => (h.id === normalized.id ? normalized : h)));
    if (normalized.time && normalized.notificationConfig) {
      try {
        await NotificationService.updateHabitNotification(normalized);
      } catch (error) {
        console.error('Failed to update notification for habit:', error);
      }
    } else {
      try {
        await NotificationService.cancelHabitNotification(normalized.id);
      } catch (error) {
        console.error('Failed to cancel notification:', error);
      }
    }
  };

  const sortHabitsByTime = (items: Habit[]) =>
    [...items].sort((a, b) => (a.time || '12:00').localeCompare(b.time || '12:00'));

  const listSelectedDay = getDayOfWeek(listSelectedDate);

  const listHabits = useMemo(
    () => sortHabitsByTime(filterHabitsForDay(habits, listSelectedDay)),
    [habits, listSelectedDay]
  );

  const listDayLabel = formatListDayLabel(listSelectedDate);
  const listActiveDate = getDateString(listSelectedDate);
  const bottomNavInset = useBottomNavInset();
  const navBaseHeight = useBottomNavBaseHeight();
  const bottomNavTotalHeight = isDesktop ? 16 : navBaseHeight + bottomNavInset;

  // Toggle habit completion
  const toggleHabitCompletion = async (habitId: string, dateStr: string = getTodayString()) => {
    const existing = habits.find((habit) => habit.id === habitId);
    if (!existing) return;

    const willBeCompleted = !isHabitCompleted(existing, dateStr);
    const updatedHabit = withHabitCompletion(existing, dateStr, willBeCompleted);
    setHabits((current) => current.map((habit) => (habit.id === habitId ? updatedHabit : habit)));

    if (willBeCompleted) {
      AudioService.playHabitCompletion();
      if (!isPro) {
        setTimeout(() => showHabitCompletionAd(), 800);
      }
    }

    if (updatedHabit.time && updatedHabit.notificationConfig) {
      try {
        await NotificationService.refreshHabitNotificationContent(updatedHabit);
      } catch (error) {
        console.error('Failed to refresh notification after completion change:', error);
      }
    }
  };

  const setHabitCompletion = async (habitId: string, dateStr: string, completed: boolean) => {
    const existing = habits.find((habit) => habit.id === habitId);
    if (!existing || isHabitCompleted(existing, dateStr) === completed) return;

    const updatedHabit = withHabitCompletion(existing, dateStr, completed);
    setHabits((current) => current.map((habit) => (habit.id === habitId ? updatedHabit : habit)));

    if (completed) {
      AudioService.playHabitCompletion();
      if (!isPro) {
        setTimeout(() => showHabitCompletionAd(), 800);
      }
    }

    if (updatedHabit.time && updatedHabit.notificationConfig) {
      try {
        await NotificationService.refreshHabitNotificationContent(updatedHabit);
      } catch (error) {
        console.error('Failed to refresh notification after completion change:', error);
      }
    }
  };

  const selectedHabitData = habits.find(h => h.id === selectedHabit);

  // Handle onboarding completion (first-time only — flag so app-open ad is skipped)
  const handleOnboardingComplete = (data: { name: string; photo?: string | null }) => {
    justFinishedOnboarding.current = true;
    setUserName(data.name);
    if (data.photo) setProfilePhotoUri(data.photo);
    setOnboardingComplete(true);
  };

  const enterAppWithoutOnboarding = async () => {
    if (onboardingComplete) return;
    await AsyncStorage.multiSet([
      [ONBOARDING_KEYS.COMPLETED, 'true'],
      [ONBOARDING_KEYS.USER_NAME, 'Disciple'],
    ]);
    handleOnboardingComplete({ name: 'Disciple' });
  };

  const handlePairSkip = async () => {
    await setPairSkipped(true);
    setShowPairLanding(false);
    setShowPairSettings(false);
    await enterAppWithoutOnboarding();
  };

  const waitForCloudSync = async () => {
    const started = Date.now();
    while (syncInFlight.current && Date.now() - started < 20000) {
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
  };

  const handlePairLinked = async () => {
    setShowPairLanding(false);
    setShowPairSettings(false);
    setShowSettings(false);
    await enterAppWithoutOnboarding();
    reviewOverlapsAfterSync.current = true;
    didAccountPull.current = false;
    const started = Date.now();
    while (!libraryRef.current && Date.now() - started < 8000) {
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    const token = await getDeviceToken();
    const remote = token ? await pullDeviceLibrary(token) : null;
    let current = libraryRef.current;
    if (remote?.activeId && current?.templates.some((template) => template.id === remote.activeId) && current.activeId !== remote.activeId) {
      const withPhoneActive = { ...current, activeId: remote.activeId };
      libraryRef.current = withPhoneActive;
      applyingRemoteLibrary.current = true;
      setLibrary(withPhoneActive);
      current = withPhoneActive;
    }
    await waitForCloudSync();
    await syncAccountLibrary(true);
    await waitForCloudSync();
    if (!didAccountPull.current) {
      await syncAccountLibrary(true);
    }
  };

  const handleBottomNavChange = (page: BottomNavPage) => {
    if (page === 0) {
      setFlowChartKey((key) => key + 1);
    }
    if (page === 1) {
      setListSelectedDate(startOfDay());
      setListSessionKey(k => k + 1);
    }
    if (page !== 2) {
      setRoutineLandscape(false);
    }
    setBottomNavPage(page);
  };

  useEffect(() => {
    if (bottomNavPage !== 1) return;
    let cancelled = false;
    let wait = 0;
    let measureTries = 0;

    const scrollToNow = () => {
      if (cancelled) return;
      const scroll = listScrollRef.current;
      const marker = nowAnchorRef.current;
      if (!scroll || !marker) {
        if (wait < 12) {
          wait += 1;
          requestAnimationFrame(scrollToNow);
        }
        return;
      }
      scroll.scrollTo({ y: 0, animated: false });
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (cancelled) return;
          marker.measureInWindow((_x, y, _w, h) => {
            if (cancelled) return;
            if (h <= 0) {
              if (measureTries < 8) {
                measureTries += 1;
                requestAnimationFrame(scrollToNow);
              }
              return;
            }
            (scroll as unknown as View).measureInWindow((_sx: number, sy: number, _sw: number, sh: number) => {
              if (cancelled || sh <= 0) return;
              const visible = Math.max(1, sh - bottomNavTotalHeight);
              const line = y + h / 2;
              const desired = sy + visible * 0.42;
              scroll.scrollTo({ y: Math.max(0, line - desired), animated: true });
            });
          });
        });
      });
    };

    const frame = requestAnimationFrame(scrollToNow);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [bottomNavPage, listSessionKey, bottomNavTotalHeight]);

  useEffect(() => {
    if (Platform.OS === 'web' || !ScreenOrientation) return;
    const apply = () => {
      const { width, height } = Dimensions.get('window');
      if (Math.min(width, height) >= 600) {
        ScreenOrientation.unlockAsync().catch(() => {});
        return;
      }
      const lock =
        routineLandscape && bottomNavPage === 2
          ? ScreenOrientation.OrientationLock.LANDSCAPE
          : ScreenOrientation.OrientationLock.PORTRAIT_UP;
      ScreenOrientation.lockAsync(lock).catch(() => {});
    };
    apply();
    const subscription = Dimensions.addEventListener('change', apply);
    return () => subscription.remove();
  }, [routineLandscape, bottomNavPage]);

  // Show loading or onboarding
  if (isCheckingOnboarding || !pairGateReady) {
    return (
      <View style={[styles.safeArea, { backgroundColor: theme.colors.bg, paddingTop: insets.top }]}>
        <StatusBar barStyle="dark-content" backgroundColor={theme.colors.bg} />
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.colors.bg }} />
      </View>
    );
  }

  if (showPairLanding) {
    return <QrLinkScreen onSkip={() => { handlePairSkip().catch(() => {}); }} onLinked={() => { handlePairLinked().catch(() => {}); }} />;
  }

  if (!onboardingComplete) {
    return <OnboardingFlow onComplete={handleOnboardingComplete} />;
  }

  return (
    <View style={[styles.safeArea, { backgroundColor: theme.colors.bg, paddingTop: insets.top }]}>
      <ThemeBackdrop />
      <StatusBar barStyle="dark-content" backgroundColor={theme.colors.headerBg} />
      <View style={[styles.appContainer, { backgroundColor: 'transparent', zIndex: 1, elevation: 1, flexDirection: isDesktop ? 'row' : 'column' }]}>
      {isDesktop && !(routineLandscape && bottomNavPage === 2) && !showSettings && !showProfile && (
        <BottomNavBar
          activePage={bottomNavPage}
          onPageChange={handleBottomNavChange}
          showCreate
          collapsed
          dock="left"
          photoUri={profilePhotoUri}
          onSettings={() => setShowSettings(true)}
          onProfile={() => setShowProfile(true)}
          onCreateHabit={() => {
            setEditingHabit(null);
            setHabitTimePreset(findFreeHour(habits, 60, getDayOfWeek(listSelectedDate)));
            setShowAddDialog(true);
          }}
        />
      )}
      <View style={{ flex: 1, minWidth: 0, minHeight: 0 }}>
      
      {!(routineLandscape && bottomNavPage === 2) && (
      <View style={[styles.appHeader, { paddingRight: gutter }, Platform.OS === 'web' && bottomNavPage === 0 ? styles.flowNoSelect : null]}>
        <View style={styles.appHeaderLeft}>
          <Text
            style={[
              styles.appHeaderTitle,
              { color: theme.colors.text, fontSize: compact ? 28 : 32 },
              fontsLoaded ? styles.appHeaderTitleFont : null,
            ]}
          >
            Habidisc
          </Text>
        </View>
        <TouchableOpacity
          style={styles.proPill}
          onPress={() => setShowSubscriptionModal(true)}
          activeOpacity={0.7}
          accessibilityLabel={isPro ? 'Your Pro membership' : 'Upgrade to Pro'}
        >
          <MaterialCommunityIcons name="crown" size={14} color="#6B4E16" />
          <Text style={styles.proPillText}>PRO</Text>
        </TouchableOpacity>
      </View>
      )}

      {bottomNavPage === 0 ? (
      Platform.OS === 'web' ? (
      <View
        style={[
          styles.flowPage,
          isDesktop ? styles.flowPageWebDesktop : styles.flowPageWebFit,
          styles.flowNoSelect,
          {
            paddingBottom: isDesktop ? 20 : bottomNavTotalHeight + 8,
            paddingTop: isDesktop ? 8 : 2,
            paddingHorizontal: gutter,
          },
        ]}
      >
        {isDesktop ? (
        <>
        <View style={styles.flowWebLeft}>
          <LevelProgress
            userLevel={userProgress.level}
            trophies={userProgress.trophies}
            onLevelUp={handleLevelUp}
          />
          <TodayHabits
            habits={habits}
            fill
            composeRequest={composeRequest}
            listRequest={listRequest}
            onToggle={(habitId, date) => { toggleHabitCompletion(habitId, date); }}
            onUpdateHabit={persistHabitUpdate}
            onCreateTodo={assistantCreateTodo}
            onOpenList={() => handleBottomNavChange(1)}
            onDelete={(habitId) => { handleDeleteHabit(habitId, { type: 'all' }); }}
          />
        </View>
        <View style={styles.flowWebChart}>
          <View style={styles.flowHabitPane}>
            <CurrentHabitCard habits={habits} onUpdateHabit={persistHabitUpdate} />
          </View>
          <View style={styles.flowChartFill}>
          <StatsRadialChart
            key={flowChartKey}
            habits={habits}
            onToggle={(habitId, date) => { toggleHabitCompletion(habitId, date); }}
          />
          </View>
        </View>
        </>
        ) : (
        <>
        <View style={styles.flowFront}>
        <LevelProgress
          userLevel={userProgress.level}
          trophies={userProgress.trophies}
          onLevelUp={handleLevelUp}
        />
        <TodayHabits
          habits={habits}
          fill
          composeRequest={composeRequest}
          listRequest={listRequest}
          onToggle={(habitId, date) => { toggleHabitCompletion(habitId, date); }}
          onUpdateHabit={persistHabitUpdate}
          onCreateTodo={assistantCreateTodo}
          onOpenList={() => handleBottomNavChange(1)}
          onDelete={(habitId) => { handleDeleteHabit(habitId, { type: 'all' }); }}
        />
        </View>
        <View style={[styles.flowChart, styles.flowChartWebFit]}>
          <StatsRadialChart
            key={flowChartKey}
            habits={habits}
            onToggle={(habitId, date) => { toggleHabitCompletion(habitId, date); }}
          />
        </View>
        </>
        )}
      </View>
      ) : (
      <View
        style={[
          styles.flowPage,
          {
            paddingBottom: bottomNavTotalHeight + 6,
            paddingTop: 2,
            paddingHorizontal: gutter,
          },
        ]}
      >
        <FlowMountains bleed={gutter} />
        <View style={styles.flowFront}>
        <LevelProgress
          userLevel={userProgress.level}
          trophies={userProgress.trophies}
          onLevelUp={handleLevelUp}
        />
        <TodayHabits
          habits={habits}
          composeRequest={composeRequest}
          listRequest={listRequest}
          onToggle={(habitId, date) => { toggleHabitCompletion(habitId, date); }}
          onUpdateHabit={persistHabitUpdate}
          onCreateTodo={assistantCreateTodo}
          onOpenList={() => handleBottomNavChange(1)}
          onDelete={(habitId) => { handleDeleteHabit(habitId, { type: 'all' }); }}
        />
        </View>
        <View style={styles.flowChart}>
          <StatsRadialChart
            key={flowChartKey}
            habits={habits}
            onToggle={(habitId, date) => { toggleHabitCompletion(habitId, date); }}
          />
        </View>
      </View>
      )
      ) : bottomNavPage === 2 ? (
        <RoutineView
          bottomInset={bottomNavTotalHeight}
          habits={habits}
          landscape={routineLandscape}
          onToggleLandscape={() => setRoutineLandscape(value => !value)}
          onUpdateHabit={persistHabitUpdate}
          onEditHabit={(habitId) => {
            const habit = habits.find(item => item.id === habitId);
            if (!habit) return;
            setHabitTimePreset(null);
            setEditingHabit(habit);
            setShowAddDialog(true);
          }}
          onCreateInGap={(start, end, day) => {
            setEditingHabit(null);
            setHabitTimePreset({ start, end, day });
            setShowAddDialog(true);
          }}
          onToggleComplete={toggleHabitCompletion}
          onViewDetails={(habitId, dateStr) => {
            if (!isPro) showHabitDetailAd();
            setHabitViewDate(parseLocalDateString(dateStr));
            setSelectedHabit(habitId);
          }}
        />
      ) : bottomNavPage === 3 && Platform.OS === 'web' ? (
      <View
        style={[
          styles.statsPageWeb,
          {
            paddingHorizontal: gutter,
            paddingTop: 8,
            paddingBottom: isDesktop ? 16 : bottomNavTotalHeight + 8,
          },
        ]}
      >
        <StatsView
          habits={habits}
          userProgress={userProgress}
          onViewAllTrophies={() => {
            if (!isPro) showViewTrophiesAd();
            setShowAllTrophies(true);
          }}
        />
      </View>
      ) : (
      <ScrollView
        ref={listScrollRef}
        style={styles.scrollContainer} 
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: bottomNavPage === 1 ? bottomNavTotalHeight + 12 : bottomNavTotalHeight + 100,
            paddingTop: bottomNavPage === 1 ? 4 : 16,
            paddingHorizontal: gutter,
          },
        ]}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!listDragLock}
      >

        {bottomNavPage === 1 && (
        <View style={[styles.homeContent, styles.listPage]}>
                  <View style={styles.listViewContainer}>
                    <View style={styles.daySwitcher}>
                      <ListDayNavigator
                        date={listSelectedDate}
                        onSelect={setListSelectedDate}
                      />
                    </View>
                    
                    <View style={styles.habitsListContent}>
                      {habits.length === 0 ? (
                        <View style={styles.emptyList}>
                          <Ionicons name="list-outline" size={48} color={theme.colors.border} />
                          <Text style={[styles.emptyListText, { color: theme.colors.textMuted }]}>No habits yet</Text>
                          <Text style={[styles.emptyListSubtext, { color: theme.colors.border }]}>Tap + to add your first habit</Text>
                        </View>
                      ) : listHabits.length === 0 ? (
                        <View style={styles.emptyList}>
                          <Ionicons name="calendar-outline" size={48} color={theme.colors.border} />
                          <Text style={[styles.emptyListText, { color: theme.colors.textMuted }]}>No habits for {listDayLabel}</Text>
                          <Text style={[styles.emptyListSubtext, { color: theme.colors.border }]}>Try another day or add a new habit</Text>
                        </View>
                      ) : (
                        <ListTimeline
                          key={listSessionKey}
                          nowAnchorRef={nowAnchorRef}
                          habits={listHabits}
                          activeDate={listActiveDate}
                          onSetCompleted={setHabitCompletion}
                          onViewDetails={(habit) => {
                            if (!isPro) showHabitDetailAd();
                            setHabitViewDate(new Date(listSelectedDate));
                            setSelectedHabit(habit.id);
                          }}
                          onUpdateHabit={persistHabitUpdate}
                          onEditHabit={(habitId) => {
                            const habit = habits.find(item => item.id === habitId);
                            if (!habit) return;
                            setHabitTimePreset(null);
                            setEditingHabit(habit);
                            setShowAddDialog(true);
                          }}
                          onDeleteHabit={(habitId) => { handleDeleteHabit(habitId, { type: 'all' }); }}
                          onDragActive={setListDragLock}
                          onCreateInGap={(start, end) => {
                            setEditingHabit(null);
                            setHabitTimePreset({ start, end });
                            setShowAddDialog(true);
                          }}
                        />
                      )}
                    </View>
                  </View>
        </View>
        )}

        {bottomNavPage === 3 && (
        <View style={styles.homeContent}>
            <StatsView 
              habits={habits} 
              userProgress={userProgress} 
              scrollEmbedded
              onViewAllTrophies={() => {
                if (!isPro) showViewTrophiesAd();
                setShowAllTrophies(true);
              }}
            />
        </View>
        )}
      </ScrollView>
      )}
      {/* Bottom Navigation — Flow / List / Routine / Stats */}
      {!isDesktop && (
      <BottomNavBar
        activePage={bottomNavPage}
        onPageChange={handleBottomNavChange}
        showCreate={bottomNavPage !== 0}
        onCreateHabit={() => {
          setEditingHabit(null);
          setHabitTimePreset(findFreeHour(habits, 60, getDayOfWeek(listSelectedDate)));
          setShowAddDialog(true);
        }}
        collapsed={routineLandscape && bottomNavPage === 2}
        onSwitchToPortrait={() => setRoutineLandscape(false)}
      />
      )}
      {/* Add Habit Dialog */}
      <AddHabitDialogRN
        visible={showAddDialog}
        initialStartMinutes={habitTimePreset?.start}
        initialEndMinutes={habitTimePreset?.end}
        initialScheduleDays={habitTimePreset?.day != null ? [habitTimePreset.day] : undefined}
        existingHabits={habits}
        editingHabit={editingHabit}
        onClose={() => {
          setShowAddDialog(false);
          setHabitTimePreset(null);
          setEditingHabit(null);
        }}
        onAddHabit={handleAddHabit}
      />

      {/* Level Up Celebration */}
      {levelUpData && (
        <LevelUpCelebration
          visible={showLevelUpCelebration}
          oldTitle={levelUpData.oldTitle}
          newTitle={levelUpData.newTitle}
          newLevel={levelUpData.newLevel}
          onComplete={handleCelebrationComplete}
        />
      )}

      {/* Subscription Modal */}
      <SubscriptionModal
        visible={splashComplete && showSubscriptionModal && !isLandscapeRoutine}
        onClose={handleCloseSubscriptionModal}
        onSelectPlan={handleSelectPlan}
        isPro={isPro}
      />

      {showAllTrophies && (
        <View style={[styles.pageOverlay, { backgroundColor: theme.colors.bg }]}>
          <AllTrophiesView
            trophies={userProgress.trophies}
            onBack={() => setShowAllTrophies(false)}
          />
        </View>
      )}

      {showProfile && (
        <View style={[styles.pageOverlay, { backgroundColor: theme.colors.bg }]}>
          <ProfileView
            photoUri={profilePhotoUri}
            onBack={() => setShowProfile(false)}
            onPhotoChange={setProfilePhotoUri}
          />
        </View>
      )}

      {showSettings && (
        <View style={[styles.pageOverlay, { backgroundColor: theme.colors.bg }]}>
          <SettingsView
            habits={habits}
            templates={library?.templates.map(template => ({ id: template.id, name: template.name })) ?? []}
            activeTemplateId={library?.activeId ?? ''}
            onBack={() => setShowSettings(false)}
            onSwitchTemplate={switchTemplate}
            onRenameTemplate={renameTemplate}
            onDeleteTemplate={deleteTemplate}
            onCreateTemplate={createTemplate}
            onImportHabits={importHabits}
            onMergeHabits={mergeHabits}
            isPro={isPro}
            onRequirePro={() => setShowSubscriptionModal(true)}
            onLinkDevice={() => setShowPairSettings(true)}
            onDeviceLogout={() => {
              setShowSettings(false);
            }}
          />
        </View>
      )}

      <OverlapReview
        overlaps={overlapPairs}
        onKeep={(pair) => setOverlapPairs((current) => current.filter((item) => item.first.id !== pair.first.id || item.second.id !== pair.second.id))}
        onMove={(habit) => {
          setHabits((current) => current.map((item) => item.id === habit.id ? touchHabit(moveHabitToFreeTime(habit, current)) : item));
          setOverlapPairs(findHabitOverlaps(activeHabits(libraryRef.current).map((item) => item.id === habit.id ? moveHabitToFreeTime(habit, activeHabits(libraryRef.current)) : item)));
        }}
        onDone={() => setOverlapPairs([])}
      />

      {selectedHabitData && (
        <View style={[styles.pageOverlay, { backgroundColor: theme.colors.bg }]}>
          <View style={styles.detailContainer}>
            <HabitDetailView
              habit={selectedHabitData}
              viewDate={habitViewDate}
              onBack={() => {
                setSelectedHabit(null);
                setListSelectedDate(startOfDay());
                setListSessionKey(k => k + 1);
              }}
              onDelete={handleDeleteHabit}
              onUpdateHabit={persistHabitUpdate}
            />
          </View>
        </View>
      )}
      </View>
      {!isDesktop && !(showSettings || showProfile || showAllTrophies || selectedHabitData) && (
        <CornerDock
          photoUri={profilePhotoUri}
          onSettings={() => setShowSettings(true)}
          onProfile={() => setShowProfile(true)}
          bottom={bottomNavTotalHeight + 12}
          left={12}
        />
      )}
    </View>
    {showPairSettings && (
      <View style={[styles.pageOverlay, { backgroundColor: theme.colors.bg, zIndex: 500 }]}>
        <QrLinkScreen
          skipLabel="Close"
          onSkip={() => setShowPairSettings(false)}
          onLinked={() => { handlePairLinked().catch(() => {}); }}
        />
      </View>
    )}
    <SyncToast
      message={syncToast?.message ?? null}
      tone={syncToast?.tone ?? 'ok'}
      bottom={isDesktop ? 24 : bottomNavTotalHeight + 12}
      left={isDesktop ? DESKTOP_NAV_WIDTH + 20 : 16}
      align={isDesktop ? 'start' : 'center'}
    />
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#faf5ff',
  },
  appContainer: {
    flex: 1,
    minHeight: 0,
    backgroundColor: '#faf5ff',
  },
  pageOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 300,
    elevation: 300,
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 100,
    width: '100%',
  },
  appHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingLeft: 16,
    backgroundColor: 'transparent',
  },
  menuButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexShrink: 1,
    minWidth: 0,
  },
  appHeaderTitle: {
    fontSize: 32,
    fontWeight: '600',
    color: '#1B3A2F',
    letterSpacing: -0.6,
  },
  appHeaderTitleFont: {
    fontFamily: 'Fraunces_600SemiBold',
    fontWeight: 'normal',
  },
  proPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E6C36A',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  proPillText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: '#6B4E16',
  },
  detailContainer: {
    flex: 1,
    paddingHorizontal: 0,
    maxWidth: 860,
    alignSelf: 'center',
    width: '100%',
  },

  homeContent: {
    width: '100%',
    maxWidth: 860,
    gap: 16,
    position: 'relative',
  },
  flowPage: {
    flex: 1,
    width: '100%',
    maxWidth: 920,
    alignSelf: 'center',
    gap: 8,
    position: 'relative',
    overflow: 'visible',
  },
  flowFront: {
    zIndex: 1,
    gap: 8,
  },
  flowChart: {
    flex: 1,
    minHeight: 0,
    width: '100%',
    zIndex: 1,
  },
  flowPageWeb: {
    flexGrow: 1,
  },
  flowPageWebFit: {
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
  },
  statsPageWeb: {
    flex: 1,
    minHeight: 0,
    width: '100%',
    maxWidth: 1280,
    alignSelf: 'center',
    overflow: 'hidden',
  },
  flowNoSelect: {
    userSelect: 'none',
  },
  flowPageWebDesktop: {
    flex: 1,
    minHeight: 0,
    maxWidth: 1280,
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 22,
    overflow: 'hidden',
  },
  flowWebLeft: {
    width: 400,
    maxWidth: '42%',
    minWidth: 320,
    gap: 14,
    minHeight: 0,
  },
  flowWebChart: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    gap: 14,
  },
  flowHabitPane: {
    flex: 1,
    minHeight: 0,
    width: '100%',
  },
  flowChartFill: {
    flex: 1,
    minHeight: 0,
    width: '100%',
  },
  flowChartWeb: {
    flexGrow: 0,
    flexShrink: 0,
  },
  flowChartWebFit: {
    flex: 1,
    minHeight: 0,
  },
  // List View Styles
  listPage: {
    flexGrow: 1,
  },
  listViewContainer: {
    flexGrow: 1,
  },
  daySwitcher: {
    marginBottom: 8,
  },
  habitsListContent: {
    flexGrow: 1,
  },
  emptyList: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
  },
  emptyListText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#9ca3af',
    marginTop: 16,
  },
  emptyListSubtext: {
    fontSize: 14,
    color: '#d1d5db',
    marginTop: 4,
  },
});
