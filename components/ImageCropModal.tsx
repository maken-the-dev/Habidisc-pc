import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cropImageToSquare, prepareImageForCrop } from '../utils/profilePhoto';

function clamp(value: number, min: number, max: number) {
  'worklet';
  return Math.min(Math.max(value, min), max);
}

type PreparedImage = {
  uri: string;
  width: number;
  height: number;
};

type ImageCropModalProps = {
  visible: boolean;
  imageUri: string | null;
  accentColor?: string;
  onCancel: () => void;
  onConfirm: (croppedUri: string) => void;
};

export function ImageCropModal({
  visible,
  imageUri,
  accentColor = '#2D6A4F',
  onCancel,
  onConfirm,
}: ImageCropModalProps) {
  const insets = useSafeAreaInsets();
  const { width: SCREEN_WIDTH } = useWindowDimensions();
  const CROP_SIZE = Math.min(SCREEN_WIDTH - 48, 320);
  const styles = useMemo(() => createCropStyles(CROP_SIZE), [CROP_SIZE]);
  const [prepared, setPrepared] = useState<PreparedImage | null>(null);
  const [saving, setSaving] = useState(false);

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);
  const displayWidth = useSharedValue(CROP_SIZE);
  const displayHeight = useSharedValue(CROP_SIZE);

  useEffect(() => {
    let cancelled = false;
    if (!visible || !imageUri) {
      setPrepared(null);
      return;
    }

    prepareImageForCrop(imageUri)
      .then(result => {
        if (!cancelled) setPrepared(result);
      })
      .catch(() => {
        if (!cancelled) setPrepared(null);
      });

    return () => {
      cancelled = true;
    };
  }, [visible, imageUri]);

  const display = prepared
    ? (() => {
        const baseScale = Math.max(CROP_SIZE / prepared.width, CROP_SIZE / prepared.height);
        return {
          width: prepared.width * baseScale,
          height: prepared.height * baseScale,
          baseScale,
        };
      })()
    : null;

  useEffect(() => {
    scale.value = 1;
    savedScale.value = 1;
    translateX.value = 0;
    translateY.value = 0;
    savedX.value = 0;
    savedY.value = 0;
    if (display) {
      displayWidth.value = display.width;
      displayHeight.value = display.height;
    }
  }, [prepared, display, scale, savedScale, translateX, translateY, savedX, savedY, displayWidth, displayHeight]);

  const pinch = Gesture.Pinch()
    .onUpdate(event => {
      scale.value = clamp(savedScale.value * event.scale, 1, 4);
    })
    .onEnd(() => {
      savedScale.value = scale.value;
      const limitX = Math.max(0, (displayWidth.value * scale.value - CROP_SIZE) / 2);
      const limitY = Math.max(0, (displayHeight.value * scale.value - CROP_SIZE) / 2);
      translateX.value = clamp(translateX.value, -limitX, limitX);
      translateY.value = clamp(translateY.value, -limitY, limitY);
      savedX.value = translateX.value;
      savedY.value = translateY.value;
    });

  const pan = Gesture.Pan()
    .onUpdate(event => {
      const limitX = Math.max(0, (displayWidth.value * scale.value - CROP_SIZE) / 2);
      const limitY = Math.max(0, (displayHeight.value * scale.value - CROP_SIZE) / 2);
      translateX.value = clamp(savedX.value + event.translationX, -limitX, limitX);
      translateY.value = clamp(savedY.value + event.translationY, -limitY, limitY);
    })
    .onEnd(() => {
      savedX.value = translateX.value;
      savedY.value = translateY.value;
    });

  const composed = Gesture.Simultaneous(pinch, pan);

  const imageStyle = useAnimatedStyle(() => {
    const scaledW = displayWidth.value * scale.value;
    const scaledH = displayHeight.value * scale.value;
    return {
      position: 'absolute' as const,
      width: scaledW,
      height: scaledH,
      left: (CROP_SIZE - scaledW) / 2 + translateX.value,
      top: (CROP_SIZE - scaledH) / 2 + translateY.value,
    };
  });

  const handleConfirm = async () => {
    if (!prepared || !display || saving) return;
    setSaving(true);
    try {
      const userScale = scale.value;
      const tx = translateX.value;
      const ty = translateY.value;
      const imageLeft = (CROP_SIZE - display.width * userScale) / 2 + tx;
      const imageTop = (CROP_SIZE - display.height * userScale) / 2 + ty;
      const croppedUri = await cropImageToSquare(
        prepared.uri,
        {
          originX: (0 - imageLeft) / (userScale * display.baseScale),
          originY: (0 - imageTop) / (userScale * display.baseScale),
          width: CROP_SIZE / (userScale * display.baseScale),
          height: CROP_SIZE / (userScale * display.baseScale),
        },
        prepared
      );
      onConfirm(croppedUri);
    } catch (error) {
      console.error('Failed to crop photo:', error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onCancel}>
      <GestureHandlerRootView style={styles.root}>
        <View style={[styles.container, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.header}>
            <Text style={styles.title}>Adjust your photo</Text>
            <Text style={styles.subtitle}>Pinch and drag to fit the circle</Text>
          </View>

          <View style={styles.stage}>
            {prepared && display ? (
              <View collapsable={false} style={styles.cropWindow}>
                <GestureDetector gesture={composed}>
                  <Animated.Image
                    source={{ uri: prepared.uri }}
                    style={imageStyle}
                  />
                </GestureDetector>
              </View>
            ) : (
              <View style={styles.loadingBox}>
                <ActivityIndicator color="#FFFFFF" />
              </View>
            )}
            <View pointerEvents="none" style={[styles.circleRing, { borderColor: accentColor }]} />
          </View>

          <View style={styles.actions}>
            <TouchableOpacity style={styles.secondaryButton} onPress={onCancel} activeOpacity={0.8} disabled={saving}>
              <Text style={styles.secondaryText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.primaryButton, { backgroundColor: accentColor }]}
              onPress={handleConfirm}
              activeOpacity={0.8}
              disabled={saving || !prepared}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="checkmark" size={20} color="#FFFFFF" />
                  <Text style={styles.primaryText}>Use photo</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

function createCropStyles(CROP_SIZE: number) {
  return StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#111827',
  },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
  },
  header: {
    alignItems: 'center',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 15,
    marginTop: 6,
    textAlign: 'center',
  },
  stage: {
    width: CROP_SIZE,
    height: CROP_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cropWindow: {
    width: CROP_SIZE,
    height: CROP_SIZE,
    borderRadius: CROP_SIZE / 2,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  loadingBox: {
    width: CROP_SIZE,
    height: CROP_SIZE,
    borderRadius: CROP_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1F2937',
  },
  circleRing: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: CROP_SIZE / 2,
    borderWidth: 3,
  },
  actions: {
    flexDirection: 'row',
    width: '100%',
    gap: 12,
    marginTop: 24,
  },
  secondaryButton: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  secondaryText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  primaryButton: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  primaryText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
}
