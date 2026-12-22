import React, { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { qrMatrix } from '../utils/qrMatrix';

export function QrMark({
  value,
  size = 220,
  color = '#1B4332',
  background = '#FFFEF8',
}: {
  value: string;
  size?: number;
  color?: string;
  background?: string;
}) {
  const cells = useMemo(() => {
    try {
      return qrMatrix(value);
    } catch {
      return [];
    }
  }, [value]);
  const quiet = 2;
  const modules = cells.length + quiet * 2;
  const cell = modules ? size / modules : 0;

  return (
    <View style={{ width: size, height: size, backgroundColor: background }}>
      {cells.length ? (
        <Svg width={size} height={size}>
          <Rect x={0} y={0} width={size} height={size} fill={background} />
          {cells.map((row, y) =>
            row.map((on, x) =>
              on ? (
                <Rect
                  key={`${x}-${y}`}
                  x={(x + quiet) * cell}
                  y={(y + quiet) * cell}
                  width={cell}
                  height={cell}
                  fill={color}
                />
              ) : null,
            ),
          )}
        </Svg>
      ) : null}
    </View>
  );
}
