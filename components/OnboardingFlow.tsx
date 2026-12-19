import {
    Texturina_400Regular_Italic,
    Texturina_700Bold,
    useFonts,
} from '@expo-google-fonts/texturina';
import { Ionicons } from '@expo/vector-icons';
import { APP_ICON } from '../constants/brand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
    Animated,
    Dimensions,
    Easing,
    Image,
    Keyboard,
    KeyboardAvoidingView,
    Platform,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { ImageCropModal } from './ImageCropModal';
import { ProfilePhotoDialog } from './ProfilePhotoDialog';
import { ProfileAvatar } from './ProfileAvatar';
import { THEMES } from '../constants/themes';
import { POWER_QUOTES } from '../data/powerQuotes';
import { useProfilePhoto } from '../hooks/useProfilePhoto';
import { persistProfilePhoto, USER_PHOTO_KEY } from '../utils/profilePhoto';
import { AccountLoginForm } from './AccountLoginForm';

/** Onboarding is always Grove — independent of the in-app Ember/Grove toggle. */
const ONBOARDING_THEME = THEMES.grove;

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);
const LAST_STEP = 3;

// Storage keys
export const ONBOARDING_KEYS = {
  COMPLETED: 'onboarding-completed',
  USER_NAME: 'user-name',
  USER_PHOTO: USER_PHOTO_KEY,
  VERSION: 'onboarding-version-1',
};

interface OnboardingFlowProps {
  onComplete: (data: { name: string; photo?: string | null }) => void;
}

export function OnboardingFlow({ onComplete }: OnboardingFlowProps) {
  const theme = ONBOARDING_THEME;
  const insets = useSafeAreaInsets();
  const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = useWindowDimensions();
  const isSmallDevice = SCREEN_WIDTH < 375;
  const styles = useMemo(
    () => createOnboardingStyles(SCREEN_WIDTH, SCREEN_HEIGHT, isSmallDevice),
    [SCREEN_WIDTH, SCREEN_HEIGHT, isSmallDevice]
  );
  // Load fonts
  const [fontsLoaded] = useFonts({
    Texturina_400Regular_Italic,
    Texturina_700Bold,
  });

  const [currentStep, setCurrentStep] = useState(0);
  const [name, setName] = useState('');
  const {
    photoUri,
    photoVersion,
    cropUri,
    pickerOpen,
    openPicker,
    closePicker,
    chooseFromLibrary,
    onCropConfirm,
    onCropCancel,
  } = useProfilePhoto(null, { persist: false });

  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const scaleAnim = useRef(new Animated.Value(0.9)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;
  const keyboardAnim = useRef(new Animated.Value(0)).current;
  const restPad = isSmallDevice ? 88 : 100;
  const keyboardInset = useRef(new Animated.Value(restPad)).current;
  const fullWindowHeight = useRef(Dimensions.get('window').height);

  // Get a random quote for each step
  const [welcomeQuote] = useState(
    POWER_QUOTES[Math.floor(Math.random() * POWER_QUOTES.length)]
  );
  const [finalQuote] = useState(
    POWER_QUOTES[Math.floor(Math.random() * POWER_QUOTES.length)]
  );

  // Animate step transitions
  const animateStepTransition = useCallback(() => {
    // Reset animations
    fadeAnim.setValue(0);
    slideAnim.setValue(50);
    scaleAnim.setValue(0.9);

    // Animate in
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 600,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        friction: 8,
        tension: 40,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 7,
        tension: 40,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim, scaleAnim]);

  // Start continuous pulse animation for welcome screen
  useEffect(() => {
    if (currentStep === 0) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.05,
            duration: 2000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 2000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      ).start();
    }
  }, [currentStep, pulseAnim]);

  // Start continuous glow animation for quotes
  useEffect(() => {
    if (currentStep === 0 || currentStep === LAST_STEP) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(glowAnim, {
            toValue: 1,
            duration: 3000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: false,
          }),
          Animated.timing(glowAnim, {
            toValue: 0,
            duration: 3000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: false,
          }),
        ])
      ).start();
    }
  }, [currentStep, glowAnim]);

  // Update progress bar
  useEffect(() => {
    const progress = currentStep / LAST_STEP;
    Animated.timing(progressAnim, {
      toValue: progress,
      duration: 400,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [currentStep, progressAnim]);

  // Animate on mount and step change
  useEffect(() => {
    animateStepTransition();
  }, [currentStep, animateStepTransition]);

  const animateKeyboardForm = useCallback((open: boolean, duration?: number, inset?: number) => {
    const ms = duration && duration > 0 ? Math.min(Math.max(duration, 220), 420) : 360;
    const animations = [
      Animated.timing(keyboardAnim, {
        toValue: open ? 1 : 0,
        duration: ms,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }),
    ];
    if (!open || inset != null) {
      animations.push(
        Animated.timing(keyboardInset, {
          toValue: open ? Math.max(restPad, inset ?? restPad) : restPad,
          duration: ms,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: false,
        })
      );
    }
    Animated.parallel(animations).start();
  }, [keyboardAnim, keyboardInset, restPad]);

  useEffect(() => {
    let keyboardVisible = false;
    const dimSub = Dimensions.addEventListener('change', ({ window }) => {
      if (!keyboardVisible) {
        fullWindowHeight.current = window.height;
      }
    });
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const toolbar = Platform.OS === 'android' ? 64 : 16;
    const show = Keyboard.addListener(showEvent, event => {
      keyboardVisible = true;
      const keyboardHeight = event.endCoordinates.height;
      const visibleHeight = Dimensions.get('window').height;
      const alreadyResized = Math.max(0, fullWindowHeight.current - visibleHeight);
      const inset = Math.max(0, keyboardHeight - alreadyResized) + toolbar;
      animateKeyboardForm(true, event.duration, inset);
    });
    const hide = Keyboard.addListener(hideEvent, event => {
      keyboardVisible = false;
      animateKeyboardForm(false, event.duration, restPad);
    });
    return () => {
      dimSub.remove();
      show.remove();
      hide.remove();
    };
  }, [animateKeyboardForm, restPad]);

  const isNameStep = currentStep === 1;
  const isLoginStep = currentStep === 2;
  const isInputStep = isNameStep || isLoginStep;
  const avatarSize = isSmallDevice ? 148 : 176;
  const avatarScaleTo = (isSmallDevice ? 112 : 128) / avatarSize;
  const titleSize = isSmallDevice ? 26 : Math.min(36, SCREEN_WIDTH * 0.09);
  const avatarScale = keyboardAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, avatarScaleTo],
  });
  const avatarMargin = keyboardAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [isSmallDevice ? 20 : 28, 10],
  });
  const titleFontSize = keyboardAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [titleSize, 22],
  });
  const titleMargin = keyboardAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [12, 8],
  });
  const subtitleMargin = keyboardAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [isSmallDevice ? 24 : 32, 12],
  });
  const inputMargin = keyboardAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [isSmallDevice ? 24 : 32, 12],
  });
  const buttonPadding = keyboardAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [isSmallDevice ? 14 : 18, 12],
  });
  const dotsOpacity = keyboardAnim.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [1, 0.2, 0],
  });
  const dotsShift = keyboardAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 18],
  });
  const hintOpacity = keyboardAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.75],
  });

  const formKeyboardStyle = {
    width: '100%' as const,
    alignItems: 'center' as const,
  };

  const handleNext = () => {
    if (currentStep < LAST_STEP) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handleComplete = async () => {
    try {
      // Save onboarding data
      await AsyncStorage.setItem(ONBOARDING_KEYS.COMPLETED, 'true');
      await AsyncStorage.setItem(ONBOARDING_KEYS.VERSION, '1');
      await AsyncStorage.setItem(ONBOARDING_KEYS.USER_NAME, name || 'Disciple');
      let savedPhoto: string | null = null;
      if (photoUri) {
        savedPhoto = await persistProfilePhoto(photoUri);
      }

      // Call completion callback
      onComplete({ name: name || 'Disciple', photo: savedPhoto });
    } catch (error) {
      console.error('Failed to save onboarding data:', error);
      // Still complete onboarding even if save fails
      onComplete({ name: name || 'Disciple', photo: photoUri });
    }
  };

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  if (!fontsLoaded) {
    return null; // Or a loading screen
  }

  const renderStep = () => {
    const animatedStyle = {
      opacity: fadeAnim,
      transform: [
        { translateY: slideAnim },
        { scale: scaleAnim },
      ],
    };

    const glowBorderColor = glowAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ['rgba(45, 106, 79, 0.28)', 'rgba(45, 106, 79, 0.8)'],
    });

    switch (currentStep) {
      case 0: // Welcome Screen
        return (
          <Animated.View style={[styles.stepContainer, animatedStyle]}>
            <View style={styles.logoContainer}>
              <Image source={APP_ICON} style={styles.logo} resizeMode="contain" />
            </View>
            <Text style={[styles.title, { color: theme.colors.dialogInk }]}>Welcome to Habidisc</Text>
            <Text style={[styles.subtitle, { color: theme.colors.dialogMuted }]}>Where Habits Shape Your Future</Text>
            
            <Animated.View style={[styles.quoteBox, { borderColor: glowBorderColor, backgroundColor: theme.colors.dialogFill, shadowColor: theme.colors.primary }]}>
              {/* eslint-disable-next-line react/no-unescaped-entities */}
              <Text style={[styles.quoteText, { color: theme.colors.dialogInk }]}>"{welcomeQuote.quote}"</Text>
              <Text style={[styles.quoteAuthor, { color: theme.colors.dialogMuted }]}>— {welcomeQuote.author}</Text>
            </Animated.View>

            <TouchableOpacity
              style={[styles.singleButton, { backgroundColor: theme.colors.primary, shadowColor: theme.colors.primary }]}
              onPress={handleNext}
              activeOpacity={0.8}
            >
              <Text style={styles.primaryButtonText}>Begin Your Journey</Text>
              <Ionicons name="arrow-forward" size={20} color="#FFF" />
            </TouchableOpacity>
          </Animated.View>
        );

      case 1: // Name Input
        return (
          <Animated.View style={[styles.stepContainer, styles.inputStep, animatedStyle]}>
            <Animated.View style={formKeyboardStyle}>
            <Animated.View style={[styles.avatarWrap, { marginBottom: avatarMargin, transform: [{ scale: avatarScale }] }]}>
              <ProfileAvatar
                key={photoVersion}
                uri={photoUri}
                size={avatarSize}
                borderColor={theme.colors.primary}
                backgroundColor={theme.colors.surface}
                badgeColor={theme.colors.primary}
                onPress={openPicker}
              />
              <Animated.Text style={[styles.avatarHint, { color: theme.colors.dialogMuted, opacity: hintOpacity }]}>
                {photoUri ? 'Tap to change your photo' : 'Tap to add your photo'}
              </Animated.Text>
            </Animated.View>
            <Animated.Text style={[styles.title, { color: theme.colors.dialogInk, fontSize: titleFontSize, marginBottom: titleMargin }]}>
              What should we call you?
            </Animated.Text>
            <Animated.Text
              style={[
                styles.subtitle,
                { color: theme.colors.dialogMuted, marginBottom: subtitleMargin },
              ]}
            >
              Your name will appear in your personal dashboard
            </Animated.Text>
            
            <Animated.View style={{ width: '100%', alignItems: 'center', marginBottom: inputMargin }}>
            <TextInput
              style={[styles.input, { backgroundColor: theme.colors.surface, borderColor: theme.colors.primary, color: theme.colors.dialogInk, shadowColor: theme.colors.primary }]}
              placeholder="Enter your name"
              placeholderTextColor={theme.colors.dialogMuted}
              value={name}
              onChangeText={setName}
              maxLength={30}
              returnKeyType="next"
              blurOnSubmit={false}
              onFocus={() => animateKeyboardForm(true)}
              onBlur={() => animateKeyboardForm(false)}
              onSubmitEditing={() => {
                if (name.trim()) {
                  Keyboard.dismiss();
                  handleNext();
                }
              }}
            />
            </Animated.View>

            <View style={styles.buttonRow}>
              <AnimatedTouchable
                style={[styles.secondaryButton, { paddingVertical: buttonPadding, backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.border }]}
                onPress={() => {
                  Keyboard.dismiss();
                  setName('Disciple');
                  handleNext();
                }}
                activeOpacity={0.8}
              >
                <Text style={[styles.secondaryButtonText, { color: theme.colors.dialogInk }]}>Skip</Text>
              </AnimatedTouchable>
              
              <AnimatedTouchable
                style={[styles.primaryButton, { paddingVertical: buttonPadding, backgroundColor: theme.colors.primary, shadowColor: theme.colors.primary }]}
                onPress={() => {
                  Keyboard.dismiss();
                  handleNext();
                }}
                activeOpacity={0.8}
                disabled={!name.trim()}
              >
                <Text style={styles.primaryButtonText}>Next</Text>
                <Ionicons name="arrow-forward" size={20} color="#FFF" />
              </AnimatedTouchable>
            </View>
            </Animated.View>
          </Animated.View>
        );

      case 2: // Account login
        return (
          <Animated.View style={[styles.stepContainer, styles.loginStep, animatedStyle]}>
            <View style={[styles.iconCircle, styles.loginIcon, { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.primary, shadowColor: theme.colors.primary }]}>
              <Ionicons name="cloud-outline" size={36} color={theme.colors.primary} />
            </View>
            <Text style={[styles.title, { color: theme.colors.dialogInk }]}>
              Sign in to sync
            </Text>
            <Text style={[styles.subtitle, styles.loginSubtitle, { color: theme.colors.dialogMuted }]}>
              Keep habits on this device and the web. You can skip and sign in later from Settings.
            </Text>
            <View style={styles.loginForm}>
              <AccountLoginForm compact />
            </View>
            <View style={[styles.buttonRow, { marginTop: 16 }]}>
              <AnimatedTouchable
                style={[styles.secondaryButton, { paddingVertical: buttonPadding, backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.border }]}
                onPress={() => {
                  Keyboard.dismiss();
                  handleNext();
                }}
                activeOpacity={0.8}
              >
                <Text style={[styles.secondaryButtonText, { color: theme.colors.dialogInk }]}>Skip</Text>
              </AnimatedTouchable>
              <AnimatedTouchable
                style={[styles.primaryButton, { paddingVertical: buttonPadding, backgroundColor: theme.colors.primary, shadowColor: theme.colors.primary }]}
                onPress={() => {
                  Keyboard.dismiss();
                  handleNext();
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.primaryButtonText}>Next</Text>
                <Ionicons name="arrow-forward" size={20} color="#FFF" />
              </AnimatedTouchable>
            </View>
          </Animated.View>
        );

      case 3: // Final Screen
        return (
          <Animated.View style={[styles.stepContainer, animatedStyle]}>
            <View style={[styles.iconCircle, { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.primary, shadowColor: theme.colors.primary }]}>
              <Ionicons name="sparkles" size={48} color={theme.colors.primary} />
            </View>
            <Text style={[styles.title, { color: theme.colors.dialogInk }]}>
              You&apos;re All Set, {name || 'Disciple'}!
            </Text>
            <Text style={[styles.subtitle, { color: theme.colors.dialogMuted }]}>Here&apos;s your first dose of inspiration</Text>
            
            <Animated.View style={[styles.quoteBox, { borderColor: glowBorderColor, backgroundColor: theme.colors.dialogFill, shadowColor: theme.colors.primary }]}>
              {/* eslint-disable-next-line react/no-unescaped-entities */}
              <Text style={[styles.quoteText, { color: theme.colors.dialogInk }]}>"{finalQuote.quote}"</Text>
              <Text style={[styles.quoteAuthor, { color: theme.colors.dialogMuted }]}>— {finalQuote.author}</Text>
            </Animated.View>

            <TouchableOpacity
              style={[styles.singleButton, { backgroundColor: theme.colors.primary, shadowColor: theme.colors.primary }]}
              onPress={handleComplete}
              activeOpacity={0.8}
            >
              <Text style={styles.primaryButtonText}>Start Building</Text>
              <Ionicons name="rocket" size={20} color="#FFF" />
            </TouchableOpacity>
          </Animated.View>
        );

      default:
        return null;
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.dialogBg }]}>
      <StatusBar barStyle="dark-content" backgroundColor={theme.colors.dialogBg} />
      
      {/* Progress Bar */}
      <View style={[styles.progressBarContainer, { backgroundColor: theme.colors.primarySoft }]}>
        <Animated.View
          style={[
            styles.progressBar,
            { width: progressWidth, backgroundColor: theme.colors.primary, shadowColor: theme.colors.primary },
          ]}
        />
      </View>

      {/* Content */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.content}
        keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
      >
        <Animated.ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            !isInputStep && styles.scrollContentTall,
            isNameStep && {
              justifyContent: 'flex-end',
              paddingBottom: keyboardInset,
            },
            isLoginStep && {
              justifyContent: 'center',
              paddingBottom: 120,
            },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="on-drag"
          bounces={false}
        >
          {renderStep()}
        </Animated.ScrollView>
      </KeyboardAvoidingView>

      <ProfilePhotoDialog
        visible={pickerOpen}
        photoUri={photoUri}
        name={name}
        onClose={closePicker}
        onChoosePhoto={chooseFromLibrary}
      />

      <ImageCropModal
        visible={!!cropUri}
        imageUri={cropUri}
        accentColor={theme.colors.primary}
        onCancel={onCropCancel}
        onConfirm={onCropConfirm}
      />

      <Animated.View
        pointerEvents="none"
        style={[
          styles.stepIndicators,
          {
            backgroundColor: theme.colors.dialogBg,
            paddingBottom: Math.max(insets.bottom, isSmallDevice ? 24 : 32),
            opacity: dotsOpacity,
            transform: [{ translateY: dotsShift }],
          },
        ]}
      >
        {[0, 1, 2, LAST_STEP].map((step) => (
          <View
            key={step}
            style={[
              styles.stepDot,
              { backgroundColor: theme.colors.border },
              currentStep >= step && [styles.stepDotActive, { backgroundColor: theme.colors.primary, shadowColor: theme.colors.primary }],
            ]}
          />
        ))}
      </Animated.View>
    </View>
  );
}

function createOnboardingStyles(SCREEN_WIDTH: number, SCREEN_HEIGHT: number, isSmallDevice: boolean) {
  return StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9F8F0',
  },
  progressBarContainer: {
    height: 4,
    backgroundColor: '#E8F2E9',
    width: '100%',
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
  },
  progressBar: {
    height: '100%',
    backgroundColor: '#2D6A4F',
    shadowColor: '#2D6A4F',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
  },
  content: {
    flex: 1,
    paddingTop: 4,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: isSmallDevice ? 20 : 32,
    paddingTop: isSmallDevice ? 20 : 40,
    paddingBottom: isSmallDevice ? 88 : 100,
  },
  scrollContentTall: {
    minHeight: SCREEN_HEIGHT,
  },
  stepContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: SCREEN_HEIGHT * 0.75,
    paddingBottom: 60,
  },
  inputStep: {
    minHeight: 0,
    paddingBottom: 16,
    width: '100%',
  },
  loginStep: {
    minHeight: 0,
    paddingBottom: 8,
    width: '100%',
  },
  loginIcon: {
    width: isSmallDevice ? 72 : 84,
    height: isSmallDevice ? 72 : 84,
    borderRadius: isSmallDevice ? 36 : 42,
    marginBottom: isSmallDevice ? 16 : 20,
  },
  loginSubtitle: {
    marginBottom: isSmallDevice ? 16 : 20,
  },
  avatarWrap: {
    alignItems: 'center',
    marginBottom: isSmallDevice ? 20 : 28,
  },
  avatarHint: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: '600',
  },
  logoContainer: {
    marginBottom: isSmallDevice ? 24 : 40,
  },
  logo: {
    width: isSmallDevice ? 100 : 140,
    height: isSmallDevice ? 100 : 140,
  },
  iconCircle: {
    width: isSmallDevice ? 90 : 110,
    height: isSmallDevice ? 90 : 110,
    borderRadius: isSmallDevice ? 45 : 55,
    backgroundColor: '#E8F2E9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: isSmallDevice ? 24 : 32,
    borderWidth: 3,
    borderColor: '#2D6A4F',
    shadowColor: '#2D6A4F',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 10,
  },
  title: {
    fontSize: isSmallDevice ? 26 : Math.min(36, SCREEN_WIDTH * 0.09),
    fontWeight: 'bold',
    color: '#1B4332',
    textAlign: 'center',
    marginBottom: 12,
    paddingHorizontal: 20,
  },
  subtitle: {
    fontSize: isSmallDevice ? 14 : Math.min(17, SCREEN_WIDTH * 0.042),
    color: '#52796F',
    textAlign: 'center',
    marginBottom: isSmallDevice ? 24 : 32,
    paddingHorizontal: 24,
    lineHeight: isSmallDevice ? 20 : 24,
  },
  quoteBox: {
    backgroundColor: '#E8F2E9',
    borderRadius: 20,
    padding: isSmallDevice ? 20 : 28,
    marginBottom: isSmallDevice ? 32 : 48,
    borderWidth: 2,
    borderColor: '#2D6A4F',
    maxWidth: SCREEN_WIDTH * 0.9,
    width: '100%',
    shadowColor: '#2D6A4F',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  quoteText: {
    fontFamily: 'Texturina_400Regular_Italic',
    fontSize: isSmallDevice ? 15 : Math.min(18, SCREEN_WIDTH * 0.044),
    color: '#1B4332',
    textAlign: 'center',
    lineHeight: isSmallDevice ? 22 : 26,
    marginBottom: 16,
  },
  quoteAuthor: {
    fontFamily: 'Texturina_700Bold',
    fontSize: isSmallDevice ? 13 : Math.min(16, SCREEN_WIDTH * 0.038),
    color: '#52796F',
    textAlign: 'center',
    textDecorationLine: 'underline',
  },
  input: {
    width: '100%',
    maxWidth: isSmallDevice ? 300 : 360,
    height: isSmallDevice ? 52 : 60,
    backgroundColor: '#FFFEF8',
    borderRadius: 14,
    paddingHorizontal: 20,
    paddingRight: 56,
    fontSize: isSmallDevice ? 15 : 17,
    color: '#1B4332',
    borderWidth: 2,
    borderColor: '#2D6A4F',
    shadowColor: '#2D6A4F',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 5,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2D6A4F',
    paddingHorizontal: isSmallDevice ? 24 : 32,
    paddingVertical: isSmallDevice ? 14 : 18,
    borderRadius: 14,
    flex: 1,
    gap: 8,
    shadowColor: '#2D6A4F',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  singleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2D6A4F',
    paddingHorizontal: isSmallDevice ? 32 : 40,
    paddingVertical: isSmallDevice ? 14 : 18,
    borderRadius: 14,
    minWidth: isSmallDevice ? 200 : 240,
    gap: 10,
    shadowColor: '#2D6A4F',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  primaryButtonText: {
    color: '#FFF',
    fontSize: isSmallDevice ? 15 : 17,
    fontWeight: 'bold',
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E8F2E9',
    paddingHorizontal: isSmallDevice ? 24 : 32,
    paddingVertical: isSmallDevice ? 14 : 18,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#D7E3D6',
    flex: 1,
  },
  secondaryButtonText: {
    color: '#52796F',
    fontSize: isSmallDevice ? 15 : 17,
    fontWeight: '600',
  },
  buttonRow: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: isSmallDevice ? 300 : 360,
    gap: 12,
    justifyContent: 'space-between',
  },
  loginForm: {
    width: '100%',
    maxWidth: isSmallDevice ? 300 : 360,
  },
  stepIndicators: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: isSmallDevice ? 16 : 24,
    paddingBottom: isSmallDevice ? 24 : 32,
    gap: 10,
    backgroundColor: '#F9F8F0',
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  stepDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#D7E3D6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
  stepDotActive: {
    backgroundColor: '#2D6A4F',
    width: 28,
    shadowColor: '#2D6A4F',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 6,
    elevation: 4,
  },
});
}

