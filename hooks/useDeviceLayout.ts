import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Shared breakpoints so screens scale the same way on small and large phones. */
export function useDeviceLayout() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const compact = width < 360;
  const narrow = width < 380;
  const short = height < 700;
  const desktop = width >= 900;

  return {
    width,
    height,
    insets,
    compact,
    narrow,
    short,
    desktop,
    isSmall: compact || short,
    gutter: desktop ? 28 : compact ? 12 : 16,
    sheetMaxHeight: Math.round(height * 0.92),
    dialogWidth: Math.min(width - 32, desktop ? 480 : 400),
    timeColWidth: compact ? 44 : 56,
    navBaseHeight: compact || height < 640 ? 64 : 72,
    fabOuter: compact ? 56 : 64,
    fabInner: compact ? 46 : 52,
  };
}
