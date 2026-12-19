import { useCallback, useState } from 'react';
import { LayoutChangeEvent } from 'react-native';

/** Measure parent container width for responsive calendar grids. */
export function useContainerWidth() {
  const [width, setWidth] = useState(0);

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const nextWidth = event.nativeEvent.layout.width;
    if (nextWidth > 0) {
      setWidth(prev => (Math.abs(prev - nextWidth) < 1 ? prev : nextWidth));
    }
  }, []);

  return { width, onLayout, isReady: width > 0 };
}

/** Cell size for N equal columns with fixed gap between them. */
export function getGridCellSize(containerWidth: number, columns: number, gap: number): number {
  if (containerWidth <= 0 || columns <= 0) return 0;
  return Math.max(0, Math.floor((containerWidth - gap * (columns - 1)) / columns));
}
