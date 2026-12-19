import React from 'react';
import Svg, { Path } from 'react-native-svg';

type Props = {
  size?: number;
  color?: string;
};

export const ChatbotIcon = ({ size = 24, color = '#FFFCF8' }: Props) => (
  <Svg width={size} height={size} viewBox="0 0 8 8">
    <Path
      fill={color}
      d="M6 6H0V1h2V0h1v1h2V0h1v1h2v7M2 4v1h4V4M2 3h1V2H2m3 1h1V2H5"
    />
  </Svg>
);