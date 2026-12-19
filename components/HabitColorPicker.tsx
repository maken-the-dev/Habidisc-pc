import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  PanResponder,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Defs, Rect, Stop, LinearGradient as SvgLinearGradient } from 'react-native-svg';
import { useAppTheme } from '../contexts/ThemeContext';
import { softenHabitColor } from '../utils/habitColor';

interface Hsv {
  h: number;
  s: number;
  v: number;
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

export function parseHexColor(input: string): string | null {
  const raw = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    return `#${raw.split('').map(char => char + char).join('').toLowerCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(raw)) return `#${raw.toLowerCase()}`;
  return null;
}

export function hexToHsv(hex: string): Hsv {
  const parsed = parseHexColor(hex) ?? '#2d6a4f';
  const value = parseInt(parsed.slice(1), 16);
  const r = ((value >> 16) & 255) / 255;
  const g = ((value >> 8) & 255) / 255;
  const b = (value & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let h = 0;
  if (delta !== 0) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : delta / max, v: max };
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const channel = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

export function HabitColorPicker({
  visible,
  color,
  onClose,
  onSelect,
}: {
  visible: boolean;
  color: string;
  onClose: () => void;
  onSelect: (hex: string) => void;
}) {
  const { theme } = useAppTheme();
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(color));
  const [hexDraft, setHexDraft] = useState(color);
  const hsvRef = useRef(hsv);
  const pad = useRef({ w: 1, h: 1 });
  const hueW = useRef(1);
  hsvRef.current = hsv;

  useEffect(() => {
    if (!visible) return;
    const next = hexToHsv(color);
    hsvRef.current = next;
    setHsv(next);
    setHexDraft(hsvToHex(next));
  }, [visible, color]);

  const apply = (next: Hsv) => {
    hsvRef.current = next;
    setHsv(next);
    setHexDraft(hsvToHex(next));
  };

  const svPan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: event => {
      const s = clamp01(event.nativeEvent.locationX / pad.current.w);
      const v = clamp01(1 - event.nativeEvent.locationY / pad.current.h);
      apply({ ...hsvRef.current, s, v });
    },
    onPanResponderMove: event => {
      const s = clamp01(event.nativeEvent.locationX / pad.current.w);
      const v = clamp01(1 - event.nativeEvent.locationY / pad.current.h);
      apply({ ...hsvRef.current, s, v });
    },
  }), []);

  const huePan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: event => {
      const h = clamp01(event.nativeEvent.locationX / hueW.current) * 360;
      apply({ ...hsvRef.current, h: h === 360 ? 0 : h });
    },
    onPanResponderMove: event => {
      const h = clamp01(event.nativeEvent.locationX / hueW.current) * 360;
      apply({ ...hsvRef.current, h: h === 360 ? 0 : h });
    },
  }), []);

  const current = hsvToHex(hsv);
  const hueColor = hsvToHex({ h: hsv.h, s: 1, v: 1 });
  const softCurrent = softenHabitColor(current);
  const softHue = softenHabitColor(hueColor);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: theme.colors.dialogBg }]}>
          <Text style={[styles.title, { color: theme.colors.dialogInk }]}>Custom color</Text>
          <View
            style={styles.pad}
            onLayout={event => {
              pad.current = { w: event.nativeEvent.layout.width, h: event.nativeEvent.layout.height };
            }}
            {...svPan.panHandlers}
          >
            <Svg width="100%" height="100%">
              <Defs>
                <SvgLinearGradient id="habitSat" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor={softenHabitColor('#ffffff')} />
                  <Stop offset="1" stopColor={softHue} />
                </SvgLinearGradient>
                <SvgLinearGradient id="habitVal" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor="#3a3228" stopOpacity="0" />
                  <Stop offset="1" stopColor="#3a3228" />
                </SvgLinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill="url(#habitSat)" />
              <Rect width="100%" height="100%" fill="url(#habitVal)" />
            </Svg>
            <View
              pointerEvents="none"
              style={[
                styles.thumb,
                { left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` },
              ]}
            />
          </View>
          <View
            style={styles.hue}
            onLayout={event => {
              hueW.current = event.nativeEvent.layout.width;
            }}
            {...huePan.panHandlers}
          >
            <Svg width="100%" height="100%">
              <Defs>
                <SvgLinearGradient id="habitHue" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor={softenHabitColor('#ff0000')} />
                  <Stop offset="0.17" stopColor={softenHabitColor('#ffff00')} />
                  <Stop offset="0.33" stopColor={softenHabitColor('#00ff00')} />
                  <Stop offset="0.5" stopColor={softenHabitColor('#00ffff')} />
                  <Stop offset="0.67" stopColor={softenHabitColor('#0000ff')} />
                  <Stop offset="0.83" stopColor={softenHabitColor('#ff00ff')} />
                  <Stop offset="1" stopColor={softenHabitColor('#ff0000')} />
                </SvgLinearGradient>
              </Defs>
              <Rect width="100%" height="100%" rx="8" fill="url(#habitHue)" />
            </Svg>
            <View
              pointerEvents="none"
              style={[styles.hueThumb, { left: `${(hsv.h / 360) * 100}%` }]}
            />
          </View>
          <View style={styles.hexRow}>
            <View style={[styles.preview, { backgroundColor: (parseHexColor(color)?.toLowerCase() === current.toLowerCase() ? parseHexColor(color) : null) ?? softCurrent }]} />
            <TextInput
              value={hexDraft}
              onChangeText={text => {
                setHexDraft(text);
                const parsed = parseHexColor(text);
                if (!parsed) return;
                const next = hexToHsv(parsed);
                hsvRef.current = next;
                setHsv(next);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={7}
              style={[
                styles.hexInput,
                {
                  color: theme.colors.dialogInk,
                  borderColor: theme.colors.dialogBorder,
                  backgroundColor: theme.colors.surface,
                },
              ]}
            />
          </View>
          <View style={styles.actions}>
            <TouchableOpacity style={styles.action} onPress={onClose}>
              <Text style={[styles.actionText, { color: theme.colors.dialogMuted }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.action, styles.useAction, { backgroundColor: theme.colors.primary }]}
              onPress={() => {
                const chosen = parseHexColor(hexDraft) ?? current;
                const incoming = parseHexColor(color);
                const unchanged = incoming != null && chosen.toLowerCase() === incoming.toLowerCase();
                onSelect(unchanged ? incoming : softenHabitColor(chosen));
              }}
            >
              <Text style={[styles.actionText, styles.useText]}>Use color</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    borderRadius: 18,
    padding: 18,
    gap: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  pad: {
    height: 168,
    borderRadius: 12,
    overflow: 'hidden',
  },
  thumb: {
    position: 'absolute',
    width: 18,
    height: 18,
    marginLeft: -9,
    marginTop: -9,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#ffffff',
    backgroundColor: 'transparent',
  },
  hue: {
    height: 16,
    borderRadius: 8,
    justifyContent: 'center',
  },
  hueThumb: {
    position: 'absolute',
    width: 18,
    height: 18,
    marginLeft: -9,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#ffffff',
    backgroundColor: '#111111',
  },
  hexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  preview: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  hexInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  action: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  useAction: {
    paddingHorizontal: 16,
  },
  actionText: {
    fontSize: 15,
    fontWeight: '600',
  },
  useText: {
    color: '#ffffff',
  },
});
