import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, G, Image as SvgImage, Mask, Rect, Stop, LinearGradient as SvgLinearGradient } from 'react-native-svg';
import { FLOW_MOUNTAINS } from '../constants/brand';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import { assetUri } from '../utils/assetUri';

const ART = { uri: assetUri(FLOW_MOUNTAINS) };

export function FlowMountains({ bleed = 0 }: { bleed?: number }) {
  const { height } = useDeviceLayout();
  const [width, setWidth] = useState(0);
  const artHeight = Math.round(Math.min(320, Math.max(200, height * 0.36)));

  return (
    <View
      pointerEvents="none"
      onLayout={(event) => {
        const next = event.nativeEvent.layout.width;
        if (next > 0 && next !== width) setWidth(next);
      }}
      style={[styles.wrap, { height: artHeight, left: -bleed, right: -bleed }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {width > 0 && ART?.uri ? (
        <Svg width={width} height={artHeight}>
          <Defs>
            <SvgLinearGradient id="flowMountainFade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#ffffff" stopOpacity="0" />
              <Stop offset="0.34" stopColor="#ffffff" stopOpacity="0" />
              <Stop offset="0.48" stopColor="#ffffff" stopOpacity="0.35" />
              <Stop offset="0.62" stopColor="#ffffff" stopOpacity="1" />
              <Stop offset="1" stopColor="#ffffff" stopOpacity="1" />
            </SvgLinearGradient>
            <Mask
              id="flowMountainMask"
              x="0"
              y="0"
              width={width}
              height={artHeight}
              maskUnits="userSpaceOnUse"
              maskContentUnits="userSpaceOnUse"
            >
              <Rect x="0" y="0" width={width} height={artHeight} fill="url(#flowMountainFade)" />
            </Mask>
          </Defs>
          <G mask="url(#flowMountainMask)">
            <SvgImage
              x="0"
              y="0"
              width={width}
              height={artHeight}
              href={ART.uri}
              preserveAspectRatio="xMidYMax slice"
            />
          </G>
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    bottom: 0,
    zIndex: 0,
  },
});
