export type ThemeId = 'ember' | 'grove' | 'alpha';

export const THEME_IDS: ThemeId[] = ['grove', 'ember', 'alpha'];

export const THEME_LABELS: Record<ThemeId, string> = {
  grove: 'Grove',
  ember: 'Ember',
  alpha: 'Alpha',
};

export interface AppTheme {
  id: ThemeId;
  name: string;
  colors: {
    bg: string;
    surface: string;
    surfaceAlt: string;
    text: string;
    textMuted: string;
    border: string;
    primary: string;
    primarySoft: string;
    accent: string;
    accentSoft: string;
    headerBg: string;
    fab: string;
    fabGlow: string;
    navBorder: string;
    navShadow: string;
    navInactive: string;
    navList: [string, string, string];
    navRoutine: [string, string, string];
    navStats: [string, string, string];
    dialogBg: string;
    dialogInk: string;
    dialogMuted: string;
    dialogBorder: string;
    dialogFill: string;
    dialogGradient: [string, string, string, string];
    statCards: Array<{ bg: string; color: string }>;
    trendUp: string;
    trendDown: string;
  };
}

export const THEMES: Record<ThemeId, AppTheme> = {
  ember: {
    id: 'ember',
    name: 'Ember',
    colors: {
      bg: '#FFF6EB',
      surface: '#FFFDF8',
      surfaceAlt: '#FFF3E0',
      text: '#431407',
      textMuted: '#9A3412',
      border: '#F3D5B0',
      primary: '#D97706',
      primarySoft: '#FFF4E0',
      accent: '#EA580C',
      accentSoft: 'rgba(217, 119, 6, 0.16)',
      headerBg: '#FFFDF8',
      fab: '#D97706',
      fabGlow: '#B45309',
      navBorder: '#FFEDD5',
      navShadow: '#C2410C',
      navInactive: '#B45309',
      navList: ['#FB923C', '#EA580C', '#9A3412'],
      navRoutine: ['#FDBA74', '#F97316', '#9A3412'],
      navStats: ['#F59E0B', '#EA580C', '#7C2D12'],
      dialogBg: '#FFF8ED',
      dialogInk: '#7C2D12',
      dialogMuted: '#B45309',
      dialogBorder: 'rgba(217, 119, 6, 0.22)',
      dialogFill: 'rgba(251, 191, 36, 0.14)',
      dialogGradient: ['#F59E0B', '#D97706', '#EA580C', '#FFEDD5'],
      statCards: [
        { bg: '#FFF7ED', color: '#EA580C' },
        { bg: '#FEF3C7', color: '#B45309' },
        { bg: '#FFEDD5', color: '#C2410C' },
        { bg: '#FFFBEB', color: '#D97706' },
      ],
      trendUp: '#C2410C',
      trendDown: '#9F1239',
    },
  },
  grove: {
    id: 'grove',
    name: 'Grove',
    colors: {
      bg: '#F7F4EA',
      surface: '#FFFEF8',
      surfaceAlt: '#EBF2EA',
      text: '#1B4332',
      textMuted: '#5C6B60',
      border: '#D7E3D6',
      primary: '#2D6A4F',
      primarySoft: '#E8F2E9',
      accent: '#40916C',
      accentSoft: 'rgba(45, 106, 79, 0.14)',
      headerBg: '#FFFEF8',
      fab: '#2D6A4F',
      fabGlow: '#1B4332',
      navBorder: '#E3EDE2',
      navShadow: '#2D6A4F',
      navInactive: '#5C6B60',
      navList: ['#52B788', '#2D6A4F', '#1B4332'],
      navRoutine: ['#34D399', '#059669', '#065F46'],
      navStats: ['#95D5B2', '#40916C', '#1B4332'],
      dialogBg: '#F9F8F0',
      dialogInk: '#1B4332',
      dialogMuted: '#52796F',
      dialogBorder: 'rgba(45, 106, 79, 0.18)',
      dialogFill: '#E8F2E9',
      dialogGradient: ['#2D6A4F', '#40916C', '#74C69D', '#E8F2E9'],
      statCards: [
        { bg: '#E8F2E9', color: '#2D6A4F' },
        { bg: '#F3F7E8', color: '#3A5A40' },
        { bg: '#E6F4EA', color: '#1B4332' },
        { bg: '#F0F7EE', color: '#40916C' },
      ],
      trendUp: '#2D6A4F',
      trendDown: '#9F1239',
    },
  },
  alpha: {
    id: 'alpha',
    name: 'Alpha',
    colors: {
      bg: '#E8E2D4',
      surface: '#F7F3EA',
      surfaceAlt: '#EFE8D8',
      text: '#161513',
      textMuted: '#6B6558',
      border: '#C9C1B0',
      primary: '#B68A3A',
      primarySoft: '#F3EBD6',
      accent: '#1A1916',
      accentSoft: 'rgba(22, 21, 19, 0.08)',
      headerBg: '#F4EFE4',
      fab: '#1A1916',
      fabGlow: '#111110',
      navBorder: '#DDD6C6',
      navShadow: '#1A1916',
      navInactive: '#7A7466',
      navList: ['#C4A35A', '#8A6A2E', '#1A1916'],
      navRoutine: ['#D6C29A', '#8A7A52', '#1A1916'],
      navStats: ['#E4D7B5', '#B68A3A', '#1A1916'],
      dialogBg: '#F7F3EA',
      dialogInk: '#161513',
      dialogMuted: '#6B6558',
      dialogBorder: 'rgba(22, 21, 19, 0.14)',
      dialogFill: '#EFE8D8',
      dialogGradient: ['#1A1916', '#B68A3A', '#D4B36A', '#EFE8D8'],
      statCards: [
        { bg: '#F3EBD6', color: '#B68A3A' },
        { bg: '#EFE8D8', color: '#1A1916' },
        { bg: '#F7F3EA', color: '#6B5A32' },
        { bg: '#E8E2D4', color: '#8A6A2E' },
      ],
      trendUp: '#B68A3A',
      trendDown: '#5C5346',
    },
  },
};

export const DEFAULT_THEME_ID: ThemeId = 'grove';
export const THEME_STORAGE_KEY = 'forge-app-theme';
