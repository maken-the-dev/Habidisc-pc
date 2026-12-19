import { ImageSourcePropType } from 'react-native';

export interface LevelCardArt {
  image: ImageSourcePropType;
  /** Left-edge color of the artwork. The card is this color, so the photo can fade into it. */
  wash: string;
  /** XP bar color, visible on the page behind the card. */
  accent: string;
}

export const LEVEL_CARDS: LevelCardArt[] = [
  { image: require('../assets/level-cards/1.png'), wash: '#7C634C', accent: '#8C6A45' },
  { image: require('../assets/level-cards/2.png'), wash: '#FFFFFF', accent: '#6A686F' },
  { image: require('../assets/level-cards/3.png'), wash: '#350504', accent: '#C4522A' },
  { image: require('../assets/level-cards/4.png'), wash: '#365BC3', accent: '#2E58C4' },
  { image: require('../assets/level-cards/5.png'), wash: '#0C0710', accent: '#D64560' },
  { image: require('../assets/level-cards/6.png'), wash: '#111216', accent: '#8B93A0' },
  { image: require('../assets/level-cards/7.png'), wash: '#2E3237', accent: '#C6A15A' },
  { image: require('../assets/level-cards/8.png'), wash: '#06060C', accent: '#E2C48A' },
  { image: require('../assets/level-cards/9.png'), wash: '#020101', accent: '#E8883A' },
  { image: require('../assets/level-cards/10.png'), wash: '#230504', accent: '#F04538' },
];

export function getLevelCard(level: number): LevelCardArt {
  const index = Math.min(Math.max(level, 1), LEVEL_CARDS.length) - 1;
  return LEVEL_CARDS[index];
}
